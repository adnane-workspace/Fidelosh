/* global Image, document */
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('un commerce crée un programme, un client le rejoint et le scanner crédite sa carte', async ({ browser, page }) => {
  const suffix = randomUUID()
  const password = 'Fidelosh testing 2026!'
  await page.goto('/register')
  await page.getByLabel('Nom complet').fill('Marchand Fidelosh')
  await page.getByLabel('Adresse e-mail').fill('marchand.' + suffix + '@fidelosh.test')
  await page.getByLabel('Mot de passe').fill(password)
  await page.getByLabel('Nom du commerce').fill('Café Brume')
  await page.getByRole('button', { name: 'Créer mon espace commerce' }).click()
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible()
  await page.getByRole('link', { name: 'Programmes', exact: true }).click()
  await page.getByLabel('Nom du programme', { exact: true }).fill('Les habitués')
  await page.getByLabel('Première récompense').fill('Un café offert')
  await page.getByLabel('Seuil de déblocage').fill('3')
  await page.getByRole('button', { name: 'Créer le programme' }).click()
  await expect(page.getByRole('heading', { name: 'Les habitués' })).toBeVisible()
  await page.getByRole('link', { name: 'Identité visuelle' }).click()
  const path = await page.getByRole('link', { name: 'Page publique' }).getAttribute('href')
  const client = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: 'http://localhost:5180' })
  try {
    const customer = await client.newPage()
    await customer.goto(path)
    await customer.getByRole('button', { name: 'Obtenir ma carte' }).click()
    await customer.getByLabel('Nom complet').fill('Client Fidèle')
    await customer.getByLabel('Adresse e-mail').fill('client.' + suffix + '@fidelosh.test')
    await customer.getByLabel('Mot de passe').fill(password)
    await customer.getByRole('button', { name: 'Créer mon compte' }).click()
    const qrImage = customer.locator('img[alt="QR code de votre carte de fidélité"]')
    await expect(qrImage).toBeVisible()
    const qr = await qrImage.getAttribute('src')
    await page.addInitScript(({ qr }) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const image = new Image()
        image.src = qr
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = 640
        canvas.height = 480
        const ctx = canvas.getContext('2d')
        const stream = canvas.captureStream(15)
        const [track] = stream.getVideoTracks()
        const timer = setInterval(() => {
          if (!stream.active || track.readyState === 'ended') return clearInterval(timer)
          ctx.fillStyle = 'white'
          ctx.fillRect(0, 0, 640, 480)
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(image, 230, 150, 180, 180)
        }, 50)
        return stream
      }
    }, { qr })
    await page.getByRole('link', { name: 'Scanner QR' }).click()
    await page.getByRole('button', { name: 'Activer la caméra' }).click()
    await expect(page.getByRole('heading', { name: 'Client Fidèle' })).toBeVisible()
    await page.getByLabel('Nombre de tampons').fill('3')
    await page.getByRole('button', { name: 'Vérifier l’opération' }).click()
    await page.getByRole('button', { name: 'Confirmer la transaction' }).click()
    await expect(customer.getByText('Prêt à utiliser')).toBeVisible({ timeout: 12000 })
    await page.getByRole('button', { name: 'Utiliser en caisse', exact: true }).click()
    await page.getByRole('button', { name: 'Confirmer la transaction' }).click()
    await expect(customer.getByText('À débloquer')).toBeVisible({ timeout: 12000 })
    await expect(customer.getByText('Un café offert', { exact: true })).toHaveCount(2)
    const cardUrl = customer.url()
    await customer.goto(path)
    await expect(customer).toHaveURL(cardUrl)
  } finally {
    await client.close()
  }
})
