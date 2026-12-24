import { expect, test } from './fixtures.js'

// Los logos oficiales de las marcas solo se pueden usar cuando el QR apunta a esa plataforma,
// se colocan sin modificar y se quitan si el destino deja de ser de la marca.
const seccion = (page, nombre) => page.locator('.editor-section-track').getByRole('button', { name: nombre, exact: true }).click()
const escribir = async (page, texto) => {
  await seccion(page, 'Contenido')
  await page.locator('#qr-content').fill(texto)
  await seccion(page, 'Logo')
}

test('los logos oficiales están bloqueados si el QR no apunta a esa marca', async ({ page, pageErrors }) => {
  await page.goto('/')
  await escribir(page, 'https://mitienda.com')
  for (const marca of ['Instagram', 'WhatsApp', 'Facebook', 'YouTube', 'LinkedIn', 'Telegram']) {
    await expect(page.locator('.qr-logo-option', { hasText: marca })).toBeDisabled()
  }
  // Cada botón muestra el logo real y explica el bloqueo a la vista.
  await expect(page.locator('.qr-logo-option', { hasText: 'Instagram' }).locator('img[src="/brand-logos/instagram.svg"]')).toBeVisible()
  await expect(page.getByText('Solo en QR de Instagram')).toBeVisible()
  // Los símbolos genéricos y TikTok (sin logo oficial) siguen libres.
  await expect(page.locator('.qr-logo-option', { hasText: 'Sitio web' })).toBeEnabled()
  await expect(page.locator('.qr-logo-option', { hasText: 'TikTok' })).toBeEnabled()
  expect(pageErrors).toEqual([])
})

test('el logo oficial se habilita con un enlace de la marca, se usa sin retocar y se quita al cambiar de destino', async ({ page, pageErrors }) => {
  await page.goto('/')
  await escribir(page, 'https://www.facebook.com/mipagina')

  const facebook = page.locator('.qr-logo-option', { hasText: 'Facebook' })
  await expect(facebook).toBeEnabled()
  const [peticion] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith('/brand-logos/facebook.png')),
    facebook.click()
  ])
  expect(peticion.url()).toContain('/brand-logos/facebook.png')

  await expect(page.getByText('Logo oficial: se usa sin modificar')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Agregar fondo blanco al logo' })).toHaveCount(0)

  await escribir(page, 'https://mitienda.com')
  await expect(page.getByText('Logo oficial: se usa sin modificar')).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
