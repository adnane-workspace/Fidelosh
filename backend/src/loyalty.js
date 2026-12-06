import { db, one, sql } from './database.js'
import { digest, earning } from './security.js'
import { audit } from './audit.js'
import { fail, required } from './http.js'

export async function transact(tenantId, code, actor, key, input, database = db, { allowZero = false } = {}) {
  return database.transaction(async connection => {
    const actorRow = required(await one(sql`select id,role from users where id=${actor.id} and active for share`, connection))
    if (actorRow.role !== 'merchant') fail(403, 'Accès refusé.')
    required(await one(sql`select id from merchants where id=${tenantId} and owner_id=${actor.id} for share`, connection))

    await connection.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId + ':' + key},0))`)
    const card = required(await one(sql`select c.id,c.program_id,c.balance,p.kind,p.spend_minor,p.points_per_spend,p.active as program_active,b.active as business_active
      from loyalty_cards c join loyalty_programs p on p.id=c.program_id join businesses b on b.id=p.business_id
      where c.tenant_id=${tenantId} and c.code=${code} and c.archived_at is null for update of c for share of p,b`, connection))
    const fingerprint = digest(JSON.stringify([card.id, actor.id, input]))
    const existing = await one(sql`select id,balance,delta,fingerprint from loyalty_transactions where tenant_id=${tenantId} and idempotency_key=${key}`, connection)
    if (existing) {
      if (existing.fingerprint !== fingerprint) fail(409, 'Cette clé a déjà servi pour une autre opération.')
      return { id: existing.id, balance: existing.balance, delta: existing.delta, replay: true }
    }
    if (!card.business_active || !card.program_active) fail(409, 'Programme indisponible.')

    const reward = input.kind === 'redeem' ? required(await one(sql`select id,cost,name from rewards where id=${input.rewardId}
      and program_id=${card.program_id} and tenant_id=${tenantId} for share`, connection)) : null
    if (card.kind === 'stamps' && input.kind === 'earn' && input.amount > 100) fail(400, 'Le nombre de tampons doit être compris entre 1 et 100.')
    const delta = reward ? -reward.cost : earning(card.kind, input.amount, card.spend_minor, card.points_per_spend)
    const balance = card.balance + delta
    if (delta === 0 && !allowZero) fail(422, 'Montant insuffisant pour gagner un point.')
    if (balance < 0) fail(409, 'Solde insuffisant.')
    if (balance > 2147483647) fail(409, 'Solde maximal atteint.')

    const tx = await one(sql`insert into loyalty_transactions
      (tenant_id,card_id,actor_id,idempotency_key,delta,balance,amount,reward_id,reward_name,kind,fingerprint) values
      (${tenantId},${card.id},${actor.id},${key},${delta},${balance},${input.amount ?? null},${reward?.id ?? null},${reward?.name ?? null},${input.kind},${fingerprint})
      returning id`, connection)
    await connection.execute(sql`update loyalty_cards set balance=${balance},updated_at=now() where id=${card.id}`)
    if (reward) await connection.execute(sql`insert into reward_redemptions (tenant_id,program_id,card_id,reward_id,transaction_id)
      values (${tenantId},${card.program_id},${card.id},${reward.id},${tx.id})`)
    await connection.execute(sql`insert into wallet_sync_jobs (pass_id) select id from wallet_passes where card_id=${card.id}`)
    await audit(connection, actor.id, tenantId, 'loyalty.' + input.kind, { id: tx.id, delta })
    return { id: tx.id, balance, delta, replay: false }
  })
}
