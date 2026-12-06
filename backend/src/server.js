import { createApp } from './app.js'
import { startWalletWorker } from './wallet.js'
import { pool } from './database.js'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL est requise.')
const port = Number(process.env.PORT ?? 3001)
const server = createApp().listen(port, () => console.info('API Fidelosh sur le port ' + port))
const stopWorker = startWalletWorker()
function shutdown() {
  process.removeListener('SIGTERM', shutdown)
  process.removeListener('SIGINT', shutdown)
  const closeServer = new Promise(resolve => server.close(resolve))
  void Promise.all([closeServer, stopWorker()]).then(() => pool.end()).catch(error => {
    console.error('Arrêt de Fidelosh', { name: error.name, code: error.code })
    process.exitCode = 1
  })
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
