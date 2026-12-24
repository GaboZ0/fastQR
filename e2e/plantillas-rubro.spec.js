import { expect, test } from './fixtures.js'

// Las plantillas por rubro cambian el diseño del QR (colores) y sugieren el tipo de contenido
// sin pisar lo que la persona ya escribió.
const seccion = (page, nombre) => page.locator('.editor-section-track').getByRole('button', { name: nombre, exact: true }).click()

test('una plantilla de rubro cambia el diseño y sugiere el tipo Wi-Fi con el formulario vacío', async ({ page, pageErrors }) => {
  await page.goto('/')
  await seccion(page, 'Colores')
  const colores = page.locator('.color-swatch-value')
  await expect(colores.first()).toBeVisible()
  const antes = await colores.allTextContents()

  await seccion(page, 'Plantillas')
  const tarjeta = page.getByRole('button', { name: /Wi-Fi para locales/ })
  await expect(tarjeta.locator('svg, img').first()).toBeVisible()
  await tarjeta.click()

  await expect(tarjeta).toHaveAttribute('aria-pressed', 'true')
  await seccion(page, 'Contenido')
  await expect(page.locator('#wifi-name')).toBeVisible()
  const despues = await colores.allTextContents()
  expect(despues).not.toEqual(antes)
  expect(despues).toContain('#134E4A')
  expect(pageErrors).toEqual([])
})

test('con contenido escrito, la plantilla cambia el diseño pero no el tipo ni el texto', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.locator('#qr-content').fill('https://mitienda.com')

  await seccion(page, 'Plantillas')
  const menu = page.getByRole('button', { name: /Menú de restaurante/ })
  await menu.click()
  await expect(menu).toHaveAttribute('aria-pressed', 'true')
  await seccion(page, 'Colores')
  await expect(page.locator('.color-swatch-value', { hasText: '#7C2D12' }).first()).toBeVisible()

  await seccion(page, 'Plantillas')
  await page.getByRole('button', { name: /Wi-Fi para locales/ }).click()
  await expect(page.locator('#wifi-name')).toHaveCount(0)
  await expect(page.locator('#qr-content')).toHaveValue('https://mitienda.com')
  expect(pageErrors).toEqual([])
})
