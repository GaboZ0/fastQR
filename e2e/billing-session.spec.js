import { Buffer } from 'node:buffer'
import { expect, test } from './fixtures.js'

/**
 * Flujo de pago CON sesión iniciada, de punta a punta y 100 % simulado:
 *  - La sesión se siembra en localStorage con la clave que usa supabase-js (`sb-<host>-auth-token`).
 *  - Todo lo que va a https://e2e.supabase.invalid se responde acá (auth, perfil, Edge Functions).
 *  - Mercado Pago y PayPal se atienden con una página vacía local: el navegador "llega" al checkout
 *    del proveedor, pero ningún pedido sale de la máquina.
 * Estas rutas se registran después de las de `fixtures.js`, por eso tienen prioridad sobre ellas.
 */

const SUPABASE = 'https://e2e.supabase.invalid'
const STORAGE_KEY = 'sb-e2e-auth-token'
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'qa@fastqr.test' }
const DAY = 24 * 60 * 60 * 1000
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
}

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString()

const buildSession = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const accessToken = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: USER.id, email: USER.email, role: 'authenticated', aud: 'authenticated', exp })}.firma-de-prueba`
  return {
    access_token: accessToken,
    refresh_token: 'refresh-de-prueba',
    expires_at: exp,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: USER.id, aud: 'authenticated', role: 'authenticated', email: USER.email, app_metadata: {}, user_metadata: { full_name: 'QA Tester' }, created_at: iso(-90) },
  }
}

const profile = (overrides = {}) => ({
  id: USER.id, email: USER.email, full_name: 'QA Tester', plan: 'premium', role: 'user',
  premium_until: iso(30), pro_until: null, is_suspended: false, ...overrides,
})

const subscription = (overrides = {}) => ({
  provider_subscription_id: 'sub_e2e_1', status: 'authorized', cancel_at_period_end: false,
  created_at: iso(-10), current_period_end: iso(20), next_payment_date: iso(20), ...overrides,
})

/**
 * Simula Supabase y los proveedores de pago.
 * `functions` mapea el nombre de la Edge Function a `(body) => ({ status?, json })` o a un objeto fijo.
 * Devuelve las llamadas registradas por función y las navegaciones a proveedores.
 */
const mockBackend = async (page, { userProfile = profile(), functions = {} } = {}) => {
  const session = buildSession()
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify(session)])

  const calls = {}
  const providerVisits = []

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const reply = (json, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(json) })

    if (pathname === '/auth/v1/user') return reply(session.user)
    if (pathname === '/rest/v1/profiles') return reply(userProfile)
    if (pathname === '/rest/v1/rpc/get_my_plan_usage') return reply({ tier: 'premium' })
    if (pathname.startsWith('/functions/v1/')) {
      const name = pathname.slice('/functions/v1/'.length)
      let body = null
      try { body = request.postDataJSON() } catch { /* sin cuerpo */ }
      ;(calls[name] ||= []).push(body)
      const handler = functions[name]
      if (!handler) return reply({ success: false, error: `Función sin simular: ${name}` }, 500)
      const result = typeof handler === 'function' ? handler(body, calls[name].length) : handler
      return reply(result.json ?? result, result.status ?? 200)
    }
    return reply([])
  })

  // Páginas de los proveedores: se "visitan" pero se sirven localmente, sin salir a la red.
  await page.route(/^https:\/\/([\w-]+\.)*(mercadopago\.com(\.ar)?|paypal\.com)\//, (route) => {
    providerVisits.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Checkout simulado</title><h1>Checkout simulado</h1>' })
  })

  return { calls, providerVisits }
}

const openProfile = async (page) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Abrir menú de usuario/ }).click()
  await page.locator('#navigation-panel').getByRole('button', { name: 'Mi cuenta', exact: true }).click()
}

const openBilling = async (page) => {
  await page.goto('/pagos/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elegí cómo querés potenciar fastqr.')
}

const MP_URL = 'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=e2e'
const PAYPAL_URL = 'https://www.paypal.com/webapps/billing/subscriptions?ba_token=e2e'

// Lo que llegó hasta fixtures.js (y se abortó) no debería incluir Supabase ni proveedores: lo atendió el spec.
const noRealRequests = (externalRequests) => {
  expect(externalRequests.filter((url) => /supabase|mercadopago|paypal/.test(url))).toEqual([])
}

test.describe('Cupón y suscripción con sesión', () => {
  test('reclama el cupón y se suscribe por Mercado Pago', async ({ page, externalRequests, pageErrors }) => {
    let claimed = false
    const { calls, providerVisits } = await mockBackend(page, {
      userProfile: profile({ plan: 'free', premium_until: null }),
      functions: {
        'get-active-promotion': () => claimed
          ? { success: true, active: true, code: 'LANZAMIENTO50', discountPercent: 50, expiresAt: iso(7) }
          : { success: true, active: false },
        'claim-promotion': () => { claimed = true; return { success: true, discountPercent: 50, expiresAt: iso(7) } },
        'mp-create-subscription': { success: true, initPoint: MP_URL },
      },
    })
    await openBilling(page)

    await page.locator('#promo-code-input').fill('lanzamiento50')
    await page.getByRole('button', { name: 'Aplicar código' }).click()

    await expect(page.getByText('LANZAMIENTO50 activo')).toBeVisible()
    await expect(page.getByText('50% OFF')).toBeVisible()
    expect(calls['claim-promotion']).toEqual([{ code: 'LANZAMIENTO50' }])
    // El descuento se refleja en el precio del plan mensual (3,99 -> 2,00).
    await expect(page.getByRole('button', { name: /Mensual/ })).toContainText('USD 2,00')

    await page.getByRole('button', { name: /Mensual/ }).click()
    await page.getByRole('button', { name: /Mercado Pago/ }).click()

    await page.waitForURL(MP_URL)
    expect(calls['mp-create-subscription']).toEqual([{}])
    expect(calls['paypal-create-subscription']).toBeUndefined()
    expect(providerVisits).toEqual([MP_URL])
    expect(pageErrors).toEqual([])
    noRealRequests(externalRequests)
  })

  test('se suscribe por PayPal', async ({ page, externalRequests }) => {
    const { calls, providerVisits } = await mockBackend(page, {
      userProfile: profile({ plan: 'free', premium_until: null }),
      functions: {
        'get-active-promotion': { success: true, active: false },
        'paypal-create-subscription': { success: true, approvalUrl: PAYPAL_URL, subscriptionId: 'I-E2E' },
      },
    })
    await openBilling(page)

    await page.getByRole('button', { name: /Mensual/ }).click()
    await page.getByRole('button', { name: /PayPal/ }).click()

    await page.waitForURL(PAYPAL_URL)
    expect(calls['paypal-create-subscription']).toEqual([{}])
    expect(calls['mp-create-subscription']).toBeUndefined()
    expect(providerVisits).toEqual([PAYPAL_URL])
    noRealRequests(externalRequests)
  })

  test('un enlace de pago de un host que no es del proveedor no navega', async ({ page, externalRequests }) => {
    const { providerVisits } = await mockBackend(page, {
      userProfile: profile({ plan: 'free', premium_until: null }),
      functions: {
        'get-active-promotion': { success: true, active: false },
        'mp-create-subscription': { success: true, initPoint: 'https://pagos-falsos.example.com/checkout' },
      },
    })
    await openBilling(page)
    await page.getByRole('button', { name: /Mensual/ }).click()
    await page.getByRole('button', { name: /Mercado Pago/ }).click()

    await expect(page.getByRole('alert')).toContainText('Mercado Pago no devolvió un enlace de pago válido.')
    expect(new URL(page.url()).pathname).toBe('/pagos/')
    expect(providerVisits).toEqual([])
    expect(externalRequests.filter((url) => url.includes('pagos-falsos'))).toEqual([])
  })
})

test.describe('Cancelar y reactivar la renovación', () => {
  test('cancelar la renovación automática la deja como «Renovación cancelada» con la fecha de acceso', async ({ page, externalRequests }) => {
    const periodEnd = iso(20)
    const { calls } = await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': (body) => body.action === 'status'
          ? { success: true, subscription: subscription({ current_period_end: periodEnd, next_payment_date: periodEnd }) }
          : { success: true },
        'paypal-cancel-subscription': { success: true, subscription: null },
      },
    })
    page.on('dialog', (dialog) => dialog.accept())
    await openProfile(page)

    await expect(page.getByText('Próxima renovación:')).toBeVisible()
    await page.getByRole('button', { name: 'Cancelar renovación automática' }).click()

    await expect(page.getByText('La renovación automática está cancelada.')).toBeVisible()
    await expect(page.getByText('Renovación cancelada', { exact: true })).toBeVisible()
    const accessUntil = new Date(periodEnd).toLocaleDateString('es-AR')
    await expect(page.getByText(`Tu acceso sigue hasta el ${accessUntil}.`)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reactivar renovación' })).toBeVisible()
    expect(calls['mp-cancel-subscription']).toEqual([{ action: 'status' }, { action: 'cancel' }])
    noRealRequests(externalRequests)
  })

  test('cancelar una suscripción de PayPal envía su id', async ({ page }) => {
    const { calls } = await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': { success: true, subscription: null },
        'paypal-cancel-subscription': (body) => body.action === 'status'
          ? { success: true, subscription: subscription({ provider_subscription_id: 'I-E2E' }) }
          : { success: true },
      },
    })
    page.on('dialog', (dialog) => dialog.accept())
    await openProfile(page)
    await page.getByRole('button', { name: 'Cancelar renovación automática' }).click()

    await expect(page.getByText('La renovación automática está cancelada.')).toBeVisible()
    expect(calls['paypal-cancel-subscription']).toEqual([{ action: 'status' }, { action: 'cancel', subscriptionId: 'I-E2E' }])
  })

  test('reactivar con Mercado Pago pide {reactivate:true} y va al checkout de Mercado Pago', async ({ page, externalRequests }) => {
    const { calls, providerVisits } = await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': { success: true, subscription: subscription({ status: 'cancelled', cancel_at_period_end: true }) },
        'paypal-cancel-subscription': { success: true, subscription: null },
        'mp-create-subscription': { success: true, initPoint: MP_URL },
      },
    })
    await openProfile(page)
    await page.getByRole('button', { name: 'Reactivar renovación' }).click()

    await page.waitForURL(MP_URL)
    expect(calls['mp-create-subscription']).toEqual([{ reactivate: true }])
    expect(calls['paypal-create-subscription']).toBeUndefined()
    expect(providerVisits).toEqual([MP_URL])
    noRealRequests(externalRequests)
  })

  test('reactivar con PayPal pide {reactivate:true} y va al checkout de PayPal', async ({ page, externalRequests }) => {
    const { calls, providerVisits } = await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': { success: true, subscription: null },
        'paypal-cancel-subscription': { success: true, subscription: subscription({ status: 'cancelled', cancel_at_period_end: true, provider_subscription_id: 'I-E2E' }) },
        'paypal-create-subscription': { success: true, approvalUrl: PAYPAL_URL },
      },
    })
    await openProfile(page)
    await page.getByRole('button', { name: 'Reactivar renovación' }).click()

    await page.waitForURL(PAYPAL_URL)
    expect(calls['paypal-create-subscription']).toEqual([{ reactivate: true }])
    expect(calls['mp-create-subscription']).toBeUndefined()
    expect(providerVisits).toEqual([PAYPAL_URL])
    noRealRequests(externalRequests)
  })
})

test.describe('Suscripción ya activa (409)', () => {
  const conflict = { status: 409, json: { success: false, code: 'SUBSCRIPTION_ALREADY_ACTIVE', error: 'Ya tenés una suscripción activa.' } }

  test('al suscribirse desde Planes y pagos no navega y muestra un aviso', async ({ page }) => {
    const { calls, providerVisits } = await mockBackend(page, {
      functions: {
        'get-active-promotion': { success: true, active: false },
        'mp-create-subscription': conflict,
      },
    })
    await openBilling(page)
    await page.getByRole('button', { name: /Mensual/ }).click()
    await page.getByRole('button', { name: /Mercado Pago/ }).click()

    await expect(page.getByRole('alert')).toBeVisible()
    expect(calls['mp-create-subscription']).toEqual([{}])
    expect(new URL(page.url()).pathname).toBe('/pagos/')
    expect(providerVisits).toEqual([])
  })

  test('al reactivar desde el perfil no navega y el botón vuelve a estar disponible', async ({ page }) => {
    const { calls, providerVisits } = await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': { success: true, subscription: subscription({ status: 'cancelled', cancel_at_period_end: true }) },
        'paypal-cancel-subscription': { success: true, subscription: null },
        'mp-create-subscription': conflict,
      },
    })
    await openProfile(page)
    await page.getByRole('button', { name: 'Reactivar renovación' }).click()

    await expect(page.getByRole('button', { name: 'Reactivar renovación' })).toBeEnabled()
    expect(calls['mp-create-subscription']).toEqual([{ reactivate: true }])
    expect(providerVisits).toEqual([])
    expect(new URL(page.url()).pathname).toBe('/')
  })

  // El mensaje del servidor llega en el cuerpo del 409, pero hoy la interfaz no lo muestra:
  // Planes y pagos lo reemplaza por «No pudimos iniciar el pago.» (friendlyError) y el perfil por el
  // texto genérico de supabase-js. Quitar `fail` cuando la interfaz muestre el motivo real.
  test.fail('el mensaje claro del 409 llega a la persona (Planes y pagos)', async ({ page }) => {
    await mockBackend(page, {
      functions: { 'get-active-promotion': { success: true, active: false }, 'mp-create-subscription': conflict },
    })
    await openBilling(page)
    await page.getByRole('button', { name: /Mensual/ }).click()
    await page.getByRole('button', { name: /Mercado Pago/ }).click()
    await expect(page.getByRole('alert')).toContainText('Ya tenés una suscripción activa.', { timeout: 3000 })
  })

  test.fail('el mensaje claro del 409 llega a la persona (reactivar en el perfil)', async ({ page }) => {
    await mockBackend(page, {
      functions: {
        'mp-cancel-subscription': { success: true, subscription: subscription({ status: 'cancelled', cancel_at_period_end: true }) },
        'paypal-cancel-subscription': { success: true, subscription: null },
        'mp-create-subscription': conflict,
      },
    })
    await openProfile(page)
    await page.getByRole('button', { name: 'Reactivar renovación' }).click()
    await expect(page.getByText('Ya tenés una suscripción activa.')).toBeVisible({ timeout: 3000 })
  })
})
