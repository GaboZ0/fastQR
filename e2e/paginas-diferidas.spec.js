import { expect, test } from './fixtures.js'

// Páginas que se descargan recién al entrar (carga diferida). Si el chunk falla, estas pruebas lo detectan.

test('las páginas legales y de contacto se abren desde el pie y se ven en inglés', async ({ page, pageErrors }) => {
  await page.goto('/')
  const footer = page.getByRole('contentinfo')

  await footer.getByRole('button', { name: 'Privacidad' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Política de privacidad' })).toBeVisible()

  await footer.getByRole('button', { name: 'Términos y condiciones' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible()

  await footer.getByRole('button', { name: 'Contacto' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Contactate con fastqr' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Preparar correo/ })).toBeVisible()

  await page.getByRole('group', { name: 'Seleccionar idioma' }).getByRole('button', { name: 'EN' }).click()
  await footer.getByRole('button', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()

  expect(pageErrors).toEqual([])
})

test('Mis QR muestra el historial vacío de un visitante y vuelve al generador', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('button', { name: 'Mis QR' }).click()
  await expect(page.getByRole('heading', { name: 'Todavía no tenés códigos guardados' })).toBeVisible()

  await page.getByRole('button', { name: 'Crear mi primer QR' }).click()
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  expect(pageErrors).toEqual([])
})

// Regresión: shortener.css solo se cargaba al entrar al acortador, así que QR dinámicos, donaciones, etc.
// se veían sin estilos si se abrían primero. Debe estar siempre en la hoja inicial.
test('las páginas que usan los estilos del acortador se ven con estilo sin pasar por el acortador', async ({ page, pageErrors }) => {
  await page.goto('/donaciones')
  const intro = page.locator('.shortener-intro')
  await expect(intro).toBeVisible()
  await expect(intro).toHaveCSS('text-align', 'center')
  await expect(page.locator('.shortener-panel')).toHaveCSS('border-top-width', '1px')
  expect(pageErrors).toEqual([])
})
