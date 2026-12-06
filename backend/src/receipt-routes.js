import express from 'express'
import { imageSize } from 'image-size'
import { z } from 'zod'
import { audit } from './audit.js'
import { db, one, rows, sql } from './database.js'
import { fail, required, role } from './http.js'
import { transact } from './loyalty.js'
import { tenant } from './merchant-routes.js'
import { detectReceiptTotal } from './receipt-ocr.js'
import { digest } from './security.js'

const uuid = z.uuid()
const imageTypes = { jpg: 'image/jpeg', png: 'image/png' }
const photo = express.raw({ type: Object.values(imageTypes), limit: '5mb', inflate: false })
const decision = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve'), amount: z.number().int().min(1).max(10000000) }),
  z.object({ action: z.literal('reject'), reason: z.string().trim().min(3).max(300) }),
])
const details = sql`r.id,r.status,r.detected_amount,r.approved_amount,r.reason,r.created_at,r.reviewed_at,t.delta as points`
const customerScope = (req, card) => sql`c.id=${card} and c.user_id=${req.user.id}`

function validatePhoto(body) {
  if (!Buffer.isBuffer(body)) fail(415, 'Choisissez une photo JPEG ou PNG.')
  let info
  try { info = imageSize(body) } catch { fail(415, 'La photo est illisible. Choisissez un fichier JPEG ou PNG.') }
  const mime = Object.hasOwn(imageTypes, info.type) ? imageTypes[info.type] : null
  if (!mime || !info.width || !info.height || info.width > 6000 || info.height > 6000 || info.width * info.height > 16000000) {
    fail(415, 'Choisissez une photo JPEG ou PNG de 16 mégapixels maximum.')
  }
  return mime
}

export function receiptRoutes(app) {
  const customer = '/api/customer/cards/:card/receipts'
  const merchant = '/api/tenants/:tenant/receipts'

  app.get(customer, role('customer'), async (req, res) => {
    const card = uuid.parse(req.params.card)
    required(await one(sql`select c.id from loyalty_cards c where ${customerScope(req, card)}`))
    res.json(await rows(sql`select ${details} from purchase_receipts r
      left join loyalty_transactions t on t.id=r.transaction_id where r.card_id=${card}
      order by r.created_at desc limit 50`))
  })

  app.post(customer, role('customer'), photo, async (req, res) => {
    const card = uuid.parse(req.params.card)
    const mime = validatePhoto(req.body)
    const hash = digest(req.body)
    const receipt = await db.transaction(async connection => {
      const scope = required(await one(sql`select c.id,c.business_id from loyalty_cards c
        join loyalty_programs p on p.id=c.program_id join businesses b on b.id=c.business_id
        where ${customerScope(req, card)} and c.archived_at is null and p.kind='points' and b.active and p.active
        for update of c for share of p,b`, connection), 'Carte à points active introuvable.')
      const duplicate = await one(sql`select id,status,card_id,detected_amount from purchase_receipts
        where business_id=${scope.business_id} and image_hash=${hash}`, connection)
      if (duplicate?.card_id === card) return duplicate
      if (duplicate) fail(409, 'Cette photo de ticket a déjà été envoyée pour ce commerce.')
      const { count } = await one(sql`select count(*)::int as count from purchase_receipts
        where card_id=${card} and status='pending'`, connection)
      if (count >= 10) fail(429, 'Vous avez déjà 10 tickets en attente pour ce commerce.')
      const inserted = await one(sql`insert into purchase_receipts (business_id,card_id,image,image_type,image_hash)
        values (${scope.business_id},${card},${req.body},${mime},${hash})
        on conflict (business_id,image_hash) do nothing returning id,status,detected_amount`, connection)
      if (!inserted) fail(409, 'Cette photo de ticket a déjà été envoyée pour ce commerce.')
      return inserted
    })
    if (receipt.card_id) return res.json(receipt)
    const detected = await detectReceiptTotal(req.body)
    if (detected !== null) {
      await db.execute(sql`update purchase_receipts set detected_amount=${detected} where id=${receipt.id}`)
    }
    res.status(201).json({ ...receipt, detected_amount: detected })
  })

  app.get(merchant, tenant(), async (req, res) => {
    const page = z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page)
    const business = uuid.optional().parse(req.query.business)
    const items = await rows(sql`select ${details},b.name as business,u.name as customer from purchase_receipts r
      join businesses b on b.id=r.business_id join loyalty_cards c on c.id=r.card_id join users u on u.id=c.user_id
      left join loyalty_transactions t on t.id=r.transaction_id
      where b.tenant_id=${req.tenant} ${business ? sql`and b.id=${business}` : sql``}
      order by (r.status='pending') desc,r.created_at desc,r.id limit 21 offset ${(page - 1) * 20}`)
    res.json({ items: items.slice(0, 20), hasNext: items.length > 20 })
  })

  app.get(merchant + '/:receipt/photo', tenant(), async (req, res) => {
    const image = required(await one(sql`select r.image,r.image_type from purchase_receipts r
      join businesses b on b.id=r.business_id where r.id=${uuid.parse(req.params.receipt)} and b.tenant_id=${req.tenant}`))
    res.type(image.image_type).set('Content-Security-Policy', "default-src 'none'").send(image.image)
  })

  app.post(merchant + '/:receipt/review', tenant(), async (req, res) => {
    const id = uuid.parse(req.params.receipt)
    const input = decision.parse(req.body)
    const result = await db.transaction(async connection => {
      const receipt = required(await one(sql`select r.status,c.code from purchase_receipts r
        join businesses b on b.id=r.business_id join loyalty_cards c on c.id=r.card_id
        where r.id=${id} and b.tenant_id=${req.tenant} for update of r`, connection))
      if (receipt.status !== 'pending') fail(409, 'Ce ticket a déjà été traité.')
      const approved = input.action === 'approve'
      const tx = approved
        ? await transact(req.tenant, receipt.code, req.user, id, { kind: 'earn', amount: input.amount }, connection, { allowZero: true })
        : null
      const status = approved ? 'approved' : 'rejected'
      await connection.execute(sql`update purchase_receipts set status=${status},reviewed_at=now(),
        approved_amount=${approved ? input.amount : null},reason=${approved ? null : input.reason},
        transaction_id=${tx?.id ?? null} where id=${id}`)
      await audit(connection, req.user.id, req.tenant, 'receipt.' + status, { id })
      return { status, points: tx?.delta ?? null }
    })
    res.json(result)
  })
}
