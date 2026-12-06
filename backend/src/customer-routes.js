import { z } from 'zod'
import { db, rows, one, sql } from './database.js'
import { required, role } from './http.js'
import { token } from './security.js'
import { cardView, catalog, history, withRewards } from './loyalty-data.js'
import { enqueueGoogleCard } from './wallet.js'

const uuid = z.uuid()

export function customerRoutes(app) {
  app.get('/api/public/:slug', async (req, res) => {
    const business = required(await one(sql`select id,name,description,logo,color,category,slug from businesses
      where slug=${req.params.slug} and active`))
    const programs = await rows(sql`select id,name,kind,spend_minor,points_per_spend from loyalty_programs where business_id=${business.id} and active order by created_at`)
    const membershipPromise = req.user?.role === 'customer' ? one(sql`select c.id,p.kind from loyalty_cards c
      join loyalty_programs p on p.id=c.program_id
      where c.business_id=${business.id} and c.user_id=${req.user.id} and c.archived_at is null`) : null
    const [programsWithRewards, membership] = await Promise.all([withRewards(programs), membershipPromise])
    res.json({ business, programs: programsWithRewards, cardId: membership?.id ?? null, cardKind: membership?.kind ?? null })
  })
  app.post('/api/public/:slug/join', role('customer'), async (req, res) => {
    const program = uuid.parse(req.body?.programId)
    const card = await db.transaction(async connection => {
      const scope = required(await one(sql`select p.tenant_id,p.business_id from loyalty_programs p join businesses b on b.id=p.business_id
        where b.slug=${req.params.slug} and p.id=${program} and b.active and p.active for share of b,p`, connection))
      await connection.execute(sql`insert into loyalty_cards (tenant_id,business_id,program_id,user_id,code)
        values (${scope.tenant_id},${scope.business_id},${program},${req.user.id},${token()})
        on conflict (business_id,user_id) where archived_at is null do nothing`)
      const membership = await one(sql`select id from loyalty_cards where business_id=${scope.business_id} and user_id=${req.user.id} and archived_at is null`, connection)
      await enqueueGoogleCard(connection, scope.tenant_id, membership.id)
      return membership
    })
    res.status(201).json(card)
  })
  app.get('/api/customer/cards', role('customer'), async (req, res) => {
    const cards = await rows(sql`${cardView} where c.user_id=${req.user.id} and c.archived_at is null order by c.created_at desc`)
    const previews = await rows(sql`select r.program_id,r.id,r.name,r.cost from rewards r
      join loyalty_cards c on c.program_id=r.program_id where c.user_id=${req.user.id} and c.archived_at is null order by r.cost,r.name`)
    const grouped = Map.groupBy(previews, reward => reward.program_id)
    res.json(cards.map(card => ({ ...card, rewards: grouped.get(card.program_id) ?? [] })))
  })
  app.get('/api/customer/cards/:card', role('customer'), async (req, res) => {
    const card = required(await one(sql`${cardView} where c.user_id=${req.user.id} and c.id=${uuid.parse(req.params.card)}`))
    const archivesQuery = card.archived_at ? [] : rows(sql`select c.id,c.balance,p.name as program,p.kind
      from loyalty_cards c join loyalty_programs p on p.id=c.program_id
      where c.business_id=${card.business_id} and c.user_id=${req.user.id} and c.archived_at is not null
      order by c.created_at,c.id`)
    const [rewards, transactions, archives] = await Promise.all([catalog(card.program_id), history(card.id), archivesQuery])
    res.json({ card, rewards, history: transactions, archives })
  })

}
