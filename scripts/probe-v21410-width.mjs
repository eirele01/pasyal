/**
 * v2-14-10 width probe: finds every element whose bounding box exceeds
 * the 360-px viewport on the Members tab — the constant 391-px
 * docScrollW source (diagnosing whether it predates v2-14-10).
 * Run: node scripts/probe-v21410-width.mjs
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4184
const BASE = `http://localhost:${PORT}`
const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'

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
    email: 'mock@pasyal.dev',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Mock Traveler' },
    created_at: '2026-01-01T00:00:00Z',
  },
}

const tripRow = { id: TRIP_ID, name: 'Japan Trip', start_date: '2026-03-01', end_date: '2026-03-08', base_currency: 'PHP', owner_id: FAKE_USER_ID, invite_code: 'mockinvitecode1', status: 'active', created_at: '2026-01-01T00:00:00Z' }
const members = [
  { id: '00000000-0000-4000-8000-0000000000a1', trip_id: TRIP_ID, user_id: FAKE_USER_ID, display_name: 'Maximilianus Dela Cruz Vásquez', role: 'owner', sharing_enabled: false, joined_at: '2026-01-01T00:00:01Z' },
]
const notes = [
  { id: '00000000-0000-4000-8000-0000000000n1', trip_id: TRIP_ID, body: 'Ferry ticket: https://example.com/very/long/path/xxxxxxxxxxxxxxxxxxxx', important: false, created_by: FAKE_USER_ID, created_at: '2026-03-01T08:00:00Z', updated_at: '2026-03-01T08:00:00Z', created_by_profile: { display_name: 'Maximilianus Dela Cruz Vásquez' } },
]

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(3000)

const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await ctx.newPage()
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    const method = route.request().method()
    if (url.includes('/auth/v1/token') && method === 'POST') { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) }); return }
    if (url.includes('/auth/v1/user')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession.user) }); return }
    if (url.includes('/rest/v1/trip_notes')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(notes) }); return }
    if (url.includes('/rest/v1/trips')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) }); return }
    if (url.includes('/rest/v1/trip_members')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(members) }); return }
    if (url.includes('/rpc/member_balances')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    if (url.includes('/rest/v1/expenses')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    if (url.includes('/rest/v1/settlements')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    await route.continue()
  })
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.dev')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/trips$/)
  await page.goto(`${BASE}/trips/${TRIP_ID}`)
  await page.getByTestId('notes-card').waitFor()
  await sleep(400)

  const wide = await page.evaluate(() => {
    const innerW = window.innerWidth
    const out = []
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect()
      if (r.right > innerW + 1) {
        // Keep the DEEPEST offenders: skip elements whose sole child is
        // already listed (approximate: report leaf-ish nodes only).
        out.push({
          tag: el.tagName,
          cls: (el.getAttribute('class') || '').slice(0, 90),
          right: Math.round(r.right),
          text: (el.textContent || '').trim().slice(0, 40),
        })
      }
    }
    return { docScrollW: document.documentElement.scrollWidth, innerW, count: out.length, out: out.slice(0, 25) }
  })
  console.log(JSON.stringify(wide, null, 2))
  await ctx.close()
} finally {
  await browser.close()
  server.kill()
}
