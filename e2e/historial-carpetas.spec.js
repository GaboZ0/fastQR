/* global Buffer */
import { expect, test } from './fixtures.js'

// Historial con sesión simulada: no se toca ningún Supabase real. La sesión se siembra en localStorage
// (supabase-js la lee sin red mientras no venza) y la API REST se responde desde este archivo.
const SUPABASE = 'https://e2e.supabase.invalid'
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const USER = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const SESSION = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, exp, role: 'authenticated' })}.firma`,
  refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: USER,
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }

const historial = Array.from({ length: 25 }, (_, i) => ({
  id: `h${i}`, user_id: USER.id, name: `QR número ${String(i).padStart(2, '0')}`, content: `https://ejemplo.com/${i}`, qr_type: 'url',
  design: {}, created_at: new Date(Date.UTC(2026, 10, 1, 0, 30 - i)).toISOString(), folder_id: null,
}))

async function simularSupabase(page) {
  const carpetas = []
  const tablas = { qr_history: historial, dynamic_qrs: [], short_links: [], qr_folders: carpetas }
  await page.addInitScript(([key, session]) => localStorage.setItem(key, JSON.stringify(session)), ['sb-e2e-auth-token', SESSION])
  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(request.url())
    const tabla = url.pathname.replace('/rest/v1/', '')
    const headers = { ...CORS, 'content-type': 'application/json' }
    if (!url.pathname.startsWith('/rest/v1/') || !(tabla in tablas)) {
      return route.fulfill({ status: 200, headers, body: url.pathname.includes('/auth/v1/user') ? JSON.stringify(USER) : '[]' })
    }
    if (request.method() === 'POST' && tabla === 'qr_folders') {
      const nueva = { id: `c${carpetas.length + 1}`, color: null, created_at: new Date().toISOString(), ...request.postDataJSON() }
      carpetas.push(nueva)
      return route.fulfill({ status: 201, headers, body: JSON.stringify(nueva) })
    }
    if (request.method() !== 'GET') return route.fulfill({ status: 204, headers })
    const offset = Number(url.searchParams.get('offset') || 0)
    const limit = Number(url.searchParams.get('limit') || 1000)
    return route.fulfill({ status: 200, headers, body: JSON.stringify(tablas[tabla].slice(offset, offset + limit)) })
  })
}

test('Mis QR con sesión: pestañas, carpeta nueva y «Cargar más»', async ({ page, pageErrors }) => {
  await simularSupabase(page)
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('button', { name: 'Mis QR' }).click()

  await expect(page.getByRole('button', { name: 'Exportar todo' })).toBeVisible()
  await expect(page.getByText('QR número 00')).toBeVisible()
  await expect(page.getByText('QR número 24')).toHaveCount(0)

  await page.getByRole('button', { name: 'Cargar más' }).click()
  await expect(page.getByText('QR número 24')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cargar más' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Nueva carpeta' }).click()
  await page.getByLabel('Nombre de la carpeta').fill('Local centro')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('combobox', { name: 'Carpeta' }).locator('option', { hasText: 'Local centro' })).toHaveCount(1)

  await page.getByRole('button', { name: 'Dinámicos', exact: true }).click()
  await expect(page.getByText('No hay códigos en esta vista.')).toBeVisible()
  expect(pageErrors).toEqual([])
})
