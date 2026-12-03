import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
const qrRow = { id: 'qr1', slug: 'abc', destination_url: 'https://example.com', title: 'Menú del local', click_count: 4, is_active: true, created_at: '2026-11-01T10:00:00Z' }
vi.mock('../lib/supabase', () => ({
  supabase: {
    functions: { invoke: (...args) => invoke(...args) },
    rpc: vi.fn().mockResolvedValue({ data: { dynamicUsed: 1, dynamicLimit: 5 }, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [qrRow], error: null }) }) }) }),
  },
}))
vi.mock('qr-code-styling', () => ({ default: class { append() {} } }))

const { default: DynamicQrPage } = await import('./DynamicQrPage')

const analytics = { total: 2, human: 1, bots: 1, daily: [{ at: '2026-12-01T00:00:00Z', human: 1, bots: 1 }], devices: [{ name: 'Móvil', value: 1 }], browsers: [], systems: [], countries: [], referrers: [], recent: [] }
let createUrl, revokeUrl, clicked

beforeEach(() => {
  invoke.mockReset()
  invoke.mockResolvedValue({ data: { success: true, analytics }, error: null })
  createUrl = vi.fn(() => 'blob:fake')
  revokeUrl = vi.fn()
  URL.createObjectURL = createUrl
  URL.revokeObjectURL = revokeUrl
  clicked = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { clicked.push(this.download) })
})
afterEach(() => vi.restoreAllMocks())

describe('DynamicQrPage — exportar estadísticas', () => {
  it('descarga un CSV con nombre armado y libera el object URL', async () => {
    render(<DynamicQrPage language="es" user={{ id: 'u1' }} />)
    fireEvent.click(await screen.findByRole('button', { name: /^Estadísticas$/ }))
    const button = await screen.findByRole('button', { name: /Exportar CSV/ })
    await waitFor(() => expect(button).toBeEnabled())

    fireEvent.click(button)

    expect(createUrl).toHaveBeenCalledTimes(1)
    const blob = createUrl.mock.calls[0][0]
    expect(blob.type).toContain('text/csv')
    expect(clicked[0]).toMatch(/^fastqr-estadisticas-menu-del-local-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/)
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:fake'))
  })

  it('está deshabilitado mientras carga las estadísticas', async () => {
    invoke.mockReturnValue(new Promise(() => {}))
    render(<DynamicQrPage language="es" user={{ id: 'u1' }} />)
    fireEvent.click(await screen.findByRole('button', { name: /^Estadísticas$/ }))
    expect(await screen.findByRole('button', { name: /Exportar CSV/ })).toBeDisabled()
  })
})
