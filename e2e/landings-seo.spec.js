import { expect, test } from './fixtures.js'

// Landings estáticas generadas por scripts/generar-seo.mjs: cargan y su botón abre el generador con el tipo correcto.
const LANDINGS = [
  { ruta: '/crear-qr-youtube/', h1: 'Crear QR para YouTube gratis', tipo: 'url' },
  { ruta: '/crear-qr-menu-restaurante/', h1: 'Crear QR para menú de restaurante gratis', tipo: 'pdf' },
  { ruta: '/en/create-google-maps-qr/', h1: 'Create a free Google Maps and reviews QR code', tipo: 'url' },
]

for (const { ruta, h1, tipo } of LANDINGS) {
  test(`la landing ${ruta} carga y su botón abre el generador`, async ({ page, pageErrors }) => {
    // El servidor de Vite (dev) no resuelve «/carpeta/» a su index.html como Vercel: se pide el archivo.
    const respuesta = await page.goto(`${ruta}index.html`)
    expect(respuesta?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${ruta}$`))

    await page.locator('a.cta').click()
    await expect(page).toHaveURL(new RegExp(`/\\?tipo=${tipo}$`))
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    expect(pageErrors).toEqual([])
  })
}

test('el sitemap se sirve como XML y lista las landings nuevas', async ({ request }) => {
  const respuesta = await request.get('/sitemap.xml')
  expect(respuesta.status()).toBe(200)
  const xml = await respuesta.text()
  expect(xml).toContain('<loc>https://www.fastqr.com.ar/crear-qr-tiktok/</loc>')
  expect(xml).toContain('<loc>https://www.fastqr.com.ar/en/create-restaurant-menu-qr/</loc>')
})
