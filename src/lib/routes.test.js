import { describe, expect, it } from 'vitest'
import { isPaymentReturn, pageFromPath, pathForPage, ROUTES } from './routes'

describe('routes', () => {
  it('cada página tiene una dirección única que vuelve a la misma página', () => {
    const paths = Object.values(ROUTES).map((route) => route.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const page of Object.keys(ROUTES)) {
      expect(pageFromPath(pathForPage(page, 'es'))).toBe(page)
      expect(pageFromPath(`${pathForPage(page, 'en')}/`.replace('//', '/'))).toBe(page)
    }
  })

  it('las páginas públicas tienen título y descripción propios en ambos idiomas', () => {
    const textos = Object.values(ROUTES).filter((route) => !route.private).flatMap((route) => [route.es, route.en])
    expect(new Set(textos.map((t) => t.title)).size).toBe(textos.length)
    for (const t of textos) {
      expect(t.title.length).toBeLessThanOrEqual(70)
      expect(t.description.length).toBeLessThanOrEqual(165)
    }
  })

  it('reconoce la portada en inglés y los regresos de pago', () => {
    expect(pathForPage('home', 'en')).toBe('/en/')
    expect(pageFromPath('/en/')).toBe('home')
    expect(pageFromPath('/pagos/resultado')).toBe('billing')
    expect(pageFromPath('/donaciones/')).toBe('donate')
    for (const p of ['/pagos/cancelado', '/pagos/resultado', '/pagos/suscripcion/cancelada', '/pagos/mercadopago/exitoso']) expect(isPaymentReturn(p)).toBe(true)
    expect(isPaymentReturn('/pagos/')).toBe(false)
  })
})
