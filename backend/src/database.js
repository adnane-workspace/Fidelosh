import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 3000,
  statement_timeout: 10000,
})
pool.on('error', error => console.error('PostgreSQL', { name: error.name, code: error.code }))
export const db = drizzle(pool)
export const rows = async (query, connection = db) => (await connection.execute(query)).rows
export const one = async (query, connection) => (await rows(query, connection))[0]
export { sql }
