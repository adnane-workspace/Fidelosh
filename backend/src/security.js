import { createHash, randomBytes, scrypt as derive, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
const scrypt = promisify(derive)
export const token = () => randomBytes(32).toString('base64url')
export const digest = value => createHash('sha256').update(value).digest('hex')

export async function hashPassword(password, salt = token()) {
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex')
}

export async function verifyPassword(password, stored) {
  const candidate = await hashPassword(password, stored.split(':')[0])
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))
}

export function earning(kind, amount, rate, pointsPerSpend = 1) {
  return kind === 'stamps' ? amount : Math.floor(amount / rate) * pointsPerSpend
}
