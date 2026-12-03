import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../test/fakeSupabase'

let fake
vi.mock('../lib/supabase', () => ({ supabase: { from: (...args) => fake.client.from(...args) } }))
const exportAll = vi.fn()
const downloadExport = vi.fn()
vi.mock('../lib/exportAll', () => ({ MAX_EXPORT_ROWS: 2000, exportAll: (...a) => exportAll(...a), downloadExport: (...a) => downloadExport(...a) }))

const { default: HistoryPage } = await import('./HistoryPage')
const user = { id: 'u1' }

const statics = (n) => Array.from({ length: n }, (_, i) => ({ id: `h${i}`, user_id: 'u1', name: `QR ${i}`, content: `https://e.com/${i}`, qr_type: 'url', created_at: new Date(2026, 10, 1, 0, i).toISOString(), folder_id: i === 0 ? 'f1' : null }))
const seed = (n = 3) => ({
  qr_folders: [{ id: 'f1', user_id: 'u1', name: 'Local centro', created_at: '2026-11-01T00:00:00Z' }],
  qr_history: statics(n),
  dynamic_qrs: [{ id: 'd1', user_id: 'u1', slug: 'menu', title: 'Menú', click_count: 4, is_active: true, destination_url: 'https://privado.com', created_at: '2026-11-02T00:00:00Z', folder_id: null }],
  short_links: [{ id: 'l1', user_id: 'u1', slug: 'promo', title: 'Promo', click_count: 1, created_at: '2026-11-03T00:00:00Z', folder_id: null }],
})

const props = (over = {}) => ({
  language: 'es', authUser: user, clearHistory: vi.fn().mockResolvedValue(true), deleteHistoryItem: vi.fn().mockResolvedValue(true),
  filteredHistoryItems: [], historyBusy: false, historyError: '', historyFilter: 'all', historyItems: [{ id: 'x' }], historySearch: '',
  navigateToPage: vi.fn(), restoreHistoryItem: vi.fn(), setHistoryFilter: vi.fn(), setHistorySearch: vi.fn(), ...over,
})

beforeEach(() => { fake = createFakeSupabase(seed()); exportAll.mockReset(); downloadExport.mockReset() })

const ready = async (over) => {
  const p = props(over)
  render(<HistoryPage {...p} />)
  await screen.findByText('QR 2')
  return p
}

describe('HistoryPage con sesión: carpetas', () => {
  it('muestra el nombre de la carpeta en cada ítem', async () => {
    await ready()
    expect(screen.getByText('Local centro', { selector: 'span.history-folder-chip' })).toBeInTheDocument()
  })

  it('cambia entre estáticos, dinámicos y enlaces cortos', async () => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Dinámicos' }))
    expect(await screen.findByText('https://www.fastqr.com.ar/d/menu')).toBeInTheDocument()
    expect(screen.queryByText(/privado/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Enlaces cortos' }))
    expect(await screen.findByText('https://www.fastqr.com.ar/s/promo')).toBeInTheDocument()
  })

  it('filtra por carpeta y por sin carpeta', async () => {
    await ready()
    const select = screen.getByRole('combobox', { name: 'Carpeta' })
    fireEvent.change(select, { target: { value: 'f1' } })
    await waitFor(() => expect(screen.queryByText('QR 2')).toBeNull())
    expect(screen.getByText('QR 0')).toBeInTheDocument()
    fireEvent.change(select, { target: { value: '__none__' } })
    expect(await screen.findByText('QR 2')).toBeInTheDocument()
    expect(screen.queryByText('QR 0')).toBeNull()
  })

  it('crea una carpeta', async () => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Nueva carpeta/ }))
    fireEvent.change(screen.getByLabelText('Nombre de la carpeta'), { target: { value: 'Sucursal norte' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(within(screen.getByRole('combobox', { name: 'Carpeta' })).getByRole('option', { name: 'Sucursal norte' })).toBeInTheDocument())
    expect(fake.tables.qr_folders.map((f) => f.name)).toContain('Sucursal norte')
  })

  it('muestra un error claro con el nombre duplicado y con el tope de 50', async () => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Nueva carpeta/ }))
    fireEvent.change(screen.getByLabelText('Nombre de la carpeta'), { target: { value: 'local CENTRO' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tenés una carpeta con ese nombre')

    for (let i = 0; i < 49; i += 1) fake.tables.qr_folders.push({ id: `x${i}`, user_id: 'u1', name: `C${i}`, created_at: '2026-11-01T00:00:00Z' })
    fireEvent.change(screen.getByLabelText('Nombre de la carpeta'), { target: { value: 'una más' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('50 carpetas'))
  })

  it('renombra la carpeta seleccionada', async () => {
    await ready()
    fireEvent.change(screen.getByRole('combobox', { name: 'Carpeta' }), { target: { value: 'f1' } })
    fireEvent.click(await screen.findByRole('button', { name: /Renombrar/ }))
    fireEvent.change(screen.getByLabelText('Nombre de la carpeta'), { target: { value: 'Centro' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(fake.tables.qr_folders[0].name).toBe('Centro'))
  })

  it('borrar la carpeta deja los QR sin carpeta (con confirmación)', async () => {
    await ready()
    fireEvent.change(screen.getByRole('combobox', { name: 'Carpeta' }), { target: { value: 'f1' } })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(await screen.findByRole('button', { name: /Borrar carpeta/ }))
    await waitFor(() => expect(fake.tables.qr_folders).toHaveLength(0))
    expect(confirm).toHaveBeenCalled()
    expect(fake.tables.qr_history).toHaveLength(3)
    expect(fake.tables.qr_history.every((r) => !r.folder_id)).toBe(true)
    expect(await screen.findByText('QR 2')).toBeInTheDocument()
  })

  it('«Mover a…» actualiza solo folder_id', async () => {
    await ready()
    fireEvent.change(screen.getByRole('combobox', { name: /Mover a… QR 2/ }), { target: { value: 'f1' } })
    await waitFor(() => expect(fake.tables.qr_history.find((r) => r.id === 'h2').folder_id).toBe('f1'))
    const update = fake.log.filter((l) => l.op === 'update').at(-1)
    expect(Object.keys(update.payload)).toEqual(['folder_id'])
  })

  it('al mover fuera de la carpeta filtrada, el ítem sale de la vista', async () => {
    await ready()
    fireEvent.change(screen.getByRole('combobox', { name: 'Carpeta' }), { target: { value: 'f1' } })
    await waitFor(() => expect(screen.queryByText('QR 2')).toBeNull())
    fireEvent.change(screen.getByRole('combobox', { name: /Mover a… QR 0/ }), { target: { value: '' } })
    await waitFor(() => expect(screen.queryByText('QR 0')).toBeNull())
  })
})

describe('HistoryPage con sesión: paginación y acciones', () => {
  it('«Cargar más» trae la página siguiente con range', async () => {
    fake = createFakeSupabase(seed(45))
    render(<HistoryPage {...props()} />)
    await screen.findByText('QR 44')
    expect(screen.queryByText('QR 24')).toBeNull()
    expect(fake.log.find((l) => l.table === 'qr_history' && l.range)?.range).toEqual([0, 20])
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más' }))
    expect(await screen.findByText('QR 24')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más' }))
    expect(await screen.findByText('QR 0')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull())
  })

  it('recupera y elimina QR estáticos', async () => {
    const p = await ready()
    fireEvent.click(screen.getAllByRole('button', { name: /Recuperar diseño/ })[0])
    expect(p.restoreHistoryItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'h2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar QR 2' }))
    expect(p.deleteHistoryItem).toHaveBeenCalledWith('h2')
    await waitFor(() => expect(screen.queryByText('QR 2')).toBeNull())
  })

  it('si no se pudo eliminar, el QR sigue en la lista', async () => {
    const p = await ready({ deleteHistoryItem: vi.fn().mockResolvedValue(false) })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar QR 2' }))
    await waitFor(() => expect(p.deleteHistoryItem).toHaveBeenCalled())
    expect(screen.getByText('QR 2')).toBeInTheDocument()
  })

  it('muestra el error si falla la carga', async () => {
    fake = createFakeSupabase(seed(), { errors: { 'qr_history.select': { message: 'caído' } } })
    render(<HistoryPage {...props()} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('en inglés traduce las pestañas y la carpeta', async () => {
    render(<HistoryPage {...props({ language: 'en' })} />)
    await screen.findByText('QR 2')
    expect(screen.getByRole('button', { name: 'Short links' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New folder/ })).toBeInTheDocument()
  })
})

describe('HistoryPage con sesión: exportar todo', () => {
  it('exporta, descarga y avisa si se recortó', async () => {
    exportAll.mockImplementation(async ({ onProgress }) => { onProgress({ phase: 'zip', done: 1, total: 2 }); return { count: 2000, truncated: true, skipped: 3, csvBlob: new Blob(['x']), zipBlob: new Blob(['y']) } })
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Exportar todo/ }))
    await waitFor(() => expect(downloadExport).toHaveBeenCalled())
    const notes = await screen.findByText(/Listo: exportamos 2000 QR/)
    expect(notes).toHaveTextContent('2000 más recientes')
    expect(notes).toHaveTextContent('3 QR con contenido muy largo')
    expect(exportAll).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1' }))
  })

  it('sin nada para exportar no descarga', async () => {
    exportAll.mockResolvedValue({ count: 0, truncated: false, skipped: 0, csvBlob: null, zipBlob: null })
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Exportar todo/ }))
    expect(await screen.findByText('Todavía no tenés nada para exportar.')).toBeInTheDocument()
    expect(downloadExport).not.toHaveBeenCalled()
  })

  it('si falla muestra un mensaje y vuelve a habilitar el botón', async () => {
    exportAll.mockRejectedValue(new Error('x'))
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Exportar todo/ }))
    expect(await screen.findByText(/No pudimos exportar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Exportar todo/ })).toBeEnabled()
  })

  it('vaciar el historial vuelve a leer la lista', async () => {
    const p = await ready()
    const heading = within(document.querySelector('.qr-history-heading'))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fake.tables.qr_history.length = 0
    fireEvent.click(heading.getByRole('button', { name: /Vaciar historial/ }))
    await waitFor(() => expect(screen.queryByText('QR 2')).toBeNull())
    expect(p.clearHistory).toHaveBeenCalled()
  })
})
