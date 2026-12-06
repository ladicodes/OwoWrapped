import { defineConfig, devices } from '@playwright/test'

// PW_SERVER=vercel runs every test against scripts/serve-vercel-like.mjs, which applies
// vercel.json headers (incl. the HTTP Content-Security-Policy) and rewrites.
const vercelLike = process.env.PW_SERVER === 'vercel'
const port = vercelLike ? 4174 : 4173

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  // Lagos time zone: the main audience, where anonymous page views are on by default.
  use: { baseURL: `http://localhost:${port}`, acceptDownloads: true, timezoneId: 'Africa/Lagos' },
  webServer: {
    command: vercelLike ? 'node scripts/serve-vercel-like.mjs' : 'npx vite preview --port 4173 --strictPort',
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
})
