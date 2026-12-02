import { expect, test } from './fixtures.js'

test('cambia de idioma, lo recuerda al recargar y vuelve a español', async ({ page }) => {
  await page.goto('/')

  const es = page.getByRole('group', { name: 'Seleccionar idioma' })
  await expect(es.getByRole('button', { name: 'ES' })).toHaveAttribute('aria-pressed', 'true')

  await es.getByRole('button', { name: 'EN' }).click()
  const en = page.getByRole('group', { name: 'Select language' })
  await expect(en.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true')
  await expect(en.getByRole('button', { name: 'ES' })).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => localStorage.getItem('fastqr-language'))).toBe('en')

  await page.reload()
  await expect(page.getByRole('group', { name: 'Select language' }).getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('group', { name: 'Select language' }).getByRole('button', { name: 'ES' }).click()
  await expect(page.getByRole('group', { name: 'Seleccionar idioma' }).getByRole('button', { name: 'ES' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => localStorage.getItem('fastqr-language'))).toBe('es')
})
