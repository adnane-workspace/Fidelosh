import { randomUUID } from 'node:crypto'
import { db, one, pool, sql } from './database.js'
import { audit, transact } from './app.js'
import { hashPassword, token } from './security.js'

if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEMO_SEED !== '1') {
  throw new Error('Les données de démonstration nécessitent ALLOW_DEMO_SEED=1 hors production.')
}

const fixtures = [
  { slug: 'maison-moka', business: 'Maison Moka', category: 'café', description: 'Café de spécialité et pâtisseries maison à Casablanca.',
    color: '#654839', owner: 'Inès Bennani', program: 'Club café', kind: 'stamps', rate: 1, reward: 'Café de votre choix', cost: 9 },
  { slug: 'le-jardin', business: 'Le Jardin', category: 'restaurant', description: 'Une cuisine de saison à partager à Rabat.',
    color: '#28644d', owner: 'Samir Tazi', program: 'Les habitués du Jardin', kind: 'points', rate: 1000, reward: 'Dessert maison', cost: 15 },
  { slug: 'atelier-28', business: 'Atelier 28', category: 'barbier', description: 'Un rendez-vous pour prendre soin de sa coupe à Marrakech.',
    color: '#354c68', owner: 'Yassine El Amrani', program: 'Club Atelier', kind: 'stamps', rate: 1, reward: 'Taille de barbe offerte', cost: 5 },
]
const customers = ['Nora Alaoui', 'Adam Mansouri', 'Salma Idrissi', 'Mehdi Farah']
const password = await hashPassword('FideloshDemo2026!')
function account(connection, name, email, role) {
  return one(sql`insert into users (name,email,password,role) values (${name},${email},${password},${role})
    on conflict (email) do nothing returning id,role`, connection)
}

try {
  const data = await db.transaction(async connection => {
    await connection.execute(sql`select pg_advisory_xact_lock(619856427)`)
    if (await one(sql`select id from audit_logs where action='demo.seeded'`, connection)) return []
    const admin = await account(connection, 'Administration Fidelosh', 'admin@fidelosh.test', 'admin')
    const team = await account(connection, 'Lina Amrani', 'equipe@fidelosh.test', 'staff')
    const users = []
    for (const name of customers) users.push(await account(connection, name, name.split(' ')[0].toLowerCase() + '@fidelosh.test', 'customer'))
    const result = []
    for (const fixture of fixtures) {
      const owner = await account(connection, fixture.owner, fixture.slug + '@fidelosh.test', 'merchant')
      const tenant = await one(sql`insert into merchants (owner_id) values (${owner.id}) returning id`, connection)
      await connection.execute(sql`insert into subscriptions (tenant_id) values (${tenant.id})`)
      const business = await one(sql`insert into businesses (tenant_id,slug,name,category,description,color)
        values (${tenant.id},${fixture.slug},${fixture.business},${fixture.category},${fixture.description},${fixture.color}) returning id`, connection)
      await connection.execute(sql`insert into staff_memberships (tenant_id,user_id,email) values (${tenant.id},${team.id},'equipe@fidelosh.test')`)
      const program = await one(sql`insert into loyalty_programs (tenant_id,business_id,name,kind,spend_minor)
        values (${tenant.id},${business.id},${fixture.program},${fixture.kind},${fixture.rate}) returning id`, connection)
      const reward = await one(sql`insert into rewards (tenant_id,program_id,name,cost)
        values (${tenant.id},${program.id},${fixture.reward},${fixture.cost}) returning id`, connection)
      for (const [index, user] of users.entries()) {
        const card = await one(sql`insert into loyalty_cards (tenant_id,program_id,user_id,code)
          values (${tenant.id},${program.id},${user.id},${token()}) returning code`, connection)
        result.push({ fixture, tenant, card, team, reward, index })
      }
    }
    for (const { fixture, tenant, card, team, reward, index } of result) {
      await transact(tenant.id, card.code, team, randomUUID(), { kind: 'earn', amount: fixture.rate * Math.max(1, fixture.cost - index) }, connection)
      if (index === 0) await transact(tenant.id, card.code, team, randomUUID(), { kind: 'redeem', rewardId: reward.id }, connection)
      if (index < 2) await transact(tenant.id, card.code, team, randomUUID(), { kind: 'earn', amount: fixture.rate * 2 }, connection)
    }
    await audit(connection, admin.id, null, 'demo.seeded')
    return result
  })
  console.info(data.length ? 'Données de démonstration chargées.' : 'Données de démonstration déjà présentes.')
} finally {
  await pool.end()
}
