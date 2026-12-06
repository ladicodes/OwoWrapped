import { expect, test, type Page, type Request } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const fixture = (n: string) => fileURLToPath(new URL(`../tests/fixtures/${n}`, import.meta.url))
const ORIGIN = process.env.PW_SERVER === 'vercel' ? 'http://localhost:4174' : 'http://localhost:4173'
// Strings that exist only inside the synthetic statements / demo data.
const SECRETS = ['TEST FRIEND', 'TEST EMPLOYER', 'SYNTHETIC EMPLOYER', 'SYNTH PERSON', 'REF011', '422,527', 'Tolu Ade', 'Lagoonside', 'LAGOONSIDE', 'synthetic-debit-credit', 'synthetic-statement', 'synthetic-wallet', '250000', '250,000']

interface Watch { requests: Request[]; console: string[]; pageErrors: string[] }
async function watch(page: Page): Promise<Watch> {
  // Anonymous page-view analytics loads automatically in production builds. Locally the
  // insights script does not exist, so answer 404 as an unconfigured server would.
  await page.route('**/_vercel/insights/**', (r) => r.fulfill({ status: 404, body: '' }))
  const w: Watch = { requests: [], console: [], pageErrors: [] }
  page.on('request', (r) => w.requests.push(r))
  page.on('console', (m) => w.console.push(m.text()))
  page.on('pageerror', (e) => w.pageErrors.push(String(e)))
  return w
}

function assertPrivate(w: Watch) {
  for (const r of w.requests) {
    const url = r.url()
    const external = !(url.startsWith(ORIGIN) || url.startsWith('data:') || url.startsWith('blob:'))
    expect(external, `external request: ${url}`).toBe(false)
    const body = r.postData() ?? ''
    for (const s of SECRETS) {
      expect(url.includes(s), `secret in URL ${url}`).toBe(false)
      expect(body.includes(s), `secret in body of ${url}`).toBe(false)
    }
    expect(r.method(), `unexpected ${r.method()} ${url}`).toBe('GET')
  }
  for (const line of w.console) {
    for (const s of SECRETS) expect(line.includes(s), `secret in console: ${line}`).toBe(false)
    expect(line).not.toMatch(/Content Security Policy/i)
  }
  expect(w.pageErrors).toEqual([])
}

async function assertNoStoredData(page: Page) {
  const store = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    localValues: Object.values(localStorage).join('|'),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    idb: 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name) : [],
    caches: 'caches' in window ? await caches.keys() : [],
  }))
  expect(store.local.filter((k) => k !== 'owowrapped.analytics-consent')).toEqual([])
  expect(store.localValues).toMatch(/^(granted|denied)?$/)
  expect(store.session).toEqual([])
  expect(store.cookie).toBe('')
  expect(store.idb).toEqual([])
  expect(store.caches).toEqual([])
}

async function uploadAs(page: Page, bank: string, files: string[]) {
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId(`bank-${bank}`).click()
  await page.getByTestId('file-input').setInputFiles(files.map(fixture))
}

test('homepage shows privacy promise, disclaimer and no external requests', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Money came.')
  await expect(page.getByTestId('privacy-notice').first()).toContainText('No BVN. No PIN. No OTP. No signup.')
  await expect(page.getByText(/not affiliated with, endorsed by or sponsored by any bank, fintech or Spotify/)).toBeVisible()
  // No analytics popup: anonymous page views need no interruption.
  await expect(page.getByTestId('consent-accept')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Privacy', exact: true }).first().click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Privacy')
  assertPrivate(w)
})

test('CSV import: preview totals, story numbers, no leaks, reset clears', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await uploadAs(page, 'gtbank', ['synthetic-debit-credit.csv'])
  await expect(page.getByTestId('file-ok')).toHaveText(/14 transactions/)
  await expect(page.getByText('₦550,000.00')).toBeVisible()
  await expect(page.getByText('₦140,472.55')).toBeVisible()
  await page.getByTestId('toggle-preview').click()
  await expect(page.getByTestId('preview')).toContainText('CHOWDECK FOOD ORDER')
  await expect(page.getByTestId('privacy-notice').first()).toBeVisible()
  await page.getByTestId('unwrap').click()
  await page.getByTestId('start-muted').click()
  await expect(page.getByTestId('story')).toHaveAttribute('data-chapter', 'big-picture')
  // adjusted in 500,000 + out 87,472.55 = 587,472.55 → displayed in whole naira
  await expect(page.getByTestId('big-total').locator('[aria-label]')).toHaveAttribute('aria-label', '₦587,472')
  await expect(page.getByTestId('big-total')).toHaveText('₦587,472', { timeout: 8000 })
  await assertNoStoredData(page)
  await page.getByTestId('exit').click()
  await expect(page.getByTestId('cta-unwrap')).toBeVisible()
  await expect(page.getByText('My story')).toHaveCount(0)
  assertPrivate(w)
})

test('PDF import reads a text-based synthetic statement', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await uploadAs(page, 'other', ['synthetic-statement.pdf'])
  await expect(page.getByTestId('file-ok')).toHaveText(/7 transactions/, { timeout: 20_000 })
  await expect(page.getByText('₦600,000.00')).toBeVisible()
  await expect(page.getByText('₦42,600.50')).toBeVisible()
  assertPrivate(w)
})

test('XLSX import and multi-file selection', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await uploadAs(page, 'opay', ['synthetic-wallet.xlsx', 'synthetic-signed-amount.csv'])
  await expect(page.getByTestId('file-ok')).toHaveCount(2, { timeout: 20_000 })
  await expect(page.getByTestId('file-row').filter({ hasText: 'synthetic-wallet.xlsx' })).toContainText('7 transactions')
  await expect(page.getByText(/2 statements · 10 transactions/)).toBeVisible()
  assertPrivate(w)
})

test('manual column mapping for an unrecognised layout', async ({ page }) => {
  await page.goto('/')
  await uploadAs(page, 'other', ['synthetic-unmapped.csv'])
  const editor = page.getByTestId('mapping-editor')
  await expect(editor).toBeVisible()
  const selects = editor.locator('select')
  await selects.nth(0).selectOption({ index: 1 }) // Date → column A
  await selects.nth(1).selectOption({ index: 2 }) // Description → B
  await selects.nth(2).selectOption({ index: 4 }) // Money in → D
  await selects.nth(3).selectOption({ index: 3 }) // Money out → C
  await editor.getByRole('button', { name: 'Use this mapping' }).click()
  await expect(page.getByTestId('file-ok')).toHaveText(/2 transactions/)
})

test('malformed files show clear errors', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId('bank-other').click()
  await page.getByTestId('file-input').setInputFiles([
    { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nthis is not really a pdf') },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) },
    { name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]) },
  ])
  const errors = page.getByTestId('file-error')
  await expect(errors).toHaveCount(3, { timeout: 20_000 })
  await expect(errors.filter({ hasText: /PDF could not be opened|could not be read/ })).toHaveCount(1)
  await expect(errors.filter({ hasText: /Unsupported file/ })).toHaveCount(1)
  await expect(errors.filter({ hasText: /\.xls files are not supported/ })).toHaveCount(1)
  await expect(page.getByTestId('unwrap')).toBeDisabled()
})

test('demo: nine chapters, keyboard + buttons, audio controls, roast, privacy-safe share', async ({ page }) => {
  const w = await watch(page)
  await page.goto('/')
  await page.getByTestId('cta-demo').click()
  await page.getByTestId('start-sound').click()
  const story = page.getByTestId('story')
  await expect(story).toHaveAttribute('data-chapter', 'big-picture')

  // audio: enabled after explicit click, mute toggles
  const mute = page.getByTestId('mute-toggle')
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await mute.click()
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  await mute.click()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('pause').click()
  await page.keyboard.press('ArrowRight')
  await expect(story).toHaveAttribute('data-chapter', 'alert-season')
  await page.keyboard.press('ArrowLeft')
  await expect(story).toHaveAttribute('data-chapter', 'big-picture')
  const order = ['alert-season', 'money-don-go', 'small-small', 'money-bestie', 'always-online', 'hustle', 'personality', 'final-verdict']
  for (const id of order) {
    await page.getByTestId('next').click()
    await expect(story).toHaveAttribute('data-chapter', id)
    if (id === 'money-bestie') {
      await expect(page.getByTestId('bestie-name')).not.toContainText(/[a-z]{3}/) // masked by default
    }
    if (id === 'personality') await expect(page.getByTestId('personality-name')).toHaveText('Data Minister', { timeout: 5000 })
  }
  await page.getByTestId('roast-toggle').click()
  await expect(page.getByTestId('roast-lines')).toContainText('airtime or data')

  await page.getByTestId('open-share').click()
  const amounts = page.getByTestId('show-amounts')
  await expect(amounts).not.toBeChecked()
  const card = page.getByTestId('share-card')
  await expect(card).toContainText('Data Minister')
  await expect(card).not.toContainText('₦')
  for (const n of ['Tolu', 'Zainab', 'Lagoonside', 'TRF']) await expect(card).not.toContainText(n)
  await amounts.check()
  await expect(card).toContainText('Money in')
  await expect(card).toContainText(/₦[\d.]+[MK]/)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-card').click()])
  expect(download.suggestedFilename()).toBe('owowrapped-data-story.png')
  await assertNoStoredData(page)
  assertPrivate(w)
})

test('mobile screenshots for visual review', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile')
  const dir = process.env.SHOT_DIR
  test.skip(!dir)
  await page.goto('/')
  await page.screenshot({ path: `${dir}/m-home.png` })
  await page.screenshot({ path: `${dir}/m-home-full.png`, fullPage: true })
  await page.getByTestId('cta-demo').click()
  await page.getByTestId('start-muted').click()
  await page.getByTestId('pause').click()
  const ids = ['big-picture', 'alert-season', 'money-don-go', 'small-small', 'money-bestie', 'always-online', 'hustle', 'personality', 'final-verdict']
  for (let i = 0; i < ids.length; i++) {
    await page.waitForTimeout(2600)
    await page.screenshot({ path: `${dir}/m-${i + 1}-${ids[i]}.png` })
    if (i < ids.length - 1) await page.getByTestId('next').click()
  }
  await page.getByTestId('open-share').click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${dir}/m-share.png` })
})
