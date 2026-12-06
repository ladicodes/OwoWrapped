import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const fixture = (n: string) => fileURLToPath(new URL(`../tests/fixtures/${n}`, import.meta.url))
const desktopOnly = (name: string) => test.skip(name !== 'desktop', 'run once')

/** Instrument Web Audio so tests can see contexts, their state and node creation. */
async function instrumentAudio(page: Page) {
  await page.addInitScript(() => {
    const W = window as unknown as Record<string, unknown>
    const Orig = window.AudioContext
    const created: AudioContext[] = []
    W.__audio = { created, osc: 0 }
    class Spy extends Orig {
      constructor(...a: ConstructorParameters<typeof AudioContext>) {
        super(...a)
        created.push(this)
      }
      createOscillator() {
        ;(W.__audio as { osc: number }).osc++
        return super.createOscillator()
      }
    }
    window.AudioContext = Spy as typeof AudioContext
  })
}
const audioState = (page: Page) =>
  page.evaluate(() => {
    const a = (window as unknown as { __audio: { created: AudioContext[]; osc: number } }).__audio
    return { contexts: a.created.length, states: a.created.map((c) => c.state), osc: a.osc }
  })

test('audio: never before interaction, one context, stops on leave, closes on exit', async ({ page }, info) => {
  desktopOnly(info.project.name)
  await instrumentAudio(page)
  await page.goto('/')
  await page.getByTestId('cta-demo').click()
  await page.getByTestId('start-muted').click()
  await page.waitForTimeout(800)
  expect((await audioState(page)).contexts).toBe(0) // muted start creates no audio at all

  await page.getByTestId('mute-toggle').click() // explicit opt-in
  await page.waitForTimeout(600)
  let a = await audioState(page)
  expect(a.contexts).toBe(1)
  expect(a.states).toEqual(['running'])

  // Toggling mute repeatedly and navigating must not create extra contexts / loops.
  for (let i = 0; i < 4; i++) await page.getByTestId('mute-toggle').click() // ends unmuted
  await expect(page.getByTestId('mute-toggle')).toHaveAttribute('aria-pressed', 'true')
  for (let i = 0; i < 4; i++) await page.getByTestId('next').click()
  a = await audioState(page)
  expect(a.contexts).toBe(1)

  // Loop rate: with one scheduler, oscillator creation stays bounded (~<60/s incl. effects).
  const o1 = (await audioState(page)).osc
  await page.waitForTimeout(2000)
  const rate = ((await audioState(page)).osc - o1) / 2
  expect(rate).toBeLessThan(60)

  // Leaving the story for the methodology page stops the loop.
  await page.getByTestId('pause').click()
  for (let i = 0; i < 4; i++) await page.getByTestId('next').click()
  await page.getByRole('button', { name: 'Method' }).click()
  await expect(page).toHaveURL(/\/methodology$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('How the numbers')
  await page.waitForTimeout(1000) // story exit transition
  const s1 = (await audioState(page)).osc
  await page.waitForTimeout(1500)
  expect((await audioState(page)).osc).toBe(s1)

  // Back to the story: resumes on the same chapter with the music back on, then exit closes the context.
  await page.getByRole('button', { name: 'Back' }).first().click()
  await expect(page.getByTestId('story')).toHaveAttribute('data-chapter', 'final-verdict')
  const r1 = (await audioState(page)).osc
  await page.waitForTimeout(800)
  expect((await audioState(page)).osc).toBeGreaterThan(r1)
  expect((await audioState(page)).contexts).toBe(1)
  await page.getByTestId('exit').click()
  await page.waitForTimeout(400)
  a = await audioState(page)
  expect(a.states.every((s) => s === 'closed')).toBe(true)
})

/** Stand-in for Vercel's insights script that honours the beforeSend hook exactly as documented. */
const FAKE_INSIGHTS = `
(() => {
  const q = window.vaq || [];
  let before = (e) => e;
  for (const [cmd, arg] of q) if (cmd === 'beforeSend') before = arg;
  window.va = (cmd, arg) => { if (cmd === 'beforeSend') before = arg; };
  const send = () => {
    const e = before({ type: 'pageview', url: location.href });
    if (e) navigator.sendBeacon('/_vercel/insights/view', JSON.stringify(e));
  };
  const push = history.pushState;
  history.pushState = function (...args) { push.apply(this, args); send(); };
  addEventListener('popstate', send);
  send();
})();`

async function fakeInsights(page: Page) {
  const scriptLoads: string[] = []
  const beacons: string[] = []
  await page.route('**/_vercel/insights/script.js', (r) => {
    scriptLoads.push(r.request().url())
    return r.fulfill({ contentType: 'application/javascript', body: FAKE_INSIGHTS })
  })
  await page.route('**/_vercel/insights/view', (r) => {
    beacons.push(r.request().postData() ?? '')
    return r.fulfill({ status: 204 })
  })
  return { scriptLoads, beacons }
}

test('analytics: automatic anonymous page views of public pages only, none during processing, opt-out works', async ({ page }, info) => {
  desktopOnly(info.project.name)
  const { scriptLoads, beacons } = await fakeInsights(page)

  // Default (Lagos time zone, no browser opt-out signal): no popup, page view counted.
  await page.goto('/')
  await expect(page.getByTestId('cta-unwrap')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => scriptLoads.length).toBe(1)
  await expect.poll(() => beacons.length).toBeGreaterThan(0)
  await page.waitForTimeout(300)
  const before = beacons.length

  // Financial processing + results: no analytics at all.
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId('bank-other').click()
  await page.getByTestId('file-input').setInputFiles(fixture('synthetic-debit-credit.csv'))
  await expect(page.getByTestId('file-ok')).toBeVisible()
  await page.getByTestId('unwrap').click()
  await page.getByTestId('start-muted').click()
  await page.getByTestId('pause').click()
  for (let i = 0; i < 8; i++) await page.getByTestId('next').click()
  await page.getByRole('button', { name: 'Method' }).click() // a public path, but results are loaded
  await page.waitForTimeout(500)
  expect(beacons.length).toBe(before)

  // Back resumes the story (still no analytics); clearing returns to the homepage.
  await page.getByRole('button', { name: 'Back' }).first().click()
  await expect(page.getByTestId('story')).toHaveAttribute('data-chapter', 'final-verdict')
  expect(beacons.length).toBe(before)
  await page.getByTestId('exit').click()
  await expect(page.getByTestId('cta-unwrap')).toBeVisible()
  // Once data is cleared, public pages are counted again.
  await page.getByRole('button', { name: 'Privacy', exact: true }).first().click()
  await expect.poll(() => beacons.length).toBeGreaterThan(before)
  await expect(page.getByTestId('consent-status')).toContainText('on (anonymous page views)')

  // Turning it off on the privacy page drops further page views immediately.
  await page.getByTestId('consent-withdraw').click()
  await expect(page.getByTestId('consent-status')).toContainText('you turned it off')
  const afterOff = beacons.length
  await page.getByRole('button', { name: 'Back' }).first().click()
  await page.waitForTimeout(400)
  expect(beacons.length).toBe(afterOff)

  for (const b of beacons) {
    const e = JSON.parse(b)
    expect(new URL(e.url).pathname).toMatch(/^\/(privacy|methodology)?$/)
    expect(e.url).not.toMatch(/[?#]/)
    for (const s of ['TEST', 'REF', '250', 'Data', 'Minister', 'csv']) expect(b).not.toContain(s)
  }
})

test('analytics: opt-in for European time zones, off with Global Privacy Control', async ({ browser, baseURL }, info) => {
  desktopOnly(info.project.name)
  // Europe: nothing loads until the visitor turns it on from the privacy page.
  const eu = await browser.newContext({ baseURL, timezoneId: 'Europe/Berlin' })
  const p1 = await eu.newPage()
  const f1 = await fakeInsights(p1)
  await p1.goto('/')
  await expect(p1.getByTestId('cta-unwrap')).toBeVisible()
  await p1.waitForTimeout(600)
  expect(f1.scriptLoads).toHaveLength(0)
  await p1.goto('/privacy')
  await expect(p1.getByTestId('consent-status')).toContainText('off until you turn it on')
  await p1.getByTestId('consent-control').getByRole('button', { name: 'Allow' }).click()
  await expect.poll(() => f1.scriptLoads.length).toBe(1)
  await eu.close()

  // Global Privacy Control: never loads, and the privacy page explains why.
  const gpc = await browser.newContext({ baseURL, timezoneId: 'Africa/Lagos' })
  await gpc.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }))
  const p2 = await gpc.newPage()
  const f2 = await fakeInsights(p2)
  await p2.goto('/')
  await expect(p2.getByTestId('cta-unwrap')).toBeVisible()
  await p2.waitForTimeout(600)
  expect(f2.scriptLoads).toHaveLength(0)
  await p2.goto('/privacy')
  await expect(p2.getByTestId('consent-status')).toContainText('browser asks not to be tracked')
  await gpc.close()
})

test('routing: direct loads of /privacy and /methodology work', async ({ page }, info) => {
  desktopOnly(info.project.name)
  await page.goto('/methodology')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('How the numbers')
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Privacy')
  await expect(page.getByText(/Vercel processes these page views/)).toBeVisible()
})

test('share: exported PNGs have the right size and the default card carries no money', async ({ page }, info) => {
  desktopOnly(info.project.name)
  await page.goto('/')
  await page.getByTestId('cta-unwrap').click()
  await page.getByTestId('bank-other').click()
  await page.getByTestId('file-input').setInputFiles(fixture('synthetic-debit-credit.csv'))
  await expect(page.getByTestId('file-ok')).toBeVisible()
  await page.getByTestId('unwrap').click()
  await page.getByTestId('start-muted').click()
  await page.getByTestId('pause').click()
  for (let i = 0; i < 8; i++) await page.getByTestId('next').click()
  await page.getByTestId('open-share').click()
  const card = page.getByTestId('share-card')
  const text = await card.innerText()
  for (const s of ['TEST FRIEND', 'Test Friend', 'TEST EMPLOYER', 'REF0', '422,527', '₦', 'NETFLIX', 'CHOWDECK']) expect(text).not.toContain(s)
  for (const format of ['Story 9:16', 'Square 1:1']) {
    await page.getByRole('radio', { name: format }).click()
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-card').click()])
    const path = await dl.path()
    const png = readFileSync(path)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    const w = png.readUInt32BE(16)
    const h = png.readUInt32BE(20)
    expect([w, h]).toEqual(format.startsWith('Story') ? [1080, 1920] : [1080, 1080])
    if (process.env.SHOT_DIR) await dl.saveAs(`${process.env.SHOT_DIR}/export-${format.startsWith('Story') ? 'story' : 'square'}.png`)
  }
})

const WIDTHS = [375, 390, 768, 1440]
for (const width of WIDTHS) {
  test(`responsive ${width}px: no horizontal overflow on any screen`, async ({ page }, info) => {
    desktopOnly(info.project.name)
    await page.setViewportSize({ width, height: width < 768 ? 812 : width === 768 ? 1024 : 900 })
    const dir = process.env.SHOT_DIR
    const overflow = async (label: string) => {
      const o = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth
        const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            if (r.width === 0 || r.right <= vw + 1) return false
            // ignore intentionally clipped decorative/marquee/scroller content
            for (let p: HTMLElement | null = el; p; p = p.parentElement) {
              const cs = getComputedStyle(p)
              if (p !== el && (cs.overflowX === 'hidden' || cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflow === 'hidden')) return false
            }
            return true
          })
          .slice(0, 5)
          .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`)
        return { scroll: document.documentElement.scrollWidth, vw, offenders }
      })
      expect(o.scroll, `${label}: page wider than viewport (${o.offenders.join(', ')})`).toBeLessThanOrEqual(o.vw)
      expect(o.offenders, `${label}: elements past the right edge`).toEqual([])
    }
    const shot = async (name: string) => dir && page.screenshot({ path: `${dir}/w${width}-${name}.png`, fullPage: name === 'home' })

    await page.goto('/')
    await page.waitForTimeout(1200)
    await overflow('home')
    await shot('home')
    await page.getByTestId('cta-unwrap').click()
    await page.getByTestId('bank-other').click()
    await page.getByTestId('file-input').setInputFiles([fixture('synthetic-debit-credit.csv'), fixture('synthetic-unmapped.csv')])
    await expect(page.getByTestId('file-ok')).toBeVisible()
    await page.getByTestId('toggle-preview').click()
    await page.waitForTimeout(300)
    await overflow('import')
    await shot('import')
    await page.getByTestId('file-row').filter({ hasText: 'unmapped' }).getByRole('button', { name: /Remove/ }).click()
    await page.getByRole('button', { name: 'Cancel & clear' }).click()

    await page.getByTestId('cta-demo').click()
    await page.getByTestId('start-muted').click()
    await page.getByTestId('pause').click()
    const ids = ['big-picture', 'alert-season', 'money-don-go', 'small-small', 'money-bestie', 'always-online', 'hustle', 'personality', 'final-verdict']
    for (let i = 0; i < ids.length; i++) {
      await page.waitForTimeout(i === 7 ? 2600 : 1900)
      await overflow(ids[i])
      // Chapter content must be reachable: the scroll container can show its last element.
      const reach = await page.evaluate(() => {
        const sec = document.querySelector('section[aria-roledescription="chapter"]') as HTMLElement
        sec.scrollTop = sec.scrollHeight
        const last = sec.lastElementChild!.getBoundingClientRect()
        return { bottom: last.bottom, vh: window.innerHeight, top: sec.firstElementChild!.getBoundingClientRect().top }
      })
      expect(reach.bottom, `${ids[i]} content cut off`).toBeLessThanOrEqual(reach.vh)
      await page.evaluate(() => ((document.querySelector('section[aria-roledescription="chapter"]') as HTMLElement).scrollTop = 0))
      await shot(`${i + 1}-${ids[i]}`)
      if (i < ids.length - 1) await page.getByTestId('next').click()
    }
    await page.getByTestId('open-share').click()
    await page.waitForTimeout(500)
    await overflow('share')
    await shot('share')
  })
}
