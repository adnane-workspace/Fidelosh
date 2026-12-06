import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import { earning, hashPassword } from '../src/security.js'
import { extractReceiptTotal } from '../src/receipt-ocr.js'

test('Les points récompensent les tranches complètes et les tampons restent inchangés', () => {
  assert.equal(earning('points', 2500, 1000, 3), 6)
  assert.equal(earning('points', 999, 1000, 3), 0)
  assert.equal(earning('stamps', 3, 1000, 5), 3)
})

test('La lecture des tickets privilégie le total TTC et ignore les totaux ambigus', () => {
  assert.equal(extractReceiptTotal('Sous-total 35,00\nTOTAL TTC 38,00 DH\nMONNAIE 12,00'), 3800)
  assert.equal(extractReceiptTotal('NET À PAYER\n 1 238.50 MAD'), 123850)
  assert.equal(extractReceiptTotal('TOTAL 40,00\nTOTAL 50,00'), null)
  assert.equal(extractReceiptTotal('TOTAL HT 10,00'), null)
})

test('Contrats API, droits, fidélité et reprise idempotente', { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const { TEST_DATABASE_URL, DATABASE_URL } = process.env
  assert.notEqual(TEST_DATABASE_URL, DATABASE_URL, 'Utiliser une base de validation distincte')
  process.env.DATABASE_URL = TEST_DATABASE_URL
  process.env.NODE_ENV = 'test'
  const { createApp } = await import('../src/app.js')
  const { pool } = await import('../src/database.js')
  const server = createApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await pool.end()
  })
  const base = 'http://127.0.0.1:' + server.address().port + '/api'
  function client() {
    let cookie
    return async (path, { method = 'GET', body, photo, headers = {} } = {}) => {
      const res = await fetch(base + path, {
        method, headers: {
          ...headers, ...(cookie ? { Cookie: cookie } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        }, body: photo ?? (body ? JSON.stringify(body) : undefined),
      })
      const session = res.headers.get('set-cookie')
      if (session) cookie = session.split(';')[0]
      const type = res.headers.get('content-type') ?? ''
      if (type.includes('application/json')) return { status: res.status, data: await res.json() }
      await res.arrayBuffer()
      return { status: res.status, type }
    }
  }

  const anonymous = client()
  const merchant = client()
  const customer = client()
  const anotherCustomer = client()
  const other = client()
  const admin = client()
  const suffix = randomUUID()
  const password = 'Regression example 2026!'
  async function register(request, type, label) {
    const email = label + suffix + '@example.test'
    const body = { name: 'Compte de validation', email, password, type }
    if (type === 'merchant') body.business = { name: 'Café de validation', category: 'café' }
    const result = await request('/auth/register', { method: 'POST', body })
    assert.equal(result.status, 200)
    return email
  }
  assert.equal((await anonymous('/health')).data.database, 'ok')
  assert.deepEqual((await anonymous('/auth/demo')).data.accounts, [])
  assert.equal((await anonymous('/customer/cards')).status, 401)
  assert.equal((await anonymous('/auth/register', {
    method: 'POST', headers: { 'Sec-Fetch-Site': 'cross-site' }, body: {},
  })).status, 403)

  const email = await register(merchant, 'merchant', 'merchant')
  await register(customer, 'customer', 'customer')
  await register(other, 'merchant', 'other')
  const scope = '/tenants/' + (await merchant('/auth/me')).data.tenants[0].id
  const shop = (await merchant(scope + '/businesses')).data[0]
  const view = '/public/' + shop.slug
  assert.equal((await other(scope + '/programs')).status, 404)
  assert.equal((await merchant('/admin')).status, 403)
  const png = await merchant(scope + '/businesses/' + shop.id + '/qr')
  assert.equal(png.status, 200)
  assert.match(png.type, /image\/png/)

  const programs = []
  for (const name of ['Carte points', 'Carte du café']) {
    const result = await merchant(scope + '/programs', { method: 'POST', body: {
      businessId: shop.id, name, kind: 'points', spendMinor: 1000, pointsPerSpend: 3,
      reward: 'Café offert', cost: 5,
    } })
    assert.equal(result.status, 201)
    programs.push(result.data.id)
  }
  for (const programsList of [(await merchant(scope + '/programs')).data, (await anonymous(view)).data.programs]) {
    assert.equal(programsList.length, 2)
    for (const item of programsList) {
      assert.deepEqual(Object.keys(item.rewards[0]).sort(), ['cost', 'id', 'name'])
      assert.equal(item.rewards[0].cost, 5)
    }
  }
  const join = programId => customer(view + '/join', { method: 'POST', body: { programId } })
  const [first, second] = await Promise.all(programs.map(join))
  assert.equal(first.status, 201)
  assert.equal(second.data.id, first.data.id)

  const path = '/customer/cards/' + first.data.id
  const { card, rewards } = (await customer(path)).data
  assert.equal((await customer(view)).data.cardId, card.id)
  assert.equal((await other(path)).status, 403)
  assert.equal((await customer('/customer/cards')).data.length, 1)
  const scan = scope + '/scanner/' + card.code + '/transactions'
  assert.equal((await customer(scan, { method: 'POST', body: { kind: 'earn', amount: 2500 } })).status, 403)
  const key = randomUUID()
  const earn = { method: 'POST', headers: { 'Idempotency-Key': key }, body: { kind: 'earn', amount: 2500 } }
  const [entry, replay] = await Promise.all([merchant(scan, earn), merchant(scan, earn)])
  assert.deepEqual([entry.status, replay.status].sort(), [200, 201])
  assert.equal(entry.data.id, replay.data.id)
  assert.equal(entry.data.delta, 6)
  assert.equal((await merchant(scan, { ...earn, body: { kind: 'earn', amount: 3500 } })).status, 409)
  const exchanged = await merchant(scan, {
    method: 'POST', headers: { 'Idempotency-Key': randomUUID() }, body: { kind: 'redeem', rewardId: rewards[0].id },
  })
  assert.equal(exchanged.status, 201)
  const cardDetail = (await customer(path)).data
  assert.equal(cardDetail.card.balance, 1)
  assert.deepEqual(cardDetail.history.map(item => item.delta), [-5, 6])
  assert.equal((await merchant(scope + '/programs/' + card.program_id + '/rewards/' + rewards[0].id, {
    method: 'PATCH', body: { name: 'Café filtre offert', cost: 7 },
  })).status, 200)
  const updatedCard = (await customer(path)).data
  assert.equal(updatedCard.rewards[0].name, 'Café filtre offert')
  assert.equal(updatedCard.history[0].reward, 'Café offert')

  const tickets = path + '/receipts'
  const queue = scope + '/receipts'
  const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAAAAABWESUoAAAAFklEQVR4nGP4TwAwjCoYVTCqYKQqAAA/aPwuq5iY/wAAAABJRU5ErkJggg==', 'base64')
  const upload = { method: 'POST', headers: { 'Content-Type': 'image/png' }, photo }
  assert.equal((await anonymous(tickets, upload)).status, 401)
  assert.equal((await customer(tickets, { ...upload, photo: Buffer.from('not a receipt') })).status, 415)
  const submitted = await customer(tickets, upload)
  assert.equal(submitted.status, 201)
  assert.equal(submitted.data.status, 'pending')
  assert.equal((await customer(tickets, upload)).data.id, submitted.data.id)
  await register(anotherCustomer, 'customer', 'another')
  const anotherCard = await anotherCustomer(view + '/join', { method: 'POST', body: { programId: programs[0] } })
  assert.equal((await anotherCustomer('/customer/cards/' + anotherCard.data.id + '/receipts', upload)).status, 409)
  assert.equal((await customer(path)).data.card.balance, 1)
  assert.equal((await merchant(queue + '?business=' + shop.id)).data.items[0].id, submitted.data.id)
  const item = queue + '/' + submitted.data.id
  assert.equal((await other(item + '/photo')).status, 404)
  assert.match((await merchant(item + '/photo')).type, /image\/png/)
  const approve = { method: 'POST', body: { action: 'approve', amount: 3800 } }
  assert.equal((await other(item + '/review', approve)).status, 404)
  const reviews = await Promise.all([merchant(item + '/review', approve), merchant(item + '/review', approve)])
  assert.deepEqual(reviews.map(result => result.status).sort(), [200, 409])
  const [receipt] = (await customer(tickets)).data
  assert.equal(receipt.status, 'approved')
  assert.equal(receipt.approved_amount, 3800)
  assert.equal(receipt.points, 9)
  assert.equal((await customer(path)).data.card.balance, 10)
  const secondPhoto = await customer(tickets, { ...upload, photo: Buffer.concat([photo, Buffer.from([0])]) })
  assert.equal(secondPhoto.status, 201)
  const refused = await merchant(queue + '/' + secondPhoto.data.id + '/review', {
    method: 'POST', body: { action: 'reject', reason: 'Ticket déjà utilisé' },
  })
  assert.deepEqual(refused.data, { status: 'rejected', points: null })
  assert.equal((await customer(tickets)).data[0].reason, 'Ticket déjà utilisé')
  assert.equal((await customer(path)).data.card.balance, 10)

  assert.equal((await merchant(scope + '/dashboard')).status, 200)
  const adminEmail = 'admin' + suffix + '@example.test'
  await pool.query("insert into users (email, name, password, role) values ($1, 'Validation admin', $2, 'admin')",
    [adminEmail, await hashPassword(password)])
  assert.equal((await admin('/auth/login', { method: 'POST', body: { email: adminEmail, password } })).status, 200)
  assert.equal((await admin('/admin')).status, 200)
  assert.equal((await admin('/admin/businesses/' + shop.id, { method: 'PATCH', body: { active: false } })).status, 204)
  assert.equal((await anonymous(view)).status, 404)
  assert.equal((await merchant('/auth/logout', { method: 'POST' })).status, 204)
  assert.equal((await merchant(scope + '/programs')).status, 401)
  assert.equal((await merchant('/auth/login', { method: 'POST', body: { email, password } })).status, 200)
})
