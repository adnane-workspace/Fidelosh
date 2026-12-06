import { z } from 'zod'
import { db, rows, one, sql } from './database.js'
import { fail, required } from './http.js'
import QRCode from 'qrcode'
import { audit } from './audit.js'
import { branding, createBusiness, name } from './business.js'
import { catalog, scopedCard, withRewards } from './loyalty-data.js'
import { transact } from './loyalty.js'
import { enqueueGoogleProgram } from './wallet.js'

const uuid = z.uuid()
const pointsPerSpend = z.number().int().min(1).max(10000)
const programInput = z.object({
  name, kind: z.enum(['points', 'stamps']), spendMinor: z.number().int().min(1).max(1000000),
  pointsPerSpend: pointsPerSpend.default(1), reward: name, cost: z.number().int().min(1).max(1000000),
})
const mutation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('earn'), amount: z.number().int().min(1).max(10000000) }),
  z.object({ kind: z.literal('redeem'), rewardId: uuid }),
])
export function tenant() {
  return async (req, _res, next) => {
    const id = uuid.parse(req.params.tenant)
    if (!req.user) fail(401, 'Connectez-vous pour continuer.')
    if (req.user.role !== 'merchant') fail(403, 'Accès refusé.')
    required(await one(sql`select id from merchants where id=${id} and owner_id=${req.user.id}`))
    req.tenant = id
    next()
  }
}

const listQuery = z.object({
  q: z.string().max(100).default(''), sort: z.enum(['newest','oldest']).default('newest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  filter: z.enum(['','earn','redeem']).default(''),
})

function queueProgram(connection, programId) {
  return connection.execute(sql`insert into wallet_sync_jobs (pass_id)
    select w.id from wallet_passes w join loyalty_cards c on c.id=w.card_id where c.program_id=${programId}`)
}

function publicBusinessUrl(req, slug) {
  const origin = process.env.PUBLIC_ORIGIN ?? (req.protocol + '://' + req.get('host'))
  return new URL('/b/' + slug, origin).href
}

export function merchantRoutes(app) {
  const root = '/api/tenants/:tenant'
  app.get(root + '/dashboard', tenant(), async (req, res) => {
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
  app.get(root + '/businesses', tenant(), async (req, res) => {
    const businesses = await rows(sql`select * from businesses where tenant_id=${req.tenant} order by created_at`)
    res.json(businesses.map(business => ({ ...business, public_url: publicBusinessUrl(req, business.slug) })))
  })
  app.post(root + '/businesses', tenant(), async (req, res) => {
    const input = branding.parse(req.body)
    const business = await db.transaction(async connection => {
      const created = await createBusiness(connection, req.tenant, input)
      await audit(connection, req.user.id, req.tenant, 'business.created', { id: created.id })
      return created
    })
    res.status(201).json(business)
  })
  app.patch(root + '/businesses/:id', tenant(), async (req, res) => {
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
  app.get(root + '/businesses/:id/qr', tenant(), async (req, res) => {
    const business = required(await one(sql`select slug from businesses where id=${uuid.parse(req.params.id)} and tenant_id=${req.tenant}`))
    const png = await QRCode.toBuffer(publicBusinessUrl(req, business.slug), { width: 512, margin: 4 })
    if (req.query.view !== 'inline') res.attachment(business.slug + '.png')
    res.type('png').send(png)
  })
  app.get(root + '/programs', tenant(), async (req, res) => {
    const programs = await rows(sql`select p.*,b.name as business from loyalty_programs p join businesses b on b.id=p.business_id
      where p.tenant_id=${req.tenant} order by p.created_at desc`)
    res.json(await withRewards(programs))
  })
  app.post(root + '/programs', tenant(), async (req, res) => {
    const input = programInput.extend({ businessId: uuid }).parse(req.body)
    const program = await db.transaction(async connection => {
      required(await one(sql`select id from businesses where tenant_id=${req.tenant} and id=${input.businessId}`, connection))
      const program = await one(sql`insert into loyalty_programs (tenant_id,business_id,name,kind,spend_minor,points_per_spend) values
        (${req.tenant},${input.businessId},${input.name},${input.kind},${input.spendMinor},${input.kind === 'stamps' ? 1 : input.pointsPerSpend}) returning *`, connection)
      await connection.execute(sql`insert into rewards (tenant_id,program_id,name,cost) values
        (${req.tenant},${program.id},${input.reward},${input.cost})`)
      await enqueueGoogleProgram(connection, program.id)
      await audit(connection, req.user.id, req.tenant, 'program.created', { id: program.id })
      return program
    })
    res.status(201).json(program)
  })
  app.patch(root + '/programs/:id', tenant(), async (req, res) => {
    const input = z.object({ name, active: z.boolean(), spendMinor: z.number().int().min(1).max(1000000), pointsPerSpend: pointsPerSpend.optional() }).parse(req.body)
    const program = await db.transaction(async connection => {
      const result = required(await one(sql`update loyalty_programs set name=${input.name},active=${input.active},
        spend_minor=${input.spendMinor},points_per_spend=case when kind='stamps' then 1 else coalesce(${input.pointsPerSpend ?? null},points_per_spend) end,updated_at=now() where id=${uuid.parse(req.params.id)} and tenant_id=${req.tenant} returning *`, connection))
      await enqueueGoogleProgram(connection, result.id)
      await queueProgram(connection, result.id)
      await audit(connection, req.user.id, req.tenant, 'program.updated', { id: result.id })
      return result
    })
    res.json(program)
  })
  app.post(root + '/programs/:id/rewards', tenant(), async (req, res) => {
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
  app.patch(root + '/programs/:id/rewards/:reward', tenant(), async (req, res) => {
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
  app.get(root + '/:listing', tenant(), async (req, res, next) => {
    if (!['customers', 'transactions'].includes(req.params.listing)) return next()
    const { q, sort, page, filter } = listQuery.parse(req.query)
    const order = sort === 'oldest' ? sql`asc` : sql`desc`
    const pattern = '%' + q.replace(/[\\%_]/g, char => '\\' + char) + '%'
    const from = req.params.listing === 'customers'
      ? sql`select u.id,u.name,u.email,count(*)::int as cards,min(c.created_at) as created_at
        from loyalty_cards c join users u on u.id=c.user_id where c.tenant_id=${req.tenant} and c.archived_at is null
        and (u.name ilike ${pattern} or u.email ilike ${pattern}) group by u.id`
      : sql`select t.id,u.name,t.kind,t.delta,t.balance,t.created_at from loyalty_transactions t
        join loyalty_cards c on c.id=t.card_id join users u on u.id=c.user_id where t.tenant_id=${req.tenant}
        and u.name ilike ${pattern} and (${filter}='' or t.kind=${filter})`
    const items = await rows(sql`select * from (${from}) listing order by created_at ${order},id limit 21 offset ${(page - 1) * 20}`)
    res.json({ items: items.slice(0, 20), next: items.length > 20 })
  })

}
