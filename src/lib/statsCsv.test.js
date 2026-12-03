import { describe, it, expect } from 'vitest'
import { buildAnalyticsCsv, csvFileName } from './statsCsv'

const analytics = {
  total: 5, human: 3, bots: 2,
  daily: [{ at: '2026-12-01T00:00:00Z', human: 2, bots: 1 }],
  devices: [{ name: 'Móvil', value: 3 }],
  browsers: [{ name: 'Chrome', value: 3 }],
  systems: [{ name: 'Android', value: 3 }],
  countries: [{ name: 'AR', value: 3 }],
  referrers: [{ name: 'instagram.com', value: 1 }],
  recent: [{ at: '2026-12-01T10:00:00Z', device: 'Móvil', browser: 'Chrome', os: 'Android', country: 'AR', referrer: null, bot: false, method: 'GET' }],
}
const opts = { qrName: 'Menú', from: '2026-11-01T00:00:00Z', to: '2026-12-01T00:00:00Z' }

describe('buildAnalyticsCsv', () => {
  it('empieza con BOM UTF-8 y usa CRLF', () => {
    const csv = buildAnalyticsCsv(analytics, opts)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('\r\n')
    expect(csv.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('incluye todas las secciones en español', () => {
    const csv = buildAnalyticsCsv(analytics, opts)
    for (const t of ['Resumen', 'Visitas por día', 'Dispositivos', 'Navegadores', 'Sistemas', 'Países', 'Orígenes', 'Últimos escaneos']) {
      expect(csv).toContain(t)
    }
    expect(csv).toContain('Total,5')
    expect(csv).toContain('Personas,3')
    expect(csv).toContain('Bots,2')
    expect(csv).toContain('2026-12-01T00:00:00Z,2,1')
    expect(csv).toContain('Móvil,3')
    expect(csv).toContain('2026-12-01T10:00:00Z,Móvil,Chrome,Android,AR,,No,GET')
  })

  it('usa encabezados en inglés y por hora si el rango es corto', () => {
    const csv = buildAnalyticsCsv(analytics, { ...opts, language: 'en', from: '2026-11-30T00:00:00Z' })
    expect(csv).toContain('Summary')
    expect(csv).toContain('Last scans')
    expect(csv).toContain('Visits per hour')
  })

  it('escapa comillas, comas y saltos de línea', () => {
    const csv = buildAnalyticsCsv({ ...analytics, devices: [{ name: 'a "b", c\nd', value: 1 }] }, opts)
    expect(csv).toContain('"a ""b"", c\nd",1')
  })

  it('neutraliza inyección de fórmulas en texto', () => {
    const refs = ['=HYPERLINK("x")', '+1', '-2', '@x', '\tx', '\rx'].map((name) => ({ name, value: 1 }))
    const csv = buildAnalyticsCsv({ ...analytics, referrers: refs }, { ...opts, qrName: '=cmd' })
    expect(csv).toContain('"\'=HYPERLINK(""x"")",1')
    expect(csv).toContain("'+1,1")
    expect(csv).toContain("'-2,1")
    expect(csv).toContain("'@x,1")
    expect(csv).toContain("'\tx,1")
    expect(csv).toContain('"\'\rx",1')
    expect(csv).toContain("'=cmd")
    expect(csv).not.toMatch(/(^|,)=cmd/m)
  })

  it('tolera valores nulos y listas ausentes', () => {
    const csv = buildAnalyticsCsv({ total: 0, human: 0, bots: 0 }, opts)
    expect(csv).toContain('Total,0')
    expect(() => buildAnalyticsCsv(null, opts)).not.toThrow()
  })
})

describe('csvFileName', () => {
  it('arma el nombre con slug y fechas', () => {
    expect(csvFileName('Menú del Día!', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z')).toBe('fastqr-estadisticas-menu-del-dia-2026-11-01_2026-12-01.csv')
  })
  it('sin nombre usa qr', () => {
    expect(csvFileName('', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z')).toBe('fastqr-estadisticas-qr-2026-11-01_2026-12-01.csv')
  })
})
