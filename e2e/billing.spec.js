import { expect, test } from './fixtures.js'

const PROMO_KEY = 'fastqr_pending_promo'

const openBilling = async (page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Abrir menú de usuario' }).click()
  await page.getByRole('button', { name: 'Planes y pagos' }).click()
}

test.describe('Planes y pagos sin sesión', () => {
  test('se abre desde el menú y muestra los tres planes con sus precios', async ({ page, externalRequests, pageErrors }) => {
    await openBilling(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elegí cómo querés potenciar fastqr.')
    await expect(page.getByRole('heading', { name: 'Gratis' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'fastqr Pro' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'fastqr Premium' })).toBeVisible()
    for (const price of ['USD 3,99', 'USD 9,99', 'USD 19,99', 'USD 49,99']) {
      await expect(page.getByText(price).first()).toBeVisible()
    }

    expect(pageErrors).toEqual([])
    expect(externalRequests.filter((url) => url.includes('supabase') && !url.includes('/auth/'))).toEqual([])
  })

  test('también se abre directo desde /pagos/', async ({ page }) => {
    await page.goto('/pagos/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elegí cómo querés potenciar fastqr.')
  })

  test('comprar sin sesión pide iniciar sesión y no abre ningún pago', async ({ page, externalRequests }) => {
    await openBilling(page)
    await page.getByRole('button', { name: /6 meses/ }).first().click()

    await expect(page.getByRole('dialog')).toContainText(/Ingres|sesión|cuenta/i)
    expect(externalRequests.filter((url) => /paypal|mercadopago/.test(url))).toEqual([])
  })
})

test.describe('Código promocional sin sesión', () => {
  test('se guarda y pide iniciar sesión, sin llamar al servidor', async ({ page, externalRequests }) => {
    await openBilling(page)

    await page.locator('#promo-code-input').fill('lanzamiento50')
    await expect(page.locator('#promo-code-input')).toHaveValue('LANZAMIENTO50')
    await page.getByRole('button', { name: 'Aplicar e ingresar' }).click()

    await expect(page.getByText(/Guardamos tu código/)).toBeVisible()
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PROMO_KEY)).toBe('LANZAMIENTO50')
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(externalRequests.filter((url) => url.includes('claim-promotion'))).toEqual([])
  })

  test('un enlace con ?promo= guarda el código y muestra la invitación a ingresar', async ({ page }) => {
    await page.goto('/?promo=lanzamiento50')

    await expect(page.getByRole('button', { name: 'Iniciar sesión y activar mi beneficio' })).toBeVisible()
    expect(await page.evaluate((key) => sessionStorage.getItem(key), PROMO_KEY)).toBe('LANZAMIENTO50')
  })
})
