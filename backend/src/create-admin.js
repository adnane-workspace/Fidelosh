import { z } from 'zod'
import { db, one, pool, sql } from './database.js'
import { hashPassword } from './security.js'

const credentials = z.object({
  ADMIN_EMAIL: z.email().trim().toLowerCase(),
  ADMIN_NAME: z.string().trim().min(2).max(100),
  ADMIN_PASSWORD: z.string().min(14).max(128),
}).safeParse(process.env)
if (!credentials.success) {
  console.error('ADMIN_EMAIL, ADMIN_NAME et ADMIN_PASSWORD (14 à 128 caractères) sont requis.')
  process.exit(1)
}
const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = credentials.data
try {
  const password = await hashPassword(ADMIN_PASSWORD)
  await db.transaction(async connection => {
    const admin = await one(sql`insert into users (email,name,password,role)
      values (${ADMIN_EMAIL},${ADMIN_NAME},${password},'admin') on conflict (email) do nothing returning id`, connection)
    if (!admin) throw new Error('Cette adresse est déjà utilisée.')
    await connection.execute(sql`insert into audit_logs (actor_id,action) values (${admin.id},'admin.provisioned')`)
  })
  console.info('Compte administrateur créé.')
} catch (error) {
  console.error(error.cause?.code ? 'Impossible de créer le compte administrateur.' : error.message)
  process.exitCode = 1
} finally {
  await pool.end()
}
