import { z } from 'zod'
import { one, sql } from './database.js'
import { token } from './security.js'

export const name = z.string().trim().min(2).max(100)
const slugify = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const categories = ['café', 'restaurant', 'boulangerie', 'salon de beauté', 'barbier', 'commerce']
export const branding = z.object({
  name, category: z.enum(categories), description: z.string().trim().max(500).default(''),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default('#087755'),
  logo: z.url({ protocol: /^https$/ }).max(1000).nullable().default(null),
})

export function createBusiness(connection, tenantId, input) {
  const slug = (slugify(input.name).slice(0, 70) || 'commerce') + '-' + token().slice(0, 10).toLowerCase()
  return one(sql`insert into businesses (tenant_id,slug,name,category,description,logo,color) values
    (${tenantId},${slug},${input.name},${input.category},${input.description},${input.logo},${input.color}) returning *`, connection)
}
