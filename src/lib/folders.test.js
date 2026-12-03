import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../test/fakeSupabase'

let fake
vi.mock('./supabase', () => ({ supabase: { from: (...args) => fake.client.from(...args) } }))

const folders = await import('./folders')
const U = 'user-1'

const seed = () => ({
  qr_folders: [{ id: 'f1', user_id: U, name: 'Local centro', color: null, created_at: '2026-11-01T00:00:00Z' }],
  qr_history: Array.from({ length: 25 }, (_, i) => ({ id: `h${i}`, user_id: U, name: `QR ${i}`, content: `https://x.com/${i}`, qr_type: 'url', created_at: new Date(2026, 10, 1, 0, i).toISOString(), folder_id: i < 5 ? 'f1' : null })),
  dynamic_qrs: [{ id: 'd1', user_id: U, slug: 'abc', title: 'Menú', click_count: 3, created_at: '2026-11-02T00:00:00Z', folder_id: null }],
  short_links: [],
})

beforeEach(() => { fake = createFakeSupabase(seed()) })

describe('folderErrorMessage', () => {
  it('explica el tope de 50 carpetas', () => {
    expect(folders.folderErrorMessage({ message: 'FOLDER_LIMIT_REACHED' }, 'es')).toMatch(/50 carpetas/)
    expect(folders.folderErrorMessage({ message: 'FOLDER_LIMIT_REACHED' }, 'en')).toMatch(/50 folders/)
  })
  it('explica el nombre duplicado', () => {
    expect(folders.folderErrorMessage({ code: '23505', message: 'x' }, 'es')).toMatch(/Ya tenés una carpeta con ese nombre/)
    expect(folders.folderErrorMessage({ code: '23505', message: 'x' }, 'en')).toMatch(/already have a folder/)
  })
  it('valida el nombre en el cliente', () => {
    expect(folders.folderErrorMessage(new folders.FolderError('EMPTY_NAME'), 'es')).toMatch(/nombre/)
    expect(folders.folderErrorMessage(new folders.FolderError('NAME_TOO_LONG'), 'es')).toMatch(/60/)
  })
  it('cae a un mensaje genérico', () => {
    expect(folders.folderErrorMessage({ message: 'boom' }, 'es')).toMatch(/No pudimos/)
  })
})

describe('carpetas', () => {
  it('lista las carpetas del usuario', async () => {
    expect((await folders.listFolders(U)).map((f) => f.name)).toEqual(['Local centro'])
  })

  it('crea una carpeta con el nombre recortado', async () => {
    const created = await folders.createFolder(U, '  Sucursal norte ')
    expect(created.name).toBe('Sucursal norte')
    expect(fake.tables.qr_folders).toHaveLength(2)
  })

  it('rechaza nombres vacíos o largos sin consultar la base', async () => {
    await expect(folders.createFolder(U, '   ')).rejects.toMatchObject({ code: 'EMPTY_NAME' })
    await expect(folders.createFolder(U, 'x'.repeat(61))).rejects.toMatchObject({ code: 'NAME_TOO_LONG' })
    expect(fake.log).toHaveLength(0)
  })

  it('propaga el nombre duplicado y el tope de 50', async () => {
    await expect(folders.createFolder(U, 'local CENTRO')).rejects.toMatchObject({ code: '23505' })
    for (let i = 0; i < 49; i += 1) await folders.createFolder(U, `Carpeta ${i}`)
    await expect(folders.createFolder(U, 'una más')).rejects.toMatchObject({ message: 'FOLDER_LIMIT_REACHED' })
  })

  it('renombra solo la carpeta propia', async () => {
    const renamed = await folders.renameFolder(U, 'f1', 'Centro')
    expect(renamed.name).toBe('Centro')
    expect(fake.log.at(-1).filters).toEqual(['eq:id=f1', 'eq:user_id=user-1'])
  })

  it('borrar una carpeta deja los QR sin carpeta', async () => {
    await folders.deleteFolder(U, 'f1')
    expect(fake.tables.qr_folders).toHaveLength(0)
    expect(fake.tables.qr_history.filter((r) => r.folder_id)).toHaveLength(0)
    expect(fake.tables.qr_history).toHaveLength(25)
  })
})

describe('moveItem', () => {
  it('actualiza únicamente folder_id', async () => {
    await folders.moveItem('dynamic', U, 'd1', 'f1')
    const op = fake.log.at(-1)
    expect(op).toMatchObject({ table: 'dynamic_qrs', op: 'update', payload: { folder_id: 'f1' } })
    expect(Object.keys(op.payload)).toEqual(['folder_id'])
    expect(fake.tables.dynamic_qrs[0].folder_id).toBe('f1')
  })

  it('sacar de la carpeta guarda null', async () => {
    await folders.moveItem('static', U, 'h0', null)
    expect(fake.tables.qr_history.find((r) => r.id === 'h0').folder_id).toBeNull()
  })

  it('lanza el error de la base', async () => {
    fake = createFakeSupabase(seed(), { errors: { 'short_links.update': { message: 'nope' } } })
    await expect(folders.moveItem('link', U, 's1', 'f1')).rejects.toMatchObject({ message: 'nope' })
  })
})

describe('fetchItemsPage', () => {
  it('pagina con range y avisa si hay más', async () => {
    const first = await folders.fetchItemsPage({ kind: 'static', userId: U, page: 0, pageSize: 10 })
    expect(first.items).toHaveLength(10)
    expect(first.hasMore).toBe(true)
    expect(fake.log.at(-1).range).toEqual([0, 10])
    const last = await folders.fetchItemsPage({ kind: 'static', userId: U, page: 2, pageSize: 10 })
    expect(last.items).toHaveLength(5)
    expect(last.hasMore).toBe(false)
  })

  it('ordena del más nuevo al más viejo', async () => {
    const { items } = await folders.fetchItemsPage({ kind: 'static', userId: U, page: 0, pageSize: 3 })
    expect(items.map((i) => i.id)).toEqual(['h24', 'h23', 'h22'])
  })

  it('filtra por carpeta y por "sin carpeta"', async () => {
    const inFolder = await folders.fetchItemsPage({ kind: 'static', userId: U, folderId: 'f1', page: 0 })
    expect(inFolder.items).toHaveLength(5)
    const none = await folders.fetchItemsPage({ kind: 'static', userId: U, folderId: folders.NO_FOLDER, page: 0, pageSize: 50 })
    expect(none.items).toHaveLength(20)
  })

  it('los dinámicos y enlaces nunca piden el destino', async () => {
    await folders.fetchItemsPage({ kind: 'dynamic', userId: U, page: 0 })
    expect(fake.log.at(-1).cols).not.toMatch(/destination/)
    await folders.fetchItemsPage({ kind: 'link', userId: U, page: 0 })
    expect(fake.log.at(-1).cols).not.toMatch(/destination/)
  })

  it('lanza si falla la consulta', async () => {
    fake = createFakeSupabase(seed(), { errors: { 'qr_history.select': { message: 'caído' } } })
    await expect(folders.fetchItemsPage({ kind: 'static', userId: U, page: 0 })).rejects.toMatchObject({ message: 'caído' })
  })
})

describe('publicUrl', () => {
  it('arma la URL pública sin exponer el destino', () => {
    expect(folders.publicUrl('dynamic', 'abc')).toBe('https://www.fastqr.com.ar/d/abc')
    expect(folders.publicUrl('link', 'xyz')).toBe('https://www.fastqr.com.ar/s/xyz')
  })
})
