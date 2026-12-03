import { expect, test } from './fixtures.js'

// Panel izquierdo del generador: el campo principal va arriba y los tipos debajo.
const VIEWPORTS = [
  { nombre: 'escritorio 1280x720', width: 1280, height: 720 },
  { nombre: 'celular 390x844', width: 390, height: 844 },
]

for (const vp of VIEWPORTS) {
  test(`el campo principal se ve sin scrollear (${vp.nombre})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.goto('/')
    const campo = page.locator('#qr-content')
    await expect(campo).toBeVisible()
    await expect(campo).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
}

test('el campo principal va antes que la grilla de tipos', async ({ page }) => {
  await page.goto('/')
  const campo = await page.locator('#qr-content').boundingBox()
  const tipos = await page.getByRole('group', { name: 'Elegí qué querés compartir' }).boundingBox()
  expect(campo.y).toBeLessThan(tipos.y)
})

test('el campo principal tiene borde marcado y es más alto que un campo común', async ({ page }) => {
  await page.goto('/')
  const estilo = await page.locator('#qr-content').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { borde: parseFloat(cs.borderTopWidth), alto: el.getBoundingClientRect().height }
  })
  expect(estilo.borde).toBeGreaterThanOrEqual(2)
  expect(estilo.alto).toBeGreaterThanOrEqual(52)
})

test('los formularios de Wi-Fi y contacto también quedan arriba de los tipos', async ({ page }) => {
  await page.goto('/')
  const tipos = page.getByRole('group', { name: 'Elegí qué querés compartir' })
  for (const [nombre, campo] of [['Wi-Fi', '#wifi-name'], ['Contacto', '#vcard-name']]) {
    await tipos.getByRole('button', { name: nombre, exact: true }).click()
    const y = (await page.locator(campo).boundingBox()).y
    const yTipos = (await tipos.boundingBox()).y
    expect(y).toBeLessThan(yTipos)
  }
})
