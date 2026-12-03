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

// Tipos de contenido: una sola fila deslizable y «Ver todos» para la grilla completa.
const grupoTipos = (page) => page.getByRole('group', { name: 'Elegí qué querés compartir' })
const NOMBRES_TIPOS = [
  'Página web / Enlace', 'WhatsApp', 'Wi-Fi', 'Instagram', 'PDF / Archivo', 'Contacto', 'Texto', 'Correo electrónico', 'SMS',
  'Llamada telefónica', 'Ubicación', 'Evento', 'Facebook', 'YouTube', 'TikTok', 'LinkedIn', 'Telegram', 'X (Twitter)',
]

test('los tipos arrancan en una sola fila y los más usados van primero', async ({ page }) => {
  await page.goto('/')
  const botones = grupoTipos(page).locator('button[aria-pressed]')
  await expect(botones).toHaveCount(NOMBRES_TIPOS.length)
  const primeros = await botones.evaluateAll((els) => els.slice(0, 6).map((el) => el.textContent.trim()))
  expect(primeros).toEqual(['Página web / Enlace', 'WhatsApp', 'Wi-Fi', 'Instagram', 'Texto', 'Correo electrónico'])
  const filas = await botones.evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size)
  expect(filas).toBe(1)
})

test('«Ver todos» despliega la grilla y todos los tipos quedan alcanzables', async ({ page }) => {
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Ver todos' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(page.getByRole('button', { name: 'Ver menos' })).toHaveAttribute('aria-expanded', 'true')
  for (const nombre of NOMBRES_TIPOS) {
    const boton = grupoTipos(page).getByRole('button', { name: nombre, exact: true })
    await boton.scrollIntoViewIfNeeded()
    await expect(boton).toBeInViewport()
  }
  await page.getByRole('button', { name: 'Ver menos' }).click()
  await expect(page.getByRole('button', { name: 'Ver todos' })).toHaveAttribute('aria-expanded', 'false')
})

// En celulares y tablets (hasta 900px) el panel no tiene scroll propio: usa el de la página.
for (const [width, height] of [[390, 844], [768, 1024], [900, 600]]) {
  test(`el panel no tiene scroll propio en ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const panel = page.locator('.editor-scroll')
    const estilo = await panel.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { overflowY: cs.overflowY, maxHeight: cs.maxHeight, desborda: el.scrollHeight > el.clientHeight + 1 }
    })
    expect(estilo.overflowY).toBe('visible')
    expect(estilo.maxHeight).toBe('none')
    expect(estilo.desborda).toBe(false)
    await expect(panel).not.toHaveClass(/has-more-below/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
}

test('en escritorio ancho el panel conserva su scroll interno', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const overflowY = await page.locator('.editor-scroll').evaluate((el) => getComputedStyle(el).overflowY)
  expect(overflowY).toBe('auto')
})

// Pistas de scroll: degradé cuando hay más contenido abajo (panel) o a los costados (pestañas).
test('el panel muestra un degradé abajo mientras queda contenido y lo saca al llegar al final', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const panel = page.locator('.editor-scroll')
  await expect(panel).toHaveClass(/has-more-below/)
  const mascara = await panel.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)
  expect(mascara).not.toBe('none')
  await panel.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await expect(panel).not.toHaveClass(/has-more-below/)
  await expect(panel).toHaveClass(/has-more-above/)
})

test('la barra de pestañas marca que hay más a la derecha y a la izquierda al deslizar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const pista = page.locator('.editor-section-track')
  await expect(pista).toHaveClass(/scroll-fade-end/)
  await expect(pista).not.toHaveClass(/scroll-fade-start/)
  await pista.evaluate((el) => { el.scrollLeft = el.scrollWidth })
  await expect(pista).toHaveClass(/scroll-fade-start/)
  await expect(pista).not.toHaveClass(/scroll-fade-end/)
})

test('cambiar de tipo sigue funcionando y deja visible el seleccionado', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver todos' }).click()
  const telegram = grupoTipos(page).getByRole('button', { name: 'Telegram', exact: true })
  await telegram.click()
  await expect(telegram).toHaveAttribute('aria-pressed', 'true')
  await expect(grupoTipos(page).getByRole('button', { name: 'Página web / Enlace', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Ver menos' }).click()
  // El tipo elegido queda dentro de la fila visible (se mide contra la caja de la fila, que recorta lo demás).
  await expect.poll(async () => grupoTipos(page).evaluate((fila) => {
    const el = fila.querySelector('[aria-pressed="true"]').getBoundingClientRect()
    const caja = fila.getBoundingClientRect()
    return el.left >= caja.left - 1 && el.right <= caja.right + 1
  })).toBe(true)
})

test('en los tipos con varios campos solo el primero tiene el estilo de campo principal', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver todos' }).click()
  await grupoTipos(page).getByRole('button', { name: 'Correo electrónico', exact: true }).click()
  const campos = page.locator('.main-field input[type="text"], .main-field input[type="email"], .main-field textarea')
  expect(await campos.count()).toBeGreaterThan(1)
  const alturas = await campos.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  expect(alturas[0]).toBeGreaterThanOrEqual(56)
  expect(alturas[1]).toBeLessThan(56)
})
