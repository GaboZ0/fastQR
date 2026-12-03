/* global Buffer */
import { expect, test } from './fixtures.js'

test('carga un CSV de 3 filas, muestra la tabla y descarga un ZIP', async ({ page, pageErrors }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Crear varios QR desde un CSV' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Crear varios QR desde un CSV' })).toBeVisible()

  const boton = page.getByRole('button', { name: 'Descargar ZIP' })
  await expect(boton).toBeDisabled()

  const csv = 'nombre,url\nUno,https://uno.com\nDos,https://dos.com\nTres,https://tres.com\n'
  await page.getByLabel(/Subir archivo .csv/).setInputFiles({ name: 'qr.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })

  const tabla = page.getByRole('table')
  await expect(tabla.getByRole('row')).toHaveCount(4)
  await expect(tabla.getByText('Tres.png')).toBeVisible()
  await expect(boton).toBeEnabled()

  const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()])
  expect(descarga.suggestedFilename()).toBe('fastqr-qr-masivos.zip')
  await expect(page.getByText('Listo: el ZIP se descargó.')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('una línea con error se informa y bloquea la descarga', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Crear varios QR desde un CSV' }).click()
  await page.getByLabel('Lista de enlaces (CSV)').fill('A,https://a.com\nB,javascript:alert(1)')
  await expect(page.getByText(/Línea 2:/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Descargar ZIP' })).toBeDisabled()
})
