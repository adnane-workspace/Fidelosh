import { one, rows, sql } from './database.js'

export const cardView = sql`select c.id,c.tenant_id,c.program_id,c.code,c.balance,c.user_id,c.archived_at,
  u.name as customer,p.name as program,p.kind,p.spend_minor,p.points_per_spend,(p.active and c.archived_at is null) as program_active,p.google_class_id,
  b.id as business_id,b.name as business,b.logo,b.color,b.slug,b.active as business_active
  from loyalty_cards c join users u on u.id=c.user_id
  join loyalty_programs p on p.id=c.program_id join businesses b on b.id=p.business_id`
export const catalog = program => rows(sql`select id,name,cost from rewards where program_id=${program} order by cost,name`)
export const history = card => rows(sql`select t.id,t.kind,t.delta,t.balance,t.created_at,coalesce(t.reward_name,r.name) as reward
  from loyalty_transactions t left join rewards r on r.id=t.reward_id where t.card_id=${card}
  order by t.created_at desc,t.id desc limit 50`)
export const scopedCard = (tenantId, code) => one(sql`${cardView} where c.tenant_id=${tenantId} and c.code=${code} and c.archived_at is null`)
export const walletCard = (id, connection) => one(sql`${cardView} where c.id=${id}`, connection)


export async function withRewards(programs) {
  if (!programs.length) return programs
  const ids = sql.join(programs.map(program => sql`${program.id}`), sql`, `)
  const rewards = await rows(sql`select program_id,id,name,cost from rewards
    where program_id in (${ids}) order by cost,name`)
  const byProgram = Map.groupBy(rewards, reward => reward.program_id)
  return programs.map(program => ({
    ...program,
    rewards: (byProgram.get(program.id) ?? []).map(({ id, name, cost }) => ({ id, name, cost })),
  }))
}
