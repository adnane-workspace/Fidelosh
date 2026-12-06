import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { db, sql } from './database.js'
import { fail, handleError } from './http.js'
import { authRoutes, loadSession } from './auth.js'
import { customerRoutes } from './customer-routes.js'
import { merchantRoutes } from './merchant-routes.js'
import { adminRoutes } from './admin-routes.js'
import { walletRoutes } from './wallet.js'
import { receiptRoutes } from './receipt-routes.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
  app.use('/api', (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' })
    next()
  })
  const message = { error: 'Trop de requêtes. Réessayez dans quelques instants.' }
  app.use('/api', rateLimit({ windowMs: 60000, limit: 240, message }))
  app.use('/api/auth', rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    message,
    skip: req => req.method === 'GET' || req.method === 'HEAD',
  }))
  app.use('/api', (req, _res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.get('Origin')
      const expected = process.env.NODE_ENV === 'production' ? process.env.PUBLIC_ORIGIN : undefined
      if (req.get('Sec-Fetch-Site') === 'cross-site' || (origin && expected && origin !== new URL(expected).origin)) {
        fail(403, 'Requête refusée.')
      }
    }
    next()
  })
  app.use(express.json({ limit: '24kb' }))
  app.use('/api', loadSession)
  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute(sql`select 1`)
      res.json({ status: 'ok', database: 'ok' })
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unavailable' })
    }
  })
  authRoutes(app)
  customerRoutes(app)
  merchantRoutes(app)
  receiptRoutes(app)
  adminRoutes(app)
  walletRoutes(app)
  app.use('/api', (_req, _res) => fail(404, 'Route introuvable.'))
  app.use(handleError)
  return app
}
