export const locale = import.meta.env.VITE_LOCALE ?? 'fr'
document.documentElement.lang = locale
document.documentElement.dir = ['ar', 'fa', 'he', 'ur'].includes(locale.split('-')[0]) ? 'rtl' : 'ltr'
export const number = new Intl.NumberFormat(locale)
const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
export const date = value => dateFormat.format(new Date(value))
export const units = kind => kind === 'stamps' ? 'tampons' : 'points'

export function pointsRule(program) {
  const { points_per_spend: points, spend_minor: spend } = program
  return number.format(points) + (points === 1 ? ' point' : ' points') + ' par tranche de ' + number.format(spend / 100) + ' DH'
}

export async function api(path, method = 'GET', body, key) {
  const response = await fetch('/api' + path, {
    method, headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return readResponse(response)
}

export async function readResponse(response) {
  if (response.status === 204) return undefined
  if (response.headers.get('content-type')?.includes('application/vnd.apple.pkpass') && response.ok) return response.blob()
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) throw new Error('Réponse inattendue du serveur.')
  const data = await response.json()
  if (!response.ok) throw new Error(data.error + (data.fields?.length ? ' (' + data.fields.join(', ') + ')' : ''))
  return data
}
export const segments = () => window.location.pathname.split('/').filter(Boolean)
export const home = user => user.role === 'customer' ? '/wallet' : user.role === 'admin' ? '/admin' : '/dashboard'
export const categories = ['café', 'restaurant', 'boulangerie', 'salon de beauté', 'barbier', 'commerce']
