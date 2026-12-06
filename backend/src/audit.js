import { sql } from './database.js'

export const audit = (connection, actor, tenant, action, details = {}) =>
  connection.execute(sql`insert into audit_logs (actor_id, tenant_id, action, details)
    values (${actor}, ${tenant}, ${action}, ${JSON.stringify(details)}::jsonb)`)
