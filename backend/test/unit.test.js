import assert from 'node:assert/strict'
import test from 'node:test'
import { digest, earning, hashPassword, token, verifyPassword } from '../src/security.js'

test('currency uses integer minor units and rounds down', () => {
  assert.equal(earning('points', 1999, 1000), 1)
  assert.equal(earning('points', 999, 1000), 0)
  assert.equal(earning('stamps', 9, 1), 9)
})
test('passwords use individual salts and reject mismatches', async () => {
  const first = await hashPassword('correct horse battery staple')
  const second = await hashPassword('correct horse battery staple')
  assert.notEqual(first, second)
  assert.equal(await verifyPassword('correct horse battery staple', first), true)
  assert.equal(await verifyPassword('wrong horse battery staple', first), false)
})
test('QR and session tokens are opaque and unique', () => {
  const first = token()
  assert.match(first, /^[\w-]{43}$/)
  assert.notEqual(first, token())
  assert.match(digest(first), /^[\da-f]{64}$/)
})
