/**
 * v2-14-8 visual review — screenshots of the Settings Appearance card
 * (production build, node .output; port 4180):
 *   1. OS emulated DARK + nothing stored (default "System") → the page
 *      follows the dark OS, System pill active
 *   2. forced "Light" on the dark-OS context → the whole page flips to
 *      light (the owner's requested control), Light pill active
 *   3. forced "Dark" → back to dark, Dark pill active
 *   4. a fresh OS-LIGHT context (default again) → light page, System pill
 *
 * Also prints the `theme-color` meta contents at each step (the browser
 * chrome follows the page surface) and the stored localStorage value.
 *
 * Run: node scripts/visual-v2148.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4180
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v2148-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'

function b64url(json) {
  return Buffer.from(JSON.stringify(json)).toString('base64url')
}
const fakeSession = {
  access_token: [
    b64url({ alg: 'HS256', typ: 'JWT' }),
    b64url({ sub: FAKE_USER_ID, role: 'authenticated', exp: 4102444800 }),
    'mock-signature',
  ].join('.'),
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  refresh_token: 'mock-refresh-token',
  user: {
    id: FAKE_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'mock@pasyal.test',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Ana Traveler' },
    created_at: '2026-01-01T00:00:00Z',
  },
}

const mockedTripsSummary = [
  {
    trip_id: '00000000-0000-4000-8000-0000000000f1',
    name: 'Mock Trip',
    start_date: '2026-03-01',
    end_date: '2026-03-08',
    status: 'active',
    base_currency: 'PHP',
    my_role: 'owner',
    member_count: 2,
    my_net_minor: -175000,
  },
]

function makeHandler() {
  return async (route) => {
    const url = route.request().url()
    const method = route.request().method()
    if (url.includes('/auth/v1/token') && method === 'POST') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) })
      return
    }
    if (url.includes('/auth/v1/user')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession.user) })
      return
    }
    if (url.includes('/rpc/my_trips_summary')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockedTripsSummary) })
      return
    }
    await route.continue()
  }
}

async function openSettings(page) {
  await page.route('**/*', makeHandler())
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/trips$/)
  await page.goto(`${BASE}/settings`)
  await page.getByTestId('theme-option-system').waitFor()
  await sleep(500)
}

async function report(page, label) {
  const metas = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll('meta[name="theme-color"]'),
      (m) => m.getAttribute('content'),
    ),
  )
  const stored = await page.evaluate(() => window.localStorage.getItem('pasyal:theme-preference'))
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  console.log(
    `${label}: html.dark=${dark} metas=${JSON.stringify(metas)} stored=${JSON.stringify(stored)}`,
  )
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(3000)

const browser = await chromium.launch()
try {
  // ── Context 1: OS emulated DARK ────────────────────────────────────────
  const ctxDark = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
  })
  const page = await ctxDark.newPage()
  await openSettings(page)

  // 1 — default (nothing stored): System follows the dark OS.
  await report(page, '1 system-on-dark-os')
  await page.screenshot({ path: `${OUT}/1-settings-system-osdark.png`, fullPage: true })

  // 2 — forced Light: the page flips to light while the OS stays dark.
  await page.getByTestId('theme-option-light').click()
  await sleep(400)
  await report(page, '2 forced-light-on-dark-os')
  await page.screenshot({ path: `${OUT}/2-settings-forced-light.png`, fullPage: true })

  // 3 — forced Dark: back to the dark scheme.
  await page.getByTestId('theme-option-dark').click()
  await sleep(400)
  await report(page, '3 forced-dark')
  await page.screenshot({ path: `${OUT}/3-settings-forced-dark.png`, fullPage: true })

  await ctxDark.close()

  // ── Context 2: OS LIGHT, fresh storage ───────────────────────────────
  const ctxLight = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
  })
  const page2 = await ctxLight.newPage()
  await openSettings(page2)
  await report(page2, '4 system-on-light-os')
  await page2.screenshot({ path: `${OUT}/4-settings-system-oslight.png`, fullPage: true })
  await ctxLight.close()
} finally {
  await browser.close()
  server.kill()
}
console.log(`shots → ${OUT}`)
