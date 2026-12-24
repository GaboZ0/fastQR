import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGINAS } from './seo/paginas.mjs'
import { renderPagina } from './seo/plantilla.mjs'

const leer = (ruta) => readFileSync(join(process.cwd(), ruta), 'utf8')

describe('vercel.json: reescritura de la API', () => {
  const { rewrites } = JSON.parse(leer('vercel.json'))
  const indice = rewrites.findIndex((r) => r.source === '/api/v1/:path*')

  it('/api/v1/:path* va a la Edge Function api-v1', () => {
    expect(indice).toBeGreaterThanOrEqual(0)
    expect(rewrites[indice].destination).toBe(
      'https://iilapyilhqqlckwswrii.supabase.co/functions/v1/api-v1/:path*',
    )
  })

  it('no hay regla comodín: una dirección inexistente responde 404', () => {
    expect(rewrites.map((r) => r.source)).toEqual(['/s/:slug', '/d/:slug', '/api/v1/:path*', '/pagos/:path*'])
  })
})

describe('vercel.json: encabezados', () => {
  const { headers } = JSON.parse(leer('vercel.json'))
  const csp = headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value

  it('la política permite cada script en línea que publicamos (si cambia, actualizá el hash)', () => {
    const html = [leer('index.html'), leer('public/404.html'), ...PAGINAS.map((p) => renderPagina(p, 'es'))].join('\n')
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const codigo of new Set(scripts)) {
      expect(csp).toContain(`'sha256-${createHash('sha256').update(codigo).digest('base64')}'`)
    }
  })

  it('no toca las redirecciones de los QR ni la API', () => {
    const patron = new RegExp(`^${headers[0].source}$`)
    for (const ruta of ['/s/abc', '/d/abc', '/api/v1/qr']) expect(patron.test(ruta)).toBe(false)
    for (const ruta of ['/', '/en/', '/precios', '/donaciones', '/crear-qr-sms/']) expect(patron.test(ruta)).toBe(true)
  })
})

describe('config.toml y deno.json de api-v1', () => {
  it('registra la función sin verify_jwt (autenticación propia)', () => {
    const toml = leer('supabase/config.toml')
    const bloque = toml.split(/\n(?=\[)/).find((b) => b.startsWith('[functions.api-v1]'))
    expect(bloque).toBeDefined()
    expect(bloque).toMatch(/enabled = true/)
    expect(bloque).toMatch(/verify_jwt = false/)
    expect(bloque).toMatch(/entrypoint = "\.\/functions\/api-v1\/index\.ts"/)
  })

  it('fija qrcode y fflate a las versiones del package-lock', () => {
    const { imports } = JSON.parse(leer('supabase/functions/api-v1/deno.json'))
    const lock = JSON.parse(leer('package-lock.json')).packages
    expect(imports.qrcode).toBe(`npm:qrcode@${lock['node_modules/qrcode'].version}`)
    expect(imports.fflate).toBe(`npm:fflate@${lock['node_modules/fflate'].version}`)
  })
})
