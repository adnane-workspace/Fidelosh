import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

if (!process.env.TEST_DATABASE_URL) throw new Error('Définissez TEST_DATABASE_URL sur une base de test migrée.')
export default defineConfig({
  testDir: './tests', workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5180' },
  webServer: [
    { command: 'node src/server.js', cwd: resolve('backend'), url: 'http://localhost:3011/api/health',
      env: { PORT: '3011', DATABASE_URL: process.env.TEST_DATABASE_URL, NODE_ENV: 'test', GOOGLE_WALLET_MOCK: '1' } },
    { command: 'pnpm exec vite --port 5180 --strictPort --bypass-lock', cwd: resolve('frontend'), url: 'http://localhost:5180',
      env: { API_PROXY_TARGET: 'http://localhost:3011' } },
  ],
})
