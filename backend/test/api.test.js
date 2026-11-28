import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'

test('registration, tenant roles, card lifecycle, duplicate and concurrent operations, wallet retries', async t => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Définissez TEST_DATABASE_URL sur une base de test migrée.')
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
  process.env.NODE_ENV = 'test'
  process.env.GOOGLE_WALLET_MOCK = '1'
  delete process.env.GOOGLE_WALLET_ISSUER
  const { createApp } = await import('../src/app.js')
  const { db, pool, one, sql } = await import('../src/database.js')
  const { runWalletJob } = await import('../src/wallet.js')
  const server = createApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await pool.end()
  })
  const base = 'http://127.0.0.1:' + server.address().port + '/api'
  function client() {
    let cookie
    return async (path, method = 'GET', body, key) => {
      const response = await fetch(base + path, {
        method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(key ? { 'Idempotency-Key': key } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const session = response.headers.get('set-cookie')
      if (session) {
        assert.match(session, /HttpOnly/i)
        assert.match(session, /SameSite=Strict/i)
        cookie = session.split(';')[0]
      }
      return { status: response.status, data: response.status === 204 ? null : await response.json() }
    }
  }
  const run = randomUUID()
  const registration = label => ({ name: label, email: label.toLowerCase() + '.' + run + '@test.example', password: 'Test password 123!' })
  const merchant = client(), other = client(), customer = client()
  assert.equal((await merchant('/auth/register', 'POST', { ...registration('Marchand'), type: 'merchant', business: { name: 'Café de test', category: 'café' } })).status, 200)
  assert.equal((await other('/auth/register', 'POST', { ...registration('Autre'), type: 'merchant', business: { name: 'Bistro test', category: 'restaurant' } })).status, 200)
  assert.equal((await customer('/auth/register', 'POST', { ...registration('Cliente'), type: 'customer' })).status, 200)
  const tenant = (await merchant('/auth/me')).data.tenants[0].id
  const otherTenant = (await other('/auth/me')).data.tenants[0].id
  const scope = '/tenants/' + tenant
  const business = (await merchant(scope + '/businesses')).data[0]
  assert.equal((await other(scope + '/businesses')).status, 404)
  assert.equal((await merchant(scope + '/businesses/' + business.id, 'PATCH', { name: 'Café Brume', category: 'café', color: '#334455' })).status, 200)
  const programs = []
  for (const kind of ['points','stamps']) {
    const made = await merchant(scope + '/programs', 'POST', { name: kind + ' test', kind, businessId: business.id, spendMinor: kind === 'points' ? 1000 : 1, reward: 'Cadeau', cost: 3 })
    assert.equal(made.status, 201, JSON.stringify(made.data))
    programs.push(made.data)
  }
  const enroll = program => customer('/public/' + business.slug + '/join', 'POST', { programId: program.id })
  const first = await enroll(programs[0])
  assert.equal(first.status, 201)
  assert.equal((await enroll(programs[0])).data.id, first.data.id)
  const secondProgramChoice = await enroll(programs[1])
  assert.equal(secondProgramChoice.data.id, first.data.id)
  assert.equal((await customer('/public/' + business.slug)).data.cardId, first.data.id)
  assert.equal((await merchant('/public/' + business.slug)).data.cardId, null)
  assert.equal((await customer('/customer/cards')).data.length, 1)
  const secondBusiness = (await merchant(scope + '/businesses', 'POST', { name: 'Second Café', category: 'café' })).data
  const stampProgram = (await merchant(scope + '/programs', 'POST', {
    name: 'Tampons', kind: 'stamps', businessId: secondBusiness.id, spendMinor: 1, reward: 'Cadeau', cost: 3,
  })).data
  const second = await customer('/public/' + secondBusiness.slug + '/join', 'POST', { programId: stampProgram.id })
  assert.equal(second.status, 201)
  assert.notEqual(second.data.id, first.data.id)
  const card = (await customer('/customer/cards/' + first.data.id)).data
  const route = scope + '/scanner/' + card.card.code
  assert.equal((await other('/tenants/' + otherTenant + '/scanner/' + card.card.code)).status, 404)
  assert.equal((await customer(route)).status, 403)
  assert.equal((await merchant(route)).data.card.id, card.card.id)
  const apple = await customer('/customer/cards/' + card.card.id + '/wallet/apple', 'POST')
  assert.equal(apple.status, 503)
  assert.equal((await customer('/customer/cards/' + card.card.id + '/wallet/google', 'POST')).data.mock, true)
  const request = { kind: 'earn', amount: 3999 }
  const key = randomUUID()
  const wrongMethod = await other('/tenants/' + otherTenant + '/scanner/' + card.card.code + '/transactions', 'POST', request, randomUUID())
  assert.equal(wrongMethod.status, 404)
  const credit = await Promise.all([merchant(route + '/transactions', 'POST', request, key), merchant(route + '/transactions', 'POST', request, key.toUpperCase())])
  assert.deepEqual(credit.map(item => item.status).sort(), [200, 201])
  assert.equal(credit[0].data.id, credit[1].data.id)
  assert.equal(credit[0].data.balance, 3)
  assert.equal((await merchant(route + '/transactions', 'POST', { ...request, amount: 5000 }, key)).status, 409)
  assert.equal((await customer(route + '/transactions', 'POST', request, randomUUID())).status, 403)
  const red = { kind: 'redeem', rewardId: card.rewards[0].id }
  const redeemed = await Promise.all([merchant(route + '/transactions', 'POST', red, randomUUID()), merchant(route + '/transactions', 'POST', red, randomUUID())])
  assert.deepEqual(redeemed.map(item => item.status).sort(), [201, 409])
  assert.equal((await customer('/customer/cards/' + first.data.id)).data.card.balance, 0)
  const editReward = await merchant(scope + '/programs/' + programs[0].id + '/rewards/' + card.rewards[0].id, 'PATCH', { name: 'Nouveau cadeau', cost: 4 })
  assert.equal(editReward.status, 200)
  const updatedCard = (await customer('/customer/cards/' + first.data.id)).data
  assert.equal(updatedCard.rewards[0].cost, 4)
  assert.equal(updatedCard.history.find(item => item.kind === 'redeem').reward, 'Cadeau')
  const stamps = (await customer('/customer/cards/' + second.data.id)).data.card
  assert.equal((await merchant(scope + '/scanner/' + stamps.code + '/transactions', 'POST', { kind: 'earn', amount: 5 }, randomUUID())).data.balance, 5)

  const pass = await one(sql`select id from wallet_passes where card_id=${card.card.id}`)
  const jobs = await one(sql`select count(*)::int as total from wallet_sync_jobs where pass_id=${pass.id}`)
  assert.equal(jobs.total, 2)
  const observed = []
  const hooks = { google: async (record, payload) => {
    if (record.id !== pass.id) return
    observed.push(payload.balance)
    if (observed.length === 1) throw new Error('Provider temporarily unavailable')
  } }
  for (let i = 0; i < 10 && observed.length < 2; i++) await runWalletJob(hooks)
  assert.deepEqual(observed, [0, 0])
  const pending = await one(sql`select id,attempts from wallet_sync_jobs where pass_id=${pass.id} and not finished`)
  assert.equal(pending.attempts, 1)
  await db.execute(sql`update wallet_sync_jobs set run_at=now() where id=${pending.id}`)
  for (let i = 0; i < 10 && observed.length < 3; i++) await runWalletJob(hooks)
  assert.deepEqual(observed, [0, 0, 0])
  assert.equal((await one(sql`select finished from wallet_sync_jobs where id=${pending.id}`)).finished, true)
  await assert.rejects(() => db.execute(sql`delete from loyalty_transactions where id=${credit[0].data.id}`), /delete from loyalty_transactions/)
  assert.equal((await merchant(scope + '/dashboard')).status, 200)
  assert.equal((await merchant(scope + '/customers?q=Cliente')).data.items.length, 1)
  assert.equal((await merchant(scope + '/transactions?filter=redeem')).data.items.length, 1)
  const otherBusiness = (await other('/tenants/' + otherTenant + '/businesses')).data[0]
  const otherProgram = (await other('/tenants/' + otherTenant + '/programs', 'POST', {
    name: 'Autre programme', kind: 'stamps', businessId: otherBusiness.id, spendMinor: 1, reward: 'Autre cadeau', cost: 3,
  })).data
  assert.equal((await customer('/public/' + business.slug + '/join', 'POST', { programId: otherProgram.id })).status, 404)
  assert.equal((await customer('/public/' + otherBusiness.slug + '/join', 'POST', { programId: otherProgram.id })).status, 201)
  assert.equal((await customer('/customer/cards')).data.length, 3)
  const admin = client()
  const { hashPassword } = await import('../src/security.js')
  const adminInput = registration('Admin')
  const adminHash = await hashPassword(adminInput.password)
  await db.execute(sql`insert into users (email,name,password,role) values (${adminInput.email},${adminInput.name},${adminHash},'admin')`)
  assert.equal((await merchant('/admin')).status, 403)
  assert.equal((await admin('/auth/login', 'POST', adminInput)).status, 200)
  assert.equal((await admin('/admin/plans/avance', 'PUT', { name: 'Avancé' })).status, 204)
  assert.equal((await admin('/admin/businesses/' + business.id, 'PATCH', { plan: 'avance', active: false })).status, 204)
  assert.equal((await customer('/public/' + business.slug)).status, 404)
  assert.equal((await merchant(route + '/transactions', 'POST', request, randomUUID())).status, 409)
  assert.equal((await admin('/admin')).data.businesses.find(item => item.id === business.id).plan, 'avance')
})
