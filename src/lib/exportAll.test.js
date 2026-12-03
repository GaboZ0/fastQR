import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../test/fakeSupabase'

let fake
vi.mock('./supabase', () => ({ supabase: { from: (...args) => fake.client.from(...args) } }))
const generateBulkZip = vi.fn(async (rows, { onProgress } = {}) => { onProgress?.(rows.length, rows.length); return new Blob(['zip']) })
vi.mock('./bulkQr', () => ({ generateBulkZip: (...args) => generateBulkZip(...args) }))

const exp = await import('./exportAll')
const U = 'u1'
const SECRET = 'https://secreto.example.com/destino-privado'

const staticRows = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, user_id: U, name: `Estático ${i}`, content: `https://e.com/${i}`, qr_type: 'url', created_at: new Date(2026, 10, 1, 0, i).toISOString(), folder_id: null, ...extra }))
const seed = (over = {}) => ({
  qr_folders: [{ id: 'f1', user_id: U, name: 'Local', created_at: '2026-11-01T00:00:00Z' }],
  qr_history: staticRows(3),
  dynamic_qrs: [{ id: 'd1', user_id: U, slug: 'menu', title: 'Menú', click_count: 7, is_active: true, destination_url: SECRET, created_at: '2026-11-02T00:00:00Z', folder_id: 'f1' }],
  short_links: [{ id: 'l1', user_id: U, slug: 'promo', title: 'Promo', click_count: 2, destination_url: SECRET, created_at: '2026-11-03T00:00:00Z', folder_id: null }],
  ...over,
})
const text = (blob) => blob.text()

beforeEach(() => { fake = createFakeSupabase(seed()); generateBulkZip.mockClear() })

describe('collectRows', () => {
  it('junta estáticos, dinámicos y enlaces con su carpeta', async () => {
    const { rows, truncated } = await exp.collectRows({ userId: U })
    expect(truncated).toBe(false)
    expect(rows.map((r) => r.kind)).toEqual(['static', 'static', 'static', 'dynamic', 'link'])
    expect(rows.find((r) => r.kind === 'dynamic').folder).toBe('Local')
  })

  it('pagina de a 500 filas por tabla', async () => {
    fake = createFakeSupabase(seed({ qr_history: staticRows(1100) }))
    const { rows } = await exp.collectRows({ userId: U })
    expect(rows.filter((r) => r.kind === 'static')).toHaveLength(1100)
    const ranges = fake.log.filter((l) => l.table === 'qr_history').map((l) => l.range)
    expect(ranges).toEqual([[0, 499], [500, 999], [1000, 1499]])
  })

  it('corta en el tope de filas y avisa', async () => {
    fake = createFakeSupabase(seed({ qr_history: staticRows(30) }))
    const { rows, truncated } = await exp.collectRows({ userId: U, maxRows: 10 })
    expect(rows).toHaveLength(10)
    expect(truncated).toBe(true)
    expect(fake.log.some((l) => l.table === 'short_links')).toBe(false)
  })

  it('justo en el tope no avisa de recorte', async () => {
    const { rows, truncated } = await exp.collectRows({ userId: U, maxRows: 5 })
    expect(rows).toHaveLength(5)
    expect(truncated).toBe(false)
  })

  it('el tope por defecto es de 2000 filas', () => {
    expect(exp.MAX_EXPORT_ROWS).toBe(2000)
    expect(exp.EXPORT_PAGE_SIZE).toBe(500)
  })

  it('informa el progreso', async () => {
    const onProgress = vi.fn()
    await exp.collectRows({ userId: U, onProgress })
    expect(onProgress).toHaveBeenLastCalledWith({ phase: 'fetch', done: 5 })
  })

  it('se cancela con la señal', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(exp.collectRows({ userId: U, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('nunca pide ni devuelve el destino', async () => {
    const { rows } = await exp.collectRows({ userId: U })
    expect(fake.log.every((l) => !/destination/.test(l.cols || ''))).toBe(true)
    expect(JSON.stringify(rows)).not.toContain('secreto')
  })

  it('lanza si falla una consulta', async () => {
    fake = createFakeSupabase(seed(), { errors: { 'dynamic_qrs.select': { message: 'caído' } } })
    await expect(exp.collectRows({ userId: U })).rejects.toMatchObject({ message: 'caído' })
  })
})

describe('buildExportCsv', () => {
  const base = { kind: 'static', name: 'A', value: 'x', folder: '', createdAt: '2026-11-01T00:00:00Z', clicks: null, active: null }

  it('empieza con BOM, usa CRLF y trae los encabezados', () => {
    const csv = exp.buildExportCsv([base])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.split('\r\n')[0]).toContain('Tipo,Nombre')
  })

  it('neutraliza fórmulas en nombre y contenido', () => {
    const csv = exp.buildExportCsv([{ ...base, name: '=HYPERLINK("http://mal")', value: '+54911' }])
    expect(csv).toContain(`'=HYPERLINK`)
    expect(csv).toContain(`'+54911`)
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m)
  })

  it('dinámicos y enlaces llevan la URL pública, no el destino', async () => {
    const { rows } = await exp.collectRows({ userId: U })
    const csv = exp.buildExportCsv(rows)
    expect(csv).toContain('https://www.fastqr.com.ar/d/menu')
    expect(csv).toContain('https://www.fastqr.com.ar/s/promo')
    expect(csv).not.toContain('secreto')
  })

  it('traduce los encabezados al inglés', () => {
    expect(exp.buildExportCsv([base], { language: 'en' })).toContain('Type,Name')
  })
})

describe('buildExportZip', () => {
  it('arma un QR por fila con nombres únicos y sin destino', async () => {
    const { rows } = await exp.collectRows({ userId: U })
    const { skipped } = await exp.buildExportZip(rows)
    expect(skipped).toBe(0)
    const sent = generateBulkZip.mock.calls[0][0]
    expect(sent).toHaveLength(5)
    expect(new Set(sent.map((r) => r.name)).size).toBe(5)
    expect(sent.find((r) => r.name.startsWith('dinamico')).url).toBe('https://www.fastqr.com.ar/d/menu')
    expect(JSON.stringify(sent)).not.toContain('secreto')
  })

  it('omite del ZIP los contenidos demasiado largos para un QR', async () => {
    const rows = [{ kind: 'static', name: 'largo', value: 'a'.repeat(5000) }, { kind: 'static', name: 'ok', value: 'hola' }]
    const { skipped } = await exp.buildExportZip(rows)
    expect(skipped).toBe(1)
    expect(generateBulkZip.mock.calls[0][0]).toHaveLength(1)
  })
})

describe('exportAll', () => {
  it('devuelve CSV y ZIP, con progreso', async () => {
    const onProgress = vi.fn()
    const result = await exp.exportAll({ userId: U, onProgress })
    expect(result.count).toBe(5)
    expect(await text(result.csvBlob)).toContain('Estático 0')
    expect(result.zipBlob).toBeInstanceOf(Blob)
    expect(onProgress.mock.calls.some(([p]) => p.phase === 'zip')).toBe(true)
  })

  it('sin filas no genera archivos', async () => {
    fake = createFakeSupabase({ qr_history: [], dynamic_qrs: [], short_links: [], qr_folders: [] })
    const result = await exp.exportAll({ userId: U })
    expect(result.count).toBe(0)
    expect(result.csvBlob).toBeNull()
    expect(generateBulkZip).not.toHaveBeenCalled()
  })
})
