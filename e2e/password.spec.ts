import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const locked = fileURLToPath(new URL('../tests/fixtures/synthetic-statement-locked.pdf', import.meta.url))
const PW = 'owo-test-1234' // fake password of a synthetic, fictional statement

test('password-protected PDF: wrong password, correct password, nothing retained', async ({ page }) => {
  const requests: { url: string; body: string }[] = []
  const consoleLines: string[] = []
  page.on('request', (r) => requests.push({ url: r.url(), body: r.postData() ?? '' }))
  page.on('console', (m) => consoleLines.push(m.text()))
  await page.goto('/')
  await page.getByTestId('consent-decline').click()
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId('bank-other').click()
  await page.getByTestId('file-input').setInputFiles(locked)

  const row = page.getByTestId('file-row')
  await expect(row).toContainText('Password needed', { timeout: 20_000 })
  await expect(row).toContainText('This PDF is locked')
  await expect(page.getByTestId('unwrap')).toBeDisabled()

  // Empty submit does nothing.
  await page.getByTestId('pdf-unlock').click()
  await expect(row).toContainText('Password needed')

  // Wrong password.
  await page.getByTestId('pdf-password').fill('not-the-password')
  await page.getByTestId('pdf-unlock').click()
  await expect(row).toContainText('That password did not work', { timeout: 20_000 })
  await expect(page.getByTestId('pdf-password')).toHaveValue('')

  // Correct password.
  await page.getByTestId('pdf-password').fill(PW)
  await page.getByTestId('pdf-unlock').click()
  await expect(page.getByTestId('file-ok')).toHaveText(/7 transactions/, { timeout: 20_000 })
  await expect(page.getByText('₦600,000.00')).toBeVisible()
  await expect(page.getByText('₦42,600.50')).toBeVisible()

  // The password is not kept anywhere we can observe.
  expect(await page.content()).not.toContain(PW)
  const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, c: document.cookie }))
  expect(stored).not.toContain(PW)
  for (const r of requests) {
    expect(r.url).not.toContain(PW)
    expect(r.body).not.toContain(PW)
    expect(r.url.startsWith('http://localhost:')).toBe(true)
  }
  for (const l of consoleLines) expect(l).not.toContain(PW)
})

test('password-protected PDF: cancel removes the file', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('consent-decline').click()
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId('bank-other').click()
  await page.getByTestId('file-input').setInputFiles(locked)
  await expect(page.getByTestId('file-row')).toContainText('Password needed', { timeout: 20_000 })
  await page.getByTestId('pdf-password').fill('half-typed')
  await page.getByTestId('pdf-cancel').click()
  await expect(page.getByTestId('file-row')).toHaveCount(0)
  await expect(page.getByTestId('unwrap')).toBeDisabled()
  await expect(page.getByText('No statements ready yet')).toBeVisible()
})
