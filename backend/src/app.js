import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import QRCode from 'qrcode'
import { db, rows, one, sql } from './database.js'
import { digest, earning, hashPassword, token, verifyPassword } from './security.js'
import { enqueueGoogleCard, enqueueGoogleProgram, walletRoutes } from './wallet.js'

const uuid = z.uuid()
const email = z.email().trim().toLowerCase()
const password = z.string().min(10).max(128)
const name = z.string().trim().min(2).max(100)
const credentials = z.object({ name, email, password })
const categories = ['café', 'restaurant', 'boulangerie', 'salon de beauté', 'barbier', 'commerce']
const branding = z.object({
  name, category: z.enum(categories), description: z.string().trim().max(500).default(''),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default('#087755'),
  logo: z.url({ protocol: /^https$/ }).max(1000).nullable().default(null),
})
const programInput = z.object({
  name, kind: z.enum(['points', 'stamps']), spendMinor: z.number().int().min(1).max(1000000),
  reward: name, cost: z.number().int().min(1).max(1000000),
})
const mutation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('earn'), amount: z.number().int().min(1).max(10000000) }),
  z.object({ kind: z.literal('redeem'), rewardId: uuid }),
])
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' }
const sessionName = 'fidelosh_session'
const fallbackPassword = await hashPassword(token())

export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}
const required = (row, message = 'Élément introuvable.') => row ?? fail(404, message)
const slugify = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const audit = (connection, actor, tenant, action, details = {}) =>
  connection.execute(sql`insert into audit_logs (actor_id, tenant_id, action, details)
    values (${actor}, ${tenant}, ${action}, ${JSON.stringify(details)}::jsonb)`)

async function createUser(connection, input, role, hashedPassword) {
  return one(sql`insert into users (name,email,password,role) values
    (${input.name},${input.email},${hashedPassword},${role}) returning id,name,email,role`, connection)
}

async function session(res, user) {
  const value = token()
  await db.execute(sql`insert into sessions (token,user_id,expires_at)
    values (${digest(value)},${user.id},now()+interval '7 days')`)
  res.cookie(sessionName, value, { ...cookie, maxAge: 7 * 86400000 }).json({ user })
}

export function role(...allowed) {
  return (req, _res, next) => {
    if (!req.user) fail(401, 'Connectez-vous pour continuer.')
    if (!allowed.includes(req.user.role)) fail(403, 'Accès refusé.')
    next()
  }
}

function tenant(ownerOnly = false) {
  return async (req, _res, next) => {
    const id = uuid.parse(req.params.tenant)
    if (!req.user) fail(401, 'Connectez-vous pour continuer.')
    const isOwner = req.user.role === 'merchant'
    const isStaff = req.user.role === 'staff' && !ownerOnly
    if (!isOwner && !isStaff) fail(403, 'Accès refusé.')
    const grant = isOwner
      ? sql`m.owner_id = ${req.user.id}`
      : sql`exists (select 1 from staff_memberships s where s.tenant_id=m.id and s.user_id=${req.user.id})`
    required(await one(sql`select m.id from merchants m where m.id=${id} and ${grant}`))
    req.tenant = id
    next()
  }
}

const cardView = sql`select c.id,c.tenant_id,c.program_id,c.code,c.balance,c.user_id,
  u.name as customer,p.name as program,p.kind,p.spend_minor,p.active as program_active,p.google_class_id,
  b.id as business_id,b.name as business,b.logo,b.color,b.slug,b.active as business_active
  from loyalty_cards c join users u on u.id=c.user_id
  join loyalty_programs p on p.id=c.program_id join businesses b on b.id=p.business_id`
const catalog = program => rows(sql`select id,name,cost from rewards where program_id=${program} order by cost,name`)
const history = card => rows(sql`select t.id,t.kind,t.delta,t.balance,t.created_at,coalesce(t.reward_name,r.name) as reward
  from loyalty_transactions t left join rewards r on r.id=t.reward_id where t.card_id=${card}
  order by t.created_at desc,t.id desc limit 50`)
const scopedCard = (tenantId, code) => one(sql`${cardView} where c.tenant_id=${tenantId} and c.code=${code}`)
export const walletCard = (id, connection) => one(sql`${cardView} where c.id=${id}`, connection)

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
  app.use('/api', (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' })
    next()
  })
  const message = { error: 'Trop de requêtes. Réessayez dans quelques instants.' }
  app.use('/api', rateLimit({ windowMs: 60000, limit: 240, message }))
  app.use('/api/auth', rateLimit({ windowMs: 15 * 60000, limit: 30, message }))
  app.use('/api', (req, _res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.get('Origin')
      const expected = process.env.NODE_ENV === 'production' ? process.env.PUBLIC_ORIGIN : undefined
      if (req.get('Sec-Fetch-Site') === 'cross-site' || (origin && expected && origin !== new URL(expected).origin)) {
        fail(403, 'Requête refusée.')
      }
    }
    next()
  })
  app.use(express.json({ limit: '24kb' }))
  app.use('/api', async (req, _res, next) => {
    const value = /(?:^|;\s*)fidelosh_session=([\w-]{43})(?:;|$)/.exec(req.get('Cookie') ?? '')?.[1]
    if (value) {
      req.sessionToken = digest(value)
      req.user = await one(sql`select u.id,u.name,u.email,u.role from users u join sessions s on s.user_id=u.id
        where s.token=${req.sessionToken} and s.expires_at>now() and u.active`)
    }
    next()
  })

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute(sql`select 1`)
      res.json({ status: 'ok', database: 'ok' })
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unavailable' })
    }
  })
  app.get('/api/auth/me', async (req, res) => {
    const user = req.user
    const tenants = !user ? [] : await rows(sql`select m.id,
      coalesce((select b.name from businesses b where b.tenant_id=m.id order by b.created_at limit 1),'Commerce') as name
      from merchants m where m.owner_id=${user.id} or exists
      (select 1 from staff_memberships s where s.tenant_id=m.id and s.user_id=${user.id})`)
    res.json({ user: user ?? null, tenants })
  })
  app.post('/api/auth/register', async (req, res) => {
    const input = credentials.extend({ type: z.enum(['customer', 'merchant']), business: branding.optional() }).parse(req.body)
    if (input.type === 'merchant' && !input.business) fail(400, 'Renseignez le commerce.')
    const hashed = await hashPassword(input.password)
    const user = await db.transaction(async connection => {
      const created = await createUser(connection, input, input.type, hashed)
      if (input.business) {
        if (input.type !== 'merchant') fail(400, 'Type de compte invalide.')
        const merchant = await one(sql`insert into merchants (owner_id) values (${created.id}) returning id`, connection)
        await connection.execute(sql`insert into subscriptions (tenant_id) values (${merchant.id})`)
        await createBusiness(connection, merchant.id, input.business)
        await audit(connection, created.id, merchant.id, 'merchant.registered')
      }
      return created
    })
    await session(res, user)
  })
  app.post('/api/auth/login', async (req, res) => {
    const input = z.object({ email, password }).parse(req.body)
    const user = await one(sql`select id,name,email,role,password,active from users where email=${input.email}`)
    if (!(await verifyPassword(input.password, user?.password ?? fallbackPassword)) || !user?.active) fail(401, 'Identifiants invalides.')
    await session(res, { id: user.id, name: user.name, email: user.email, role: user.role })
  })
  app.post('/api/auth/logout', async (req, res) => {
    if (req.sessionToken) await db.execute(sql`delete from sessions where token=${req.sessionToken}`)
    res.clearCookie(sessionName, cookie).status(204).end()
  })
  app.post('/api/auth/invite', async (req, res) => {
    const input = credentials.omit({ email: true }).extend({ token: z.string().regex(/^[\w-]{43}$/) }).parse(req.body)
    const hash = await hashPassword(input.password)
    const user = await db.transaction(async connection => {
      const invite = required(await one(sql`select * from staff_memberships where invite=${digest(input.token)}
        and expires_at>now() and user_id is null for update`, connection), 'Invitation expirée ou invalide.')
      const existing = await one(sql`select id,name,email,role from users where email=${invite.email}`, connection)
      if (existing && (req.user?.id !== existing.id || existing.role !== 'staff')) fail(403, 'Connectez-vous avec le compte équipe invité.')
      const member = existing ?? await createUser(connection, { ...input, email: invite.email }, 'staff', hash)
      await connection.execute(sql`update staff_memberships set user_id=${member.id},invite=null,updated_at=now() where id=${invite.id}`)
      await audit(connection, member.id, invite.tenant_id, 'staff.joined')
      return member
    })
    await session(res, user)
  })

  app.get('/api/public/:slug', async (req, res) => {
    const business = required(await one(sql`select id,name,description,logo,color,category,slug from businesses
      where slug=${req.params.slug} and active`))
    const programs = await rows(sql`select id,name,kind,spend_minor from loyalty_programs where business_id=${business.id} and active order by created_at`)
    for (const program of programs) program.rewards = await catalog(program.id)
    res.json({ business, programs })
  })
  app.post('/api/public/:slug/join', role('customer'), async (req, res) => {
    const program = uuid.parse(req.body?.programId)
    const card = await db.transaction(async connection => {
      const scope = required(await one(sql`select p.tenant_id from loyalty_programs p join businesses b on b.id=p.business_id
        where b.slug=${req.params.slug} and p.id=${program} and b.active and p.active for share of b,p`, connection))
      await connection.execute(sql`insert into loyalty_cards (tenant_id,program_id,user_id,code)
        values (${scope.tenant_id},${program},${req.user.id},${token()}) on conflict (program_id,user_id) do nothing`)
      const membership = await one(sql`select id from loyalty_cards where program_id=${program} and user_id=${req.user.id}`, connection)
      await enqueueGoogleCard(connection, scope.tenant_id, membership.id)
      return membership
    })
    res.status(201).json(card)
  })
  app.get('/api/customer/cards', role('customer'), async (req, res) => {
    const cards = await rows(sql`${cardView} where c.user_id=${req.user.id} order by c.created_at desc`)
    const previews = await rows(sql`select r.program_id,r.id,r.name,r.cost from rewards r
      join loyalty_cards c on c.program_id=r.program_id where c.user_id=${req.user.id} order by r.cost,r.name`)
    const grouped = Map.groupBy(previews, reward => reward.program_id)
    res.json(cards.map(card => ({ ...card, rewards: grouped.get(card.program_id) ?? [] })))
  })
  app.get('/api/customer/cards/:card', role('customer'), async (req, res) => {
    const card = required(await one(sql`${cardView} where c.user_id=${req.user.id} and c.id=${uuid.parse(req.params.card)}`))
    res.json({ card, rewards: await catalog(card.program_id), history: await history(card.id) })
  })

  const root = '/api/tenants/:tenant'
  app.get(root + '/dashboard', tenant(true), async (req, res) => {
    const id = req.tenant
    const [metrics, activity, recent] = await Promise.all([
      one(sql`select
        (select count(distinct user_id)::int from loyalty_cards where tenant_id=${id}) as customers,
        (select count(distinct c.user_id)::int from loyalty_cards c join loyalty_transactions t on t.card_id=c.id
          where c.tenant_id=${id} and t.created_at>=now()-interval '30 days') as active,
        (select coalesce(sum(t.delta),0) from loyalty_transactions t join loyalty_cards c on c.id=t.card_id
          join loyalty_programs p on p.id=c.program_id where t.tenant_id=${id} and t.kind='earn' and p.kind='points') as distributed,
        (select count(*)::int from reward_redemptions where tenant_id=${id}) as redeemed,
        (select count(*)::int from (select user_id from loyalty_cards where tenant_id=${id} group by user_id
          having min(created_at)>=now()-interval '30 days') x) as new_customers,
        (select count(*)::int from (select c.user_id from loyalty_cards c join loyalty_transactions t on t.card_id=c.id
          where c.tenant_id=${id} and t.kind='earn' group by c.user_id having count(*)>1) x) as returning`),
      rows(sql`select day::date::text as day,count(t.id)::int as total
        from generate_series(current_date-6,current_date,interval '1 day') day
        left join loyalty_transactions t on t.tenant_id=${id} and t.created_at>=day and t.created_at<day+interval '1 day'
        group by day order by day`),
      rows(sql`select t.id,t.kind,t.delta,t.created_at,u.name from loyalty_transactions t join loyalty_cards c on c.id=t.card_id
        join users u on u.id=c.user_id where t.tenant_id=${id} order by t.created_at desc limit 5`),
    ])
    res.json({ metrics, activity, recent })
  })
  app.get(root + '/businesses', tenant(true), async (req, res) => res.json(await rows(sql`
    select * from businesses where tenant_id=${req.tenant} order by created_at`)))
  app.post(root + '/businesses', tenant(true), async (req, res) => {
    const input = branding.parse(req.body)
    const business = await db.transaction(async connection => {
      const created = await createBusiness(connection, req.tenant, input)
      await audit(connection, req.user.id, req.tenant, 'business.created', { id: created.id })
      return created
    })
    res.status(201).json(business)
  })
  app.patch(root + '/businesses/:id', tenant(true), async (req, res) => {
    const input = branding.parse(req.body)
    const id = uuid.parse(req.params.id)
    const business = await db.transaction(async connection => {
      const update = required(await one(sql`update businesses set name=${input.name},category=${input.category},
        description=${input.description},logo=${input.logo},color=${input.color},updated_at=now()
        where id=${id} and tenant_id=${req.tenant} returning *`, connection))
      await connection.execute(sql`insert into wallet_sync_jobs (pass_id) select w.id from wallet_passes w join loyalty_cards c on c.id=w.card_id join loyalty_programs p on p.id=c.program_id where p.business_id=${id}`)
      const programs = await rows(sql`select id from loyalty_programs where business_id=${id}`, connection)
      for (const program of programs) await enqueueGoogleProgram(connection, program.id)
      await audit(connection, req.user.id, req.tenant, 'business.branded', { id })
      return update
    })
    res.json(business)
  })
  app.get(root + '/businesses/:id/qr', tenant(true), async (req, res) => {
    const business = required(await one(sql`select slug from businesses where id=${uuid.parse(req.params.id)} and tenant_id=${req.tenant}`))
    const origin = process.env.PUBLIC_ORIGIN ?? 'http://localhost:5173'
    const png = await QRCode.toBuffer(new URL('/b/' + business.slug, origin).href, { width: 512, margin: 3 })
    res.attachment(business.slug + '.png').type('png').send(png)
  })
  app.get(root + '/programs', tenant(true), async (req, res) => {
    const programs = await rows(sql`select p.*,b.name as business from loyalty_programs p join businesses b on b.id=p.business_id
      where p.tenant_id=${req.tenant} order by p.created_at desc`)
    for (const program of programs) program.rewards = await catalog(program.id)
    res.json(programs)
  })
  app.post(root + '/programs', tenant(true), async (req, res) => {
    const input = programInput.extend({ businessId: uuid }).parse(req.body)
    const program = await db.transaction(async connection => {
      required(await one(sql`select id from businesses where tenant_id=${req.tenant} and id=${input.businessId}`, connection))
      const program = await one(sql`insert into loyalty_programs (tenant_id,business_id,name,kind,spend_minor) values
        (${req.tenant},${input.businessId},${input.name},${input.kind},${input.spendMinor}) returning *`, connection)
      await connection.execute(sql`insert into rewards (tenant_id,program_id,name,cost) values
        (${req.tenant},${program.id},${input.reward},${input.cost})`)
      await enqueueGoogleProgram(connection, program.id)
      await audit(connection, req.user.id, req.tenant, 'program.created', { id: program.id })
      return program
    })
    res.status(201).json(program)
  })
  app.patch(root + '/programs/:id', tenant(true), async (req, res) => {
    const input = z.object({ name, active: z.boolean(), spendMinor: z.number().int().min(1).max(1000000) }).parse(req.body)
    const program = await db.transaction(async connection => {
      const result = required(await one(sql`update loyalty_programs set name=${input.name},active=${input.active},
        spend_minor=${input.spendMinor},updated_at=now() where id=${uuid.parse(req.params.id)} and tenant_id=${req.tenant} returning *`, connection))
      await enqueueGoogleProgram(connection, result.id)
      await queueProgram(connection, result.id)
      await audit(connection, req.user.id, req.tenant, 'program.updated', { id: result.id })
      return result
    })
    res.json(program)
  })
  app.post(root + '/programs/:id/rewards', tenant(true), async (req, res) => {
    const input = z.object({ name, cost: z.number().int().min(1).max(1000000) }).parse(req.body)
    const id = uuid.parse(req.params.id)
    const reward = await db.transaction(async connection => {
      required(await one(sql`select id from loyalty_programs where id=${id} and tenant_id=${req.tenant}`, connection))
      const result = await one(sql`insert into rewards (tenant_id,program_id,name,cost) values
        (${req.tenant},${id},${input.name},${input.cost}) returning *`, connection)
      await audit(connection, req.user.id, req.tenant, 'reward.created', { id: result.id })
      return result
    })
    res.status(201).json(reward)
  })
  app.patch(root + '/programs/:id/rewards/:reward', tenant(true), async (req, res) => {
    const input = z.object({ name, cost: z.number().int().min(1).max(1000000) }).parse(req.body)
    const id = uuid.parse(req.params.id)
    const rewardId = uuid.parse(req.params.reward)
    const reward = await db.transaction(async connection => {
      const updated = required(await one(sql`update rewards set name=${input.name},cost=${input.cost},updated_at=now()
        where id=${rewardId} and program_id=${id} and tenant_id=${req.tenant} returning *`, connection))
      await audit(connection, req.user.id, req.tenant, 'reward.updated', { id: rewardId })
      return updated
    })
    res.json(reward)
  })
  app.get(root + '/staff', tenant(true), async (req, res) => res.json(await rows(sql`
    select s.id,s.email,s.expires_at,u.name,s.user_id from staff_memberships s left join users u on u.id=s.user_id
    where s.tenant_id=${req.tenant} order by s.created_at desc`)))
  app.post(root + '/staff', tenant(true), async (req, res) => {
    const address = email.parse(req.body?.email)
    const invite = token()
    await db.transaction(async connection => {
      required(await one(sql`insert into staff_memberships (tenant_id,email,invite,expires_at)
        values (${req.tenant},${address},${digest(invite)},now()+interval '3 days')
        on conflict (tenant_id,email) do update set invite=excluded.invite,expires_at=excluded.expires_at,updated_at=now()
        where staff_memberships.user_id is null returning id`, connection), 'Ce membre fait déjà partie de l’équipe.')
      await audit(connection, req.user.id, req.tenant, 'staff.invited', { email: address })
    })
    res.status(201).json({ path: '/invite/' + invite })
  })
  app.delete(root + '/staff/:id', tenant(true), async (req, res) => {
    const id = uuid.parse(req.params.id)
    await db.transaction(async connection => {
      required(await one(sql`delete from staff_memberships where tenant_id=${req.tenant} and id=${id} returning id`, connection))
      await audit(connection, req.user.id, req.tenant, 'staff.removed', { id })
    })
    res.status(204).end()
  })
  app.get(root + '/scanner/:code', tenant(), async (req, res) => {
    const card = required(await scopedCard(req.tenant, req.params.code))
    if (!card.business_active || !card.program_active) fail(409, 'Programme indisponible.')
    res.json({ card, rewards: await catalog(card.program_id) })
  })
  app.post(root + '/scanner/:code/transactions', tenant(), async (req, res) => {
    const input = mutation.parse(req.body)
    const key = uuid.parse(req.get('Idempotency-Key')).toLowerCase()
    const result = await transact(req.tenant, req.params.code, req.user, key, input)
    res.status(result.replay ? 200 : 201).json(result)
  })
  app.get(root + '/:listing', tenant(true), async (req, res, next) => {
    if (!['customers', 'transactions'].includes(req.params.listing)) return next()
    const { q, sort, page, filter } = listQuery.parse(req.query)
    const order = sort === 'oldest' ? sql`asc` : sql`desc`
    const pattern = '%' + q.replace(/[\\%_]/g, char => '\\' + char) + '%'
    const from = req.params.listing === 'customers'
      ? sql`select u.id,u.name,u.email,count(*)::int as cards,min(c.created_at) as created_at
        from loyalty_cards c join users u on u.id=c.user_id where c.tenant_id=${req.tenant}
        and (u.name ilike ${pattern} or u.email ilike ${pattern}) group by u.id`
      : sql`select t.id,u.name,t.kind,t.delta,t.balance,t.created_at from loyalty_transactions t
        join loyalty_cards c on c.id=t.card_id join users u on u.id=c.user_id where t.tenant_id=${req.tenant}
        and u.name ilike ${pattern} and (${filter}='' or t.kind=${filter})`
    const items = await rows(sql`select * from (${from}) listing order by created_at ${order},id limit 21 offset ${(page - 1) * 20}`)
    res.json({ items: items.slice(0, 20), next: items.length > 20 })
  })

  adminRoutes(app)
  walletRoutes(app)
  app.use('/api', (_req, _res) => fail(404, 'Route introuvable.'))
  app.use((error, _req, res, _next) => {
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Vérifiez les champs saisis.', fields: error.issues.map(i => i.path.join('.')) })
    if ((error.cause?.code ?? error.code) === '23505') return res.status(409).json({ error: 'Cet élément existe déjà.' })
    if (error.status && (error.status < 500 || error.status === 503)) return res.status(error.status).json({ error: error.status === 400 ? 'Requête invalide.' : error.message })
    console.error(error.cause?.message ?? error.message)
    res.status(500).json({ error: 'Une erreur est survenue.' })
  })
  return app
}

const listQuery = z.object({
  q: z.string().max(100).default(''), sort: z.enum(['newest','oldest']).default('newest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  filter: z.enum(['','earn','redeem']).default(''),
})

function createBusiness(connection, tenantId, input) {
  const slug = (slugify(input.name).slice(0, 70) || 'commerce') + '-' + token().slice(0, 10).toLowerCase()
  return one(sql`insert into businesses (tenant_id,slug,name,category,description,logo,color) values
    (${tenantId},${slug},${input.name},${input.category},${input.description},${input.logo},${input.color}) returning *`, connection)
}

function queueProgram(connection, programId) {
  return connection.execute(sql`insert into wallet_sync_jobs (pass_id)
    select w.id from wallet_passes w join loyalty_cards c on c.id=w.card_id where c.program_id=${programId}`)
}

export async function transact(tenantId, code, actor, key, input, database = db) {
  return database.transaction(async connection => {
    const actorRow = required(await one(sql`select id,role from users where id=${actor.id} and active for share`, connection))
    if (actorRow.role === 'staff') {
      required(await one(sql`select id from staff_memberships where tenant_id=${tenantId} and user_id=${actor.id} for share`, connection))
    } else if (actorRow.role === 'merchant') {
      required(await one(sql`select id from merchants where id=${tenantId} and owner_id=${actor.id} for share`, connection))
    } else fail(403, 'Accès refusé.')

    await connection.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId + ':' + key},0))`)
    const card = required(await one(sql`select c.*,p.kind,p.spend_minor,p.active as program_active,b.active as business_active
      from loyalty_cards c join loyalty_programs p on p.id=c.program_id join businesses b on b.id=p.business_id
      where c.tenant_id=${tenantId} and c.code=${code} for update of c for share of p,b`, connection))
    const fingerprint = digest(JSON.stringify([card.id, actor.id, input]))
    const existing = await one(sql`select id,balance,delta,fingerprint from loyalty_transactions where tenant_id=${tenantId} and idempotency_key=${key}`, connection)
    if (existing) {
      if (existing.fingerprint !== fingerprint) fail(409, 'Cette clé a déjà servi pour une autre opération.')
      return { id: existing.id, balance: existing.balance, delta: existing.delta, replay: true }
    }
    if (!card.business_active || !card.program_active) fail(409, 'Programme indisponible.')

    const reward = input.kind === 'redeem' ? required(await one(sql`select id,cost,name from rewards where id=${input.rewardId}
      and program_id=${card.program_id} and tenant_id=${tenantId} for share`, connection)) : null
    if (card.kind === 'stamps' && input.kind === 'earn' && input.amount > 100) fail(400, 'Le nombre de tampons doit être compris entre 1 et 100.')
    const delta = reward ? -reward.cost : earning(card.kind, input.amount, card.spend_minor)
    const balance = card.balance + delta
    if (delta === 0) fail(422, 'Montant insuffisant pour gagner un point.')
    if (balance < 0) fail(409, 'Solde insuffisant.')
    if (balance > 2147483647) fail(409, 'Solde maximal atteint.')

    const tx = await one(sql`insert into loyalty_transactions
      (tenant_id,card_id,actor_id,idempotency_key,delta,balance,amount,reward_id,reward_name,kind,fingerprint) values
      (${tenantId},${card.id},${actor.id},${key},${delta},${balance},${input.amount ?? null},${reward?.id ?? null},${reward?.name ?? null},${input.kind},${fingerprint})
      returning id`, connection)
    await connection.execute(sql`update loyalty_cards set balance=${balance},updated_at=now() where id=${card.id}`)
    if (reward) await connection.execute(sql`insert into reward_redemptions (tenant_id,program_id,card_id,reward_id,transaction_id)
      values (${tenantId},${card.program_id},${card.id},${reward.id},${tx.id})`)
    await connection.execute(sql`insert into wallet_sync_jobs (pass_id) select id from wallet_passes where card_id=${card.id}`)
    await audit(connection, actor.id, tenantId, 'loyalty.' + input.kind, { id: tx.id, delta })
    return { id: tx.id, balance, delta, replay: false }
  })
}

function adminRoutes(app) {
  const guard = role('admin')
  app.get('/api/admin', guard, async (_req, res) => {
    const [metrics, businesses, users, logs, plans] = await Promise.all([
      one(sql`select (select count(*) from merchants) as merchants,(select count(*) from businesses where active) as businesses,
        (select count(*) from loyalty_cards) as cards,(select count(*) from loyalty_transactions) as transactions`),
      rows(sql`select b.id,b.name,b.active,b.tenant_id,u.email,s.plan from businesses b join merchants m on m.id=b.tenant_id
        join users u on u.id=m.owner_id join subscriptions s on s.tenant_id=m.id order by b.created_at desc limit 100`),
      rows(sql`select id,name,email,role,active from users order by created_at desc limit 100`),
      rows(sql`select id,tenant_id,actor_id,action,details,created_at from audit_logs order by created_at desc limit 100`),
      rows(sql`select code,name from subscription_plans order by code`),
    ])
    res.json({ metrics, businesses, users, logs, plans })
  })
  app.put('/api/admin/plans/:code', guard, async (req, res) => {
    const code = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/).parse(req.params.code)
    const input = z.object({ name }).parse(req.body)
    await db.transaction(async connection => {
      await connection.execute(sql`insert into subscription_plans (code,name) values (${code},${input.name})
        on conflict (code) do update set name=excluded.name,updated_at=now()`)
      await audit(connection, req.user.id, null, 'subscription.plan_saved', { code })
    })
    res.status(204).end()
  })
  app.patch('/api/admin/businesses/:id', guard, async (req, res) => {
    const input = z.object({ active: z.boolean().optional(), plan: z.string().min(2).max(40).optional() }).parse(req.body)
    await db.transaction(async connection => {
      const id = uuid.parse(req.params.id)
      const business = required(await one(sql`select tenant_id from businesses where id=${id} for update`, connection))
      if (input.active !== undefined) {
        await connection.execute(sql`update businesses set active=${input.active},updated_at=now() where id=${id}`)
        await connection.execute(sql`insert into wallet_sync_jobs (pass_id)
          select w.id from wallet_passes w join loyalty_cards c on c.id=w.card_id
          join loyalty_programs p on p.id=c.program_id where p.business_id=${id}`)
      }
      if (input.plan) {
        required(await one(sql`select code from subscription_plans where code=${input.plan}`, connection))
        await connection.execute(sql`update subscriptions set plan=${input.plan},updated_at=now() where tenant_id=${business.tenant_id}`)
      }
      await audit(connection, req.user.id, business.tenant_id, 'business.admin_updated', { id, ...input })
    })
    res.status(204).end()
  })
  app.patch('/api/admin/users/:id', guard, async (req, res) => {
    const id = uuid.parse(req.params.id)
    const { active } = z.object({ active: z.boolean() }).parse(req.body)
    if (id === req.user.id) fail(409, 'Vous ne pouvez pas modifier votre propre statut.')
    await db.transaction(async connection => {
      required(await one(sql`update users set active=${active},updated_at=now() where id=${id} returning id`, connection))
      if (!active) await connection.execute(sql`delete from sessions where user_id=${id}`)
      await audit(connection, req.user.id, null, 'user.status_updated', { id, active })
    })
    res.status(204).end()
  })
}
