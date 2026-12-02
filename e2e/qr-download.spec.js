import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures.js'

const PNG_SIGNATURE = '89504e470d0a1a0a'

test('genera un QR estático de un enlace y descarga el PNG', async ({ page, externalRequests, pageErrors }) => {
  await page.goto('/')

  const download = page.getByRole('button', { name: 'PNG', exact: true })
  await expect(download).toBeDisabled()

  await page.locator('#qr-content').fill('https://fastqr.com.ar')
  await expect(download).toBeEnabled()

  const [file] = await Promise.all([page.waitForEvent('download'), download.click()])

  expect(file.suggestedFilename()).toBe('fastqr.png')
  const bytes = await readFile(await file.path())
  expect(bytes.length).toBeGreaterThan(500)
  expect(bytes.subarray(0, 8).toString('hex')).toBe(PNG_SIGNATURE)

  expect(pageErrors).toEqual([])
  expect(externalRequests.filter((url) => url.includes('supabase'))).toEqual([])
})
