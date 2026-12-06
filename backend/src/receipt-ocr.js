import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { createWorker } from 'tesseract.js'

const require = createRequire(import.meta.url)
const langPath = join(dirname(require.resolve('@tesseract.js-data/eng')), '4.0.0')
let running = false

export function extractReceiptTotal(text) {
  const lines = text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().split(/\r?\n/)
  const candidates = []
  for (const [index, line] of lines.entries()) {
    if (/SOUS[ -]?TOTAL|SUB[ -]?TOTAL|TOTAL\s+(?:HT|TVA|REMISE|ARTICLES)|ECONOMIE/i.test(line)) continue
    const explicit = /\b(?:TOTAL\s+TTC|NET\s+A\s+PAYER|MONTANT\s+(?:TOTAL|A\s+PAYER)|TOTAL\s+A\s+PAYER|AMOUNT\s+DUE|GRAND\s+TOTAL)\b/.exec(line)
    const label = explicit ?? /\bTOTAL\b/.exec(line)
    if (!label) continue
    let matches = [...line.slice(label.index + label[0].length).matchAll(/\d+(?:[ .',]\d{3})*[.,]\d{2}(?!\d)/g)]
    if (!matches.length) matches = [...(lines[index + 1] ?? '').matchAll(/^\s*(?:MAD|DH|DHS)?\s*(\d+(?:[ .',]\d{3})*[.,]\d{2})(?!\d)/g)]
    const amount = matches.at(-1)?.[0].match(/\d[\d .',]*\d/)?.[0]
    if (!amount) continue
    const minor = Number(amount.replace(/\D/g, ''))
    if (minor > 0 && minor <= 10000000) candidates.push({ minor, priority: explicit ? 2 : 1 })
  }
  const priority = Math.max(0, ...candidates.map(candidate => candidate.priority))
  const values = new Set(candidates.filter(candidate => candidate.priority === priority).map(candidate => candidate.minor))
  return values.size === 1 ? [...values][0] : null
}

export async function detectReceiptTotal(image) {
  if (running) return null
  running = true
  let worker
  let timer
  try {
    const workerError = Promise.withResolvers()
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, 18000, null) })
    const job = createWorker('eng', 1, {
      langPath, cacheMethod: 'none', errorHandler: workerError.reject,
    }).then(async instance => {
      if (!timer) {
        await instance.terminate()
        return null
      }
      worker = instance
      const { data } = await worker.recognize(image)
      return extractReceiptTotal(data.text)
    })
    return await Promise.race([job, timeout, workerError.promise])
  } catch (error) {
    console.warn('Lecture du ticket indisponible', { name: error.name })
    return null
  } finally {
    clearTimeout(timer)
    timer = undefined
    try {
      await worker?.terminate()
    } finally {
      running = false
    }
  }
}
