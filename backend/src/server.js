import { createApp } from './app.js'
import { startWalletWorker } from './wallet.js'
import { pool } from './database.js'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL est requise.')
const port = Number(process.env.PORT ?? 3001)
const server = createApp().listen(port, () => console.info('API Fidelosh sur le port ' + port))
const stopWorker = startWalletWorker()
process.once('SIGTERM', () => {
  stopWorker()
  server.close(() => void pool.end())
})
