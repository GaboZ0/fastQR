import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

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

  it('está antes de la regla comodín que cae en index.html', () => {
    const comodin = rewrites.findIndex((r) => r.source === '/(.*)')
    expect(comodin).toBeGreaterThan(indice)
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
