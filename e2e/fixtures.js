import { test as base, expect } from '@playwright/test'

const isLocal = (url) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname)

/**
 * Test base de fastqr: bloquea TODO pedido que salga de localhost (Supabase, PayPal,
 * Mercado Pago, fuentes, analytics) y guarda cuáles se intentaron en `externalRequests`.
 * Así ningún E2E puede tocar datos reales ni iniciar un cobro.
 * También recopila los errores de JavaScript de la página en `pageErrors`.
 */
export const test = base.extend({
  // `auto: true`: se aplica a TODOS los tests, aunque el spec no la pida. Un spec nuevo
  // no puede llegar por olvido al Supabase, PayPal o Mercado Pago reales.
  externalRequests: [async ({ page }, provide) => {
    const attempted = []
    await page.route('**/*', (route) => {
      const url = route.request().url()
      if (isLocal(url) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      attempted.push(url)
      return route.abort()
    })
    await provide(attempted)
  }, { auto: true }],
  pageErrors: async ({ page }, provide) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await provide(errors)
  },
})

export { expect }
