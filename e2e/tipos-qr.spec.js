import { expect, test } from './fixtures.js'

// Tipos de QR con varios campos: cada uno habilita la descarga cuando están los datos obligatorios.
const tipo = (page, nombre) => page.getByRole('group', { name: 'Elegí qué querés compartir' }).getByRole('button', { name: nombre, exact: true })
const abrir = async (page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver todos' }).click()
}

test('muestra los tipos nuevos en el selector', async ({ page }) => {
  await abrir(page)
  for (const nombre of ['Texto', 'Correo electrónico', 'SMS', 'Llamada telefónica', 'Ubicación', 'Evento', 'Facebook', 'YouTube', 'TikTok', 'LinkedIn', 'Telegram', 'X (Twitter)']) {
    await expect(tipo(page, nombre)).toBeVisible()
  }
})

test('correo: pide el destinatario y habilita la descarga cuando es válido', async ({ page, pageErrors }) => {
  await abrir(page)
  await tipo(page, 'Correo electrónico').click()
  const descarga = page.getByRole('button', { name: 'PNG', exact: true })
  await expect(descarga).toBeDisabled()
  await page.locator('#qr-extra-to').fill('hola@ejemplo.com')
  await page.locator('#qr-extra-subject').fill('Consulta')
  await expect(descarga).toBeEnabled()
  expect(pageErrors).toEqual([])
})

test('evento: exige nombre y fecha de inicio', async ({ page, pageErrors }) => {
  await abrir(page)
  await tipo(page, 'Evento').click()
  const descarga = page.getByRole('button', { name: 'PNG', exact: true })
  await page.locator('#qr-extra-title').fill('Cumpleaños de Ana')
  await expect(descarga).toBeDisabled()
  await page.locator('#qr-extra-start').fill('2026-12-24T21:00')
  await expect(descarga).toBeEnabled()
  expect(pageErrors).toEqual([])
})

test('un perfil inválido muestra el error y un enlace de otro sitio se rechaza', async ({ page }) => {
  await abrir(page)
  await tipo(page, 'Facebook').click()
  await page.locator('#qr-extra-handle').fill('https://mitienda.com/x')
  await expect(page.getByText('Ingresá un usuario o enlace válido de Facebook.').first()).toBeVisible()
})

test('en un QR de Facebook se habilita su logo oficial', async ({ page }) => {
  await abrir(page)
  await tipo(page, 'Facebook').click()
  await page.locator('#qr-extra-handle').fill('mipagina')
  await page.locator('.editor-section-track').getByRole('button', { name: 'Logo', exact: true }).click()
  await expect(page.locator('.qr-logo-option', { hasText: 'Facebook' })).toBeEnabled()
  await expect(page.locator('.qr-logo-option', { hasText: 'YouTube' })).toBeDisabled()
})
