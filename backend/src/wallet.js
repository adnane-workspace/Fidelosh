import { createCipheriv, createDecipheriv, createSign, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { connect } from 'node:http2'
import { GoogleAuth } from 'google-auth-library'
import { PKPass } from 'passkit-generator'
import { z } from 'zod'
import { db, one, rows, sql } from './database.js'
import { fail, role } from './http.js'
import { walletCard } from './loyalty-data.js'
import { digest, token } from './security.js'

const env = process.env
const googleMode = env.PUBLIC_ORIGIN && env.GOOGLE_WALLET_ISSUER && env.GOOGLE_WALLET_EMAIL && env.GOOGLE_WALLET_PRIVATE_KEY
  ? 'live' : env.NODE_ENV !== 'production' && env.GOOGLE_WALLET_MOCK === '1' ? 'mock' : 'disabled'
const encryptionKey = Buffer.from(env.WALLET_ENCRYPTION_KEY ?? '', 'base64')
const appleEnabled = Boolean(env.APPLE_PASS_TYPE_ID && env.APPLE_TEAM_ID && env.APPLE_SIGNER_CERT &&
  env.APPLE_SIGNER_KEY && env.APPLE_WWDR_CERT && encryptionKey.length === 32 && env.PUBLIC_ORIGIN?.startsWith('https://') &&
  [env.APPLE_SIGNER_CERT, env.APPLE_SIGNER_KEY, env.APPLE_WWDR_CERT].every(path => existsSync(path)))
const appleBase = '/api/wallet/apple'
const googleKey = () => env.GOOGLE_WALLET_PRIVATE_KEY?.replace(/\\n/g, '\n')
let googleAuth

function protect(value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
}
function unprotect(value) {
  const buffer = Buffer.from(value, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey, buffer.subarray(0, 12))
  cipher.setAuthTag(buffer.subarray(12, 28))
  return Buffer.concat([cipher.update(buffer.subarray(28)), cipher.final()]).toString('utf8')
}

async function persistPass(card, provider) {
  const external = provider === 'google' && googleMode === 'live' ? env.GOOGLE_WALLET_ISSUER + '.' + card.id : card.id + '.' + provider
  const secret = provider === 'apple' ? protect(token()) : null
  return one(sql`insert into wallet_passes (tenant_id,card_id,provider,external_id,auth_token)
    values (${card.tenant_id},${card.id},${provider},${external},${secret})
    on conflict (card_id,provider) do update set external_id=excluded.external_id returning *`)
}

async function googleUpsert(resource, data) {
  googleAuth ??= new GoogleAuth({
    credentials: { client_email: env.GOOGLE_WALLET_EMAIL, private_key: googleKey() },
    scopes: ['https://www.googleapis.com/auth/wallet_object.issuer'],
  })
  const client = await googleAuth.getClient()
  const url = 'https://walletobjects.googleapis.com/walletobjects/v1/' + resource
  try {
    await client.request({ method: 'POST', url, data, timeout: 8000 })
  } catch (error) {
    if (error.response?.status !== 409) throw error
    const { id, ...fields } = data
    await client.request({ method: 'PATCH', url: url + '/' + encodeURIComponent(id), data: fields, timeout: 8000 })
  }
}

export function enqueueGoogleProgram(connection, programId) {
  if (googleMode === 'live') {
    return connection.execute(sql`insert into wallet_sync_jobs (program_id) values (${programId})`)
  }
}

export async function enqueueGoogleCard(connection, tenantId, cardId) {
  if (googleMode !== 'live') return
  const pass = await one(sql`insert into wallet_passes (tenant_id,card_id,provider,external_id)
    values (${tenantId},${cardId},'google',${env.GOOGLE_WALLET_ISSUER + '.' + cardId})
    on conflict (card_id,provider) do update set external_id=excluded.external_id where wallet_passes.external_id<>excluded.external_id returning id`, connection)
  if (pass) await connection.execute(sql`insert into wallet_sync_jobs (pass_id) values (${pass.id})`)
}

async function updateGoogleClass(card) {
  const classId = env.GOOGLE_WALLET_ISSUER + '.' + card.program_id
  const logo = card.logo ?? env.GOOGLE_WALLET_LOGO_URL
  if (!logo?.startsWith('https://')) throw new Error('Google Wallet nécessite un logo HTTPS.')
  await googleUpsert('loyaltyClass', {
    id: classId, issuerName: card.business, programName: card.program, reviewStatus: 'UNDER_REVIEW',
    programLogo: { sourceUri: { uri: logo } }, hexBackgroundColor: card.color,
  })
  return classId
}

async function syncGoogle(pass, card) {
  const classId = card.google_class_id === env.GOOGLE_WALLET_ISSUER + '.' + card.program_id
    ? card.google_class_id : await updateGoogleClass(card)
  await googleUpsert('loyaltyObject', {
    id: pass.external_id, classId, state: card.business_active && card.program_active ? 'ACTIVE' : 'INACTIVE',
    accountId: card.id, accountName: card.customer, barcode: { type: 'QR_CODE', value: 'fidelosh:' + card.code },
    loyaltyPoints: { label: card.kind === 'stamps' ? 'Tampons' : 'Points', balance: { int: card.balance } },
  })
}

function googleSaveLink(id) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const content = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
    iss: env.GOOGLE_WALLET_EMAIL, aud: 'google', typ: 'savetowallet', iat: Math.floor(Date.now() / 1000),
    origins: [new URL(env.PUBLIC_ORIGIN).origin], payload: { loyaltyObjects: [{ id }] },
  })
  const signature = createSign('RSA-SHA256').update(content).sign(googleKey(), 'base64url')
  return 'https://pay.google.com/gp/v/save/' + content + '.' + signature
}

async function appleCertificates() {
  const [signerCert, signerKey, wwdr] = await Promise.all([
    readFile(env.APPLE_SIGNER_CERT), readFile(env.APPLE_SIGNER_KEY), readFile(env.APPLE_WWDR_CERT),
  ])
  return { signerCert, signerKey, wwdr, signerKeyPassphrase: env.APPLE_SIGNER_KEY_PASSPHRASE }
}

async function sendApplePass(res, record, card) {
  const certificates = await appleCertificates()
  const buffers = {
    'icon.png': await readFile(new URL('./wallet-assets/icon.png', import.meta.url)),
    'icon@2x.png': await readFile(new URL('./wallet-assets/icon@2x.png', import.meta.url)),
  }
  const rgb = card.color.slice(1).match(/../g).map(hex => Number.parseInt(hex, 16)).join(', ')
  const pass = new PKPass(buffers, certificates, {
    serialNumber: record.external_id, passTypeIdentifier: env.APPLE_PASS_TYPE_ID, teamIdentifier: env.APPLE_TEAM_ID,
    organizationName: card.business, description: card.program, logoText: card.business,
    backgroundColor: 'rgb(' + rgb + ')', foregroundColor: 'rgb(255, 255, 255)',
    webServiceURL: new URL(appleBase, env.PUBLIC_ORIGIN).href, authenticationToken: unprotect(record.auth_token),
    voided: !card.business_active || !card.program_active,
  })
  pass.type = 'storeCard'
  pass.primaryFields.push({ key: 'balance', label: card.kind === 'stamps' ? 'Tampons' : 'Points', value: card.balance })
  pass.secondaryFields.push({ key: 'customer', label: 'Membre', value: card.customer })
  pass.setBarcodes({ format: 'PKBarcodeFormatQR', message: 'fidelosh:' + card.code, messageEncoding: 'utf-8' })
  res.set('Last-Modified', new Date(record.updated_at).toUTCString())
  res.attachment('fidelosh.pkpass').type('application/vnd.apple.pkpass').send(pass.getAsBuffer())
}

async function pushApple(pass, connection) {
  const devices = await rows(sql`select id,token from wallet_device_registrations where pass_id=${pass.id}`, connection)
  if (!devices.length) return
  const certs = await appleCertificates()
  const client = connect('https://api.push.apple.com', { cert: certs.signerCert, key: certs.signerKey, passphrase: certs.signerKeyPassphrase })
  client.on('error', () => {})
  try {
    for (const device of devices) {
      const result = await new Promise((resolve, reject) => {
        const request = client.request({
          ':method': 'POST', ':path': '/3/device/' + encodeURIComponent(unprotect(device.token)),
          'apns-topic': env.APPLE_PASS_TYPE_ID, 'apns-priority': '5', 'apns-push-type': 'background',
        })
        let status, body = ''
        request.setTimeout(8000, () => request.destroy(new Error('APNs timeout')))
        request.on('response', headers => { status = headers[':status'] })
        request.setEncoding('utf8')
        request.on('data', chunk => { body += chunk })
        request.on('error', reject)
        request.on('end', () => resolve({ status, body }))
        request.end('{}')
      })
      if (result.status === 410 || (result.status === 400 && result.body.includes('BadDeviceToken'))) {
        await connection.execute(sql`delete from wallet_device_registrations where id=${device.id} and token=${device.token}`)
      } else if (result.status !== 200) throw new Error('APNs HTTP ' + result.status)
    }
  } finally {
    client.destroy()
  }
}

async function processSyncJob(connection, job, handler) {
  try {
    await handler()
    await connection.execute(sql`update wallet_sync_jobs set finished=true,last_error=null,updated_at=now() where id=${job.id}`)
  } catch {
    await connection.execute(sql`update wallet_sync_jobs set attempts=attempts+1,finished=(attempts>=7),
      last_error='Synchronisation indisponible',run_at=now()+make_interval(secs=>least(3600, 15*power(2,attempts)::int)),
      updated_at=now() where id=${job.id}`)
  }
}

export async function runWalletJob(sync = { google: googleMode === 'mock' ? async () => {} : syncGoogle, apple: pushApple }) {
  return db.transaction(async connection => {
    const job = await one(sql`select j.id,j.pass_id,j.program_id from wallet_sync_jobs j where not j.finished and j.run_at<=now()
      order by j.run_at,j.id limit 1 for update skip locked`, connection)
    if (!job) return false
    if (job.program_id) {
      await processSyncJob(connection, job, async () => {
        if (googleMode !== 'live') throw new Error('Google Wallet disabled')
        await lockWalletTarget(connection, job.program_id)
        const program = await one(sql`select p.id as program_id,p.name as program,b.name as business,b.logo,b.color
          from loyalty_programs p join businesses b on b.id=p.business_id where p.id=${job.program_id}`, connection)
        if (!program) return
        const external = await updateGoogleClass(program)
        await connection.execute(sql`update loyalty_programs set google_class_id=${external} where id=${job.program_id}`)
      })
      return true
    }
    await lockWalletTarget(connection, job.pass_id)
    const pass = await one(sql`select id,card_id,provider,external_id from wallet_passes where id=${job.pass_id}`, connection)
    const card = await walletCard(pass.card_id, connection)
    await processSyncJob(connection, job, async () => {
      if (pass.provider === 'google') {
        if (googleMode === 'disabled') throw new Error('Google Wallet disabled')
        await sync.google(pass, card)
      } else {
        if (!appleEnabled) throw new Error('Apple Wallet disabled')
        await sync.apple(pass, connection)
      }
    })
    return true
  })
}

function lockWalletTarget(connection, id) {
  return connection.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'wallet:' + id},0))`)
}

async function backfillGoogle() {
  const prefix = env.GOOGLE_WALLET_ISSUER + '.'
  await db.transaction(async connection => {
    await lockWalletTarget(connection, 'google-bootstrap')
    await connection.execute(sql`insert into wallet_sync_jobs (program_id)
      select p.id from loyalty_programs p where p.google_class_id is distinct from (${prefix} || p.id::text)
      and not exists (select 1 from wallet_sync_jobs j where j.program_id=p.id and not j.finished)`)
    await connection.execute(sql`with targets as (
      insert into wallet_passes (tenant_id,card_id,provider,external_id)
      select c.tenant_id,c.id,'google',${prefix} || c.id::text from loyalty_cards c where c.archived_at is null
      on conflict (card_id,provider) do update set external_id=excluded.external_id
      where wallet_passes.external_id<>excluded.external_id returning id
    )
    insert into wallet_sync_jobs (pass_id) select id from targets`)
  })
}

export function startWalletWorker() {
  let bootstrap = googleMode === 'live'
  let pending
  async function drain() {
    try {
      if (bootstrap) {
        await backfillGoogle()
        bootstrap = false
      }
      for (let count = 0; count < 10 && await runWalletJob(); count++) { /* Drain a bounded batch. */ }
    } catch (error) {
      console.error('Wallet worker', { name: error.name, code: error.cause?.code ?? error.code })
    }
  }
  const interval = setInterval(() => {
    pending ??= drain().finally(() => { pending = undefined })
  }, 5000)
  return async () => {
    clearInterval(interval)
    await pending
  }
}

export function walletRoutes(app) {
  app.get('/api/wallet/status', (_req, res) => res.json({ google: googleMode, apple: appleEnabled ? 'live' : 'disabled' }))
  app.post('/api/customer/cards/:id/wallet/:provider', role('customer'), async (req, res) => {
    const provider = z.enum(['apple', 'google']).parse(req.params.provider)
    const card = await walletCard(z.uuid().parse(req.params.id))
    if (!card || card.user_id !== req.user.id) fail(404, 'Carte introuvable.')
    if (!card.program_active || !card.business_active) fail(409, 'Programme indisponible.')
    if (provider === 'apple' && !appleEnabled || provider === 'google' && googleMode === 'disabled') fail(503, 'Wallet indisponible.')
    const pass = await persistPass(card, provider)
    if (provider === 'apple') return sendApplePass(res, pass, card)
    if (googleMode === 'mock') return res.json({ mock: true, message: 'Mode développement Google Wallet. Aucun pass réel créé.' })
    try {
      await db.transaction(async connection => {
        await lockWalletTarget(connection, pass.id)
        await syncGoogle(pass, await walletCard(card.id, connection))
      })
      res.json({ url: googleSaveLink(pass.external_id) })
    } catch {
      await db.execute(sql`insert into wallet_sync_jobs (pass_id) values (${pass.id})`)
      res.status(503).json({ error: 'Synchronisation en attente. Réessayez bientôt.' })
    }
  })

  app.use(appleBase, (_req, _res, next) => appleEnabled ? next() : fail(404, 'Apple Wallet indisponible.'))
  const registration = appleBase + '/v1/devices/:device/registrations/:type'
  function validateType(req) {
    if (req.params.type !== env.APPLE_PASS_TYPE_ID) fail(404, 'Type de pass introuvable.')
  }
  async function authenticatedPass(req) {
    validateType(req)
    const pass = await one(sql`select * from wallet_passes where provider='apple' and external_id=${req.params.serial}`)
    const supplied = req.get('Authorization')?.match(/^ApplePass ([\w-]{43})$/)?.[1]
    if (!pass || !supplied || !timingSafeEqual(Buffer.from(digest(supplied)), Buffer.from(digest(unprotect(pass.auth_token))))) {
      fail(401, 'Pass non autorisé.')
    }
    return pass
  }
  app.post(registration + '/:serial', async (req, res) => {
    const pass = await authenticatedPass(req)
    const device = digest(z.string().min(8).max(256).parse(req.params.device))
    const value = z.string().regex(/^[\da-f]{32,256}$/i).parse(req.body?.pushToken)
    const created = await db.transaction(async connection => {
      const inserted = await one(sql`insert into wallet_device_registrations (pass_id,device,token)
        values (${pass.id},${device},${protect(value)}) on conflict do nothing returning id`, connection)
      if (!inserted) await connection.execute(sql`update wallet_device_registrations set token=${protect(value)},updated_at=now()
        where pass_id=${pass.id} and device=${device}`)
      return Boolean(inserted)
    })
    res.status(created ? 201 : 200).end()
  })
  app.delete(registration + '/:serial', async (req, res) => {
    const pass = await authenticatedPass(req)
    await db.execute(sql`delete from wallet_device_registrations where pass_id=${pass.id} and device=${digest(req.params.device)}`)
    res.status(200).end()
  })
  app.get(registration, async (req, res) => {
    validateType(req)
    const tag = z.string().regex(/^\d{1,20}$/).default('0').parse(req.query.passesUpdatedSince)
    const updated = await rows(sql`select w.external_id, (extract(epoch from w.updated_at)*1000000)::bigint::text as tag
      from wallet_passes w join wallet_device_registrations d on d.pass_id=w.id
      where w.provider='apple' and d.device=${digest(req.params.device)}
      and extract(epoch from w.updated_at)*1000000>${tag}::numeric order by w.updated_at desc`)
    if (!updated.length) return res.status(204).end()
    res.json({ serialNumbers: updated.map(row => row.external_id), lastUpdated: updated[0].tag })
  })
  app.get(appleBase + '/v1/passes/:type/:serial', async (req, res) => {
    const pass = await authenticatedPass(req)
    await sendApplePass(res, pass, await walletCard(pass.card_id))
  })
  app.post(appleBase + '/v1/log', (_req, res) => res.status(200).end())
}
