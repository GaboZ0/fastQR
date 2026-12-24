import { expect, test } from './fixtures.js'

// En pantallas angostas la barra de secciones (Contenido, Plantillas, Logo…) desborda y no tiene barra
// de scroll: también hay que poder moverla con la rueda o con las flechas ‹ ›.
test.use({ viewport: { width: 390, height: 800 } })

const scrollLeft = (page) => page.locator('.editor-section-track').evaluate((el) => el.scrollLeft)

test('la rueda del mouse desplaza la barra de secciones hacia el costado', async ({ page, pageErrors }) => {
  await page.goto('/')
  const pista = page.locator('.editor-section-track')
  await expect(pista).toBeVisible()
  expect(await scrollLeft(page)).toBe(0)

  const caja = await pista.boundingBox()
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => scrollLeft(page)).toBeGreaterThan(0)
  expect(pageErrors).toEqual([])
})

test('las flechas llevan hasta cada borde y se desactivan al llegar', async ({ page, pageErrors }) => {
  await page.goto('/')
  const izquierda = page.getByRole('button', { name: 'Desplazar secciones a la izquierda' })
  const derecha = page.getByRole('button', { name: 'Desplazar secciones a la derecha' })

  await expect(izquierda).toBeDisabled()
  await expect(derecha).toBeEnabled()

  // Se llega al final con clics sucesivos: la última sección (Exportar) queda alcanzable.
  for (let i = 0; i < 6 && (await derecha.isEnabled()); i += 1) {
    await derecha.click()
    await page.waitForTimeout(350)
  }
  await expect(derecha).toBeDisabled()
  await expect(izquierda).toBeEnabled()
  await expect(page.locator('.editor-section-track').getByRole('button', { name: 'Exportar' })).toBeInViewport()

  await izquierda.click()
  await expect.poll(() => scrollLeft(page)).toBeLessThan(await page.locator('.editor-section-track').evaluate((el) => el.scrollWidth - el.clientWidth))
  expect(pageErrors).toEqual([])
})
