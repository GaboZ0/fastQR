import { expect, test } from './fixtures.js'

const png = (page) => page.getByRole('button', { name: 'PNG', exact: true })
const seccion = (page, nombre) => page.locator('.editor-section-track').getByRole('button', { name: nombre, exact: true })

test('muestra un QR de ejemplo sin descarga y genera el real con una dirección sin https', async ({ page, pageErrors }) => {
  await page.goto('/')
  await expect(page.getByText('Ejemplo', { exact: true })).toBeVisible()
  await expect(png(page)).toBeDisabled()
  await page.locator('#qr-content').fill('mitienda.com/menu')
  await expect(page.getByText('Tu QR está listo')).toBeVisible()
  await expect(png(page)).toBeEnabled()
  await expect(page.getByText('Ejemplo', { exact: true })).toHaveCount(0)
  expect(pageErrors).toEqual([])
})

test('cada pestaña muestra solo su panel y conserva el contenido', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.locator('#qr-content').fill('mitienda.com')
  await seccion(page, 'Colores').click()
  await expect(page.locator('#editor-colors')).toBeVisible()
  await expect(page.locator('#qr-content')).toBeHidden()
  await seccion(page, 'Contenido').click()
  await expect(page.locator('#qr-content')).toHaveValue('mitienda.com')
  expect(pageErrors).toEqual([])
})

test('arma un cartel y lo descarga en PDF', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.locator('#qr-content').fill('mitienda.com')
  await page.getByRole('button', { name: 'Cartel' }).click()
  const cartel = page.getByRole('dialog')
  await expect(cartel.getByRole('heading', { name: 'Cartel para imprimir' })).toBeVisible()
  const [descarga] = await Promise.all([page.waitForEvent('download'), cartel.getByRole('button', { name: 'Descargar PDF' }).click()])
  expect(descarga.suggestedFilename()).toMatch(/\.pdf$/)
  expect(pageErrors).toEqual([])
})

test('cada página tiene su dirección y «atrás» vuelve a la anterior', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Planes y precios' }).click()
  await expect(page).toHaveURL(/\/precios$/)
  await expect(page).toHaveTitle('Planes y precios | fastqr')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elegí cómo querés potenciar fastqr.')
  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await expect(page.locator('#qr-content')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('la portada en inglés vive en /en/ y sigue en inglés al navegar', async ({ page, pageErrors }) => {
  await page.goto('/en/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create your free QR code')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
  expect(pageErrors).toEqual([])
})
