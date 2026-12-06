import { sql } from 'drizzle-orm'
import { pgTable, uuid, text, integer, timestamp, boolean, jsonb, unique, uniqueIndex, index, foreignKey, check, customType } from 'drizzle-orm/pg-core'

const bytea = customType({ dataType: () => 'bytea' })

const id = () => uuid('id').defaultRandom().primaryKey()
const created = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
const updated = () => timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
export const users = pgTable('users', {
  id: id(), email: text().notNull().unique(), name: text().notNull(), password: text().notNull(),
  role: text().notNull(), active: boolean().default(true).notNull(), createdAt: created(), updatedAt: updated(),
})
export const sessions = pgTable('sessions', {
  id: id(), token: text().notNull().unique(), userId: uuid('user_id').notNull().references(() => users.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(), createdAt: created(),
}, t => [index().on(t.expiresAt)])
export const merchants = pgTable('merchants', {
  id: id(), ownerId: uuid('owner_id').notNull().references(() => users.id).unique(), createdAt: created(), updatedAt: updated(),
})
export const subscriptions = pgTable('subscriptions', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id).unique(), plan: text().default('starter').notNull().references(() => plans.code),
  createdAt: created(), updatedAt: updated(),
})
export const businesses = pgTable('businesses', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), slug: text().notNull().unique(),
  name: text().notNull(), category: text().notNull(), description: text().default('').notNull(), logo: text(),
  color: text().default('#087755').notNull(), active: boolean().default(true).notNull(), createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.tenantId, t.id)])
export const programs = pgTable('loyalty_programs', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), businessId: uuid('business_id').notNull(),
  name: text().notNull(), kind: text().notNull(), spendMinor: integer('spend_minor').notNull(), pointsPerSpend: integer('points_per_spend').default(1).notNull(), googleClassId: text('google_class_id').unique(),
  active: boolean().default(true).notNull(), createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.tenantId, t.id), unique().on(t.tenantId, t.businessId, t.id), index().on(t.businessId), check('loyalty_programs_points_per_spend_valid', sql`points_per_spend between 1 and 10000 and (kind = 'points' or points_per_spend = 1)`), foreignKey({ columns: [t.tenantId,t.businessId], foreignColumns: [businesses.tenantId,businesses.id] })])
export const rewards = pgTable('rewards', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), programId: uuid('program_id').notNull(),
  name: text().notNull(), cost: integer().notNull(), createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.tenantId,t.programId,t.id), unique().on(t.programId,t.name), foreignKey({ columns: [t.tenantId,t.programId], foreignColumns: [programs.tenantId,programs.id] })])
export const cards = pgTable('loyalty_cards', {
  businessId: uuid('business_id').notNull(), archivedAt: timestamp('archived_at', { withTimezone: true }),
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), programId: uuid('program_id').notNull(),
  userId: uuid('user_id').notNull().references(() => users.id), code: text().notNull().unique(),
  balance: integer().default(0).notNull(), createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.tenantId,t.id), unique().on(t.tenantId,t.programId,t.id), unique().on(t.programId,t.userId), uniqueIndex().on(t.businessId,t.userId).where(sql`archived_at is null`), index().on(t.userId), foreignKey({ columns: [t.tenantId,t.businessId,t.programId], foreignColumns: [programs.tenantId,programs.businessId,programs.id] })])
export const transactions = pgTable('loyalty_transactions', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), cardId: uuid('card_id').notNull(),
  actorId: uuid('actor_id').notNull().references(() => users.id), key: uuid('idempotency_key').notNull(),
  delta: integer().notNull(), balance: integer().notNull(), amount: integer(), rewardId: uuid('reward_id'), rewardName: text('reward_name'),
  kind: text().notNull(), fingerprint: text().notNull(), createdAt: created(),
}, t => [unique().on(t.tenantId,t.key), unique().on(t.tenantId,t.id), index().on(t.cardId,t.createdAt), index().on(t.tenantId,t.createdAt),
  foreignKey({ columns: [t.tenantId,t.cardId], foreignColumns: [cards.tenantId,cards.id] })])
export const receipts = pgTable('purchase_receipts', {
  id: id(),
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  cardId: uuid('card_id').notNull().references(() => cards.id),
  image: bytea().notNull(),
  imageType: text('image_type').notNull(),
  imageHash: text('image_hash').notNull(),
  detectedAmount: integer('detected_amount'),
  approvedAmount: integer('approved_amount'),
  status: text().default('pending').notNull(),
  reason: text(),
  transactionId: uuid('transaction_id').unique().references(() => transactions.id),
  createdAt: created(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, t => [
  unique().on(t.businessId, t.imageHash),
  index().on(t.cardId, t.createdAt),
  index().on(t.businessId, t.status, t.createdAt),
  check('purchase_receipts_valid_status', sql`status in ('pending', 'approved', 'rejected')`),
])
export const redemptions = pgTable('reward_redemptions', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), programId: uuid('program_id').notNull(),
  cardId: uuid('card_id').notNull(), rewardId: uuid('reward_id').notNull(), transactionId: uuid('transaction_id').notNull().unique(),
  createdAt: created(),
}, t => [foreignKey({ columns: [t.tenantId,t.programId,t.cardId], foreignColumns: [cards.tenantId,cards.programId,cards.id] }),
  foreignKey({ columns: [t.tenantId,t.programId,t.rewardId], foreignColumns: [rewards.tenantId,rewards.programId,rewards.id] }),
  foreignKey({ columns: [t.tenantId,t.transactionId], foreignColumns: [transactions.tenantId,transactions.id] })])
export const passes = pgTable('wallet_passes', {
  id: id(), tenantId: uuid('tenant_id').notNull().references(() => merchants.id), cardId: uuid('card_id').notNull(),
  provider: text().notNull(), externalId: text('external_id').notNull().unique(), authToken: text('auth_token'), createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.cardId,t.provider), foreignKey({ columns: [t.tenantId,t.cardId], foreignColumns: [cards.tenantId,cards.id] })])
export const devices = pgTable('wallet_device_registrations', {
  id: id(), passId: uuid('pass_id').notNull().references(() => passes.id), device: text().notNull(), token: text().notNull(),
  createdAt: created(), updatedAt: updated(),
}, t => [unique().on(t.passId,t.device), index().on(t.device)])
export const jobs = pgTable('wallet_sync_jobs', {
  id: id(), passId: uuid('pass_id').references(() => passes.id), programId: uuid('program_id').references(() => programs.id), attempts: integer().default(0).notNull(),
  runAt: timestamp('run_at', { withTimezone: true }).defaultNow().notNull(), finished: boolean().default(false).notNull(),
  lastError: text('last_error'), createdAt: created(), updatedAt: updated(),
}, t => [index().on(t.finished,t.runAt)])
export const audits = pgTable('audit_logs', {
  id: id(), tenantId: uuid('tenant_id').references(() => merchants.id), actorId: uuid('actor_id').references(() => users.id),
  action: text().notNull(), details: jsonb().default({}).notNull(), createdAt: created(),
}, t => [index().on(t.tenantId,t.createdAt)])

export const plans = pgTable('subscription_plans', {
  id: id(), code: text().notNull().unique(), name: text().notNull(), createdAt: created(), updatedAt: updated(),
})
