import { z } from 'zod'
import { db, rows, one, sql } from './database.js'
import { fail, required, role } from './http.js'
import { audit } from './audit.js'
import { name } from './business.js'

const uuid = z.uuid()

export function adminRoutes(app) {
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
