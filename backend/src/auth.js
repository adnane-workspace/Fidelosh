import { z } from 'zod'
import { db, rows, one, sql } from './database.js'
import { fail } from './http.js'
import { audit } from './audit.js'
import { branding, createBusiness, name } from './business.js'
import { digest, hashPassword, token, verifyPassword } from './security.js'
import { demoLogins, demoPassword } from './demo-accounts.js'

const email = z.email().trim().toLowerCase()
const password = z.string().min(10).max(128)
const credentials = z.object({ name, email, password })
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' }
const sessionName = 'fidelosh_session'
const fallbackPassword = await hashPassword(token())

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

export async function loadSession(req, _res, next) {
  const value = /(?:^|;\s*)fidelosh_session=([\w-]{43})(?:;|$)/.exec(req.get('Cookie') ?? '')?.[1]
  if (value && !['/health', '/auth/demo', '/wallet/status'].includes(req.path)) {
    req.sessionToken = digest(value)
    req.user = await one(sql`select u.id,u.name,u.email,u.role from users u join sessions s on s.user_id=u.id
      where s.token=${req.sessionToken} and s.expires_at>now() and u.active and u.role in ('customer','merchant','admin')`)
  }
  next()
}

export function authRoutes(app) {
  app.get('/api/auth/me', async (req, res) => {
    const user = req.user
    const tenants = !user ? [] : await rows(sql`select m.id,
      coalesce((select b.name from businesses b where b.tenant_id=m.id order by b.created_at limit 1),'Commerce') as name
      from merchants m where m.owner_id=${user.id}`)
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
  app.get('/api/auth/demo', async (_req, res) => {
    if (process.env.NODE_ENV !== 'development' || process.env.ALLOW_DEMO_LOGIN !== '1') {
      return res.json({ accounts: [] })
    }
    const available = await rows(sql`select email,role from users where active
      and exists (select 1 from audit_logs where action='demo.seeded')
      and email in (${sql.join(demoLogins.map(account => sql`${account.email}`), sql`, `)})`)
    const accounts = demoLogins
      .filter(account => available.some(user => user.email === account.email && user.role === account.role))
      .map(account => ({ ...account, password: demoPassword }))
    res.json({ accounts })
  })
  app.post('/api/auth/login', async (req, res) => {
    const input = z.object({ email, password }).parse(req.body)
    const user = await one(sql`select id,name,email,role,password,active from users where email=${input.email}`)
    if (!(await verifyPassword(input.password, user?.password ?? fallbackPassword)) || !user?.active || !['customer', 'merchant', 'admin'].includes(user.role)) fail(401, 'Identifiants invalides.')
    await session(res, { id: user.id, name: user.name, email: user.email, role: user.role })
  })
  app.post('/api/auth/logout', async (req, res) => {
    if (req.sessionToken) await db.execute(sql`delete from sessions where token=${req.sessionToken}`)
    res.clearCookie(sessionName, cookie).status(204).end()
  })
}
