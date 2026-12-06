import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const vercelLike = process.env.PW_SERVER === 'vercel'
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const expected = Object.fromEntries(config.headers[0].headers.map((h: { key: string; value: string }) => [h.key.toLowerCase(), h.value]))

test('vercel.json: security headers, caching and SPA routing', async ({ request, page }, info) => {
  test.skip(!vercelLike || info.project.name !== 'desktop', 'needs PW_SERVER=vercel')
  for (const path of ['/', '/privacy', '/methodology', '/some/unknown/path', '/favicon.svg']) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(200)
    for (const [k, v] of Object.entries(expected)) expect(res.headers()[k], `${path} ${k}`).toBe(v)
  }
  // Static files win over the SPA rewrite.
  expect((await request.get('/favicon.svg')).headers()['content-type']).toContain('svg')
  expect(await (await request.get('/privacy')).text()).toContain('<div id="root">')
  // Hashed assets are immutable; HTML is not.
  const html = await (await request.get('/')).text()
  const asset = html.match(/\/assets\/[^"]+\.js/)![0]
  expect((await request.get(asset)).headers()['cache-control']).toBe('public, max-age=31536000, immutable')
  expect((await request.get('/')).headers()['cache-control']).toBeUndefined()
  // CSP essentials.
  const csp = expected['content-security-policy']
  for (const d of ["default-src 'self'", "script-src 'self'", "connect-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'none'", "base-uri 'self'"]) expect(csp).toContain(d)
  expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|https?:/)
  // The page works under the header CSP: direct load of /methodology renders.
  await page.goto('/methodology')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('How the numbers')
})
