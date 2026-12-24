import { expect, test } from './fixtures.js'

// Landings estáticas generadas por scripts/generar-seo.mjs: cargan y su botón abre el generador con el tipo correcto.
const LANDINGS = [
  { ruta: '/crear-qr-youtube/', h1: 'Crear QR para YouTube gratis', tipo: 'url' },
  { ruta: '/crear-qr-menu-restaurante/', h1: 'Crear QR para menú de restaurante gratis', tipo: 'pdf' },
  { ruta: '/en/create-google-maps-qr/', h1: 'Create a free Google Maps and reviews QR code', tipo: 'url' },
  { ruta: '/crear-qr-evento/', h1: 'Crear QR de evento para el calendario gratis', tipo: 'event' },
  { ruta: '/en/create-telegram-qr/', h1: 'Create a free Telegram QR code', tipo: 'telegram' },
]

for (const { ruta, h1, tipo } of LANDINGS) {
  test(`la landing ${ruta} carga y su botón abre el generador`, async ({ page, pageErrors }) => {
    // El servidor de Vite (dev) no resuelve «/carpeta/» a su index.html como Vercel: se pide el archivo.
    const respuesta = await page.goto(`${ruta}index.html`)
    expect(respuesta?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${ruta}$`))

    await page.locator('a.cta').click()
    await expect(page).toHaveURL(new RegExp(`${ruta.startsWith('/en/') ? '/en/' : ':\\d+/'}\\?tipo=${tipo}$`))
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    expect(pageErrors).toEqual([])
  })
}

// Las landings siguen el tema guardado por la app (claves de localStorage `fastqr-theme`) y muestran un solo logo.
for (const tema of ['light', 'dark']) {
  test(`la landing respeta el tema ${tema} y muestra un solo logo`, async ({ page, pageErrors }) => {
    await page.addInitScript((valor) => window.localStorage.setItem('fastqr-theme', valor), tema)
    await page.goto('/crear-qr-wifi/index.html')
    await expect(page.locator('html')).toHaveAttribute('data-theme', tema)
    await expect(page.locator('.brand img:visible')).toHaveCount(1)
    const fondo = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(fondo).toBe(tema === 'dark' ? 'rgb(20, 20, 19)' : 'rgb(247, 246, 243)')
    expect(pageErrors).toEqual([])
  })
}

test('el selector ES | EN lleva a la misma página en el otro idioma', async ({ page }) => {
  await page.goto('/crear-qr-wifi/index.html')
  await expect(page.locator('.lang a[aria-current="true"]')).toHaveText('ES')
  await expect(page.locator('.lang a', { hasText: 'EN' })).toHaveAttribute('href', 'https://www.fastqr.com.ar/en/create-wifi-qr/')
})

test('el sitemap se sirve como XML y lista las landings nuevas', async ({ request }) => {
  const respuesta = await request.get('/sitemap.xml')
  expect(respuesta.status()).toBe(200)
  const xml = await respuesta.text()
  expect(xml).toContain('<loc>https://www.fastqr.com.ar/crear-qr-tiktok/</loc>')
  expect(xml).toContain('<loc>https://www.fastqr.com.ar/en/create-restaurant-menu-qr/</loc>')
})


test('la portada conserva el generador antes del contenido SEO inferior', async ({ page, pageErrors }) => {
  await page.addInitScript(() => window.localStorage.setItem('fastqr-language', 'es'))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Generá tu código QR gratis' })).toBeVisible()
  await expect(page.locator('.workspace')).toBeVisible()
  await expect(page.locator('.seo-home-content')).toBeVisible()
  await expect(page.locator('#support-fastqr')).toHaveCount(0)
  await expect(page.locator('.footer').getByRole('link', { name: 'Apoyar fastqr' })).toBeVisible()

  const positions = await page.evaluate(() => {
    const generator = document.querySelector('.workspace')
    const seo = document.querySelector('.seo-home-content')
    return {
      generatorTop: generator.getBoundingClientRect().top + window.scrollY,
      generatorBottom: generator.getBoundingClientRect().bottom + window.scrollY,
      seoTop: seo.getBoundingClientRect().top + window.scrollY,
    }
  })
  expect(positions.seoTop).toBeGreaterThan(positions.generatorBottom)
  expect(positions.generatorTop).toBeLessThan(positions.seoTop)
  await expect(page.locator('.seo-home-content').getByRole('heading', { level: 2 })).toBeVisible()
  expect(pageErrors).toEqual([])
})
