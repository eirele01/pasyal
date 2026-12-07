/**
 * v2-14-10 visual review (production build, node .output; port 4183):
 *   A. Members tab — the new Notes card at real phone widths (360 AND
 *      320 px): the card renders with the seeded notes (an important
 *      one pinned in the Important list, a regular one below), the
 *      create form and every row control sit fully INSIDE the viewport,
 *      and a long unbreakable body (a URL-like run) wraps instead of
 *      pushing the page sideways: docScrollWidth == innerWidth.
 *   B. Edit mode — one row's editor (textarea + Save/Cancel) also fits
 *      the 360 px screen with no horizontal scroll and no clipped
 *      controls.
 *
 * Run: node scripts/visual-v21410.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4183
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v21410-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: '00000000-0000-4000-8000-0000000000a1',
  ben: '00000000-0000-4000-8000-0000000000a2',
}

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
    user_metadata: { display_name: 'Maximilianus Vásquez' },
    created_at: '2026-01-01T00:00:00Z',
  },
}

const tripRow = { id: TRIP_ID, name: 'Japan Trip', start_date: '2026-03-01', end_date: '2026-03-08', base_currency: 'PHP', owner_id: FAKE_USER_ID, invite_code: 'mockinvitecode1', status: 'active', created_at: '2026-01-01T00:00:00Z' }

const members = [
  { id: M.ana, trip_id: TRIP_ID, user_id: FAKE_USER_ID, display_name: 'Maximilianus Dela Cruz Vásquez', role: 'owner', sharing_enabled: false, joined_at: '2026-01-01T00:00:01Z' },
  { id: M.ben, trip_id: TRIP_ID, user_id: null, display_name: 'Ben', role: 'guest', sharing_enabled: false, joined_at: '2026-01-01T00:00:02Z' },
]

// Notes fixture: one PINNED note whose body carries a long unbreakable
// run (the worst case for overflow — break-words must wrap it), one
// regular multi-line note, both authored by a LONG display name.
const LONG_RUN = 'https://maps.example.com/directions/from/airport/to/hotel/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
const notes = [
  {
    id: '00000000-0000-4000-8000-0000000000n1',
    trip_id: TRIP_ID,
    body: `Ferry booking confirmation and the printable ticket: ${LONG_RUN}`,
    important: true,
    created_by: FAKE_USER_ID,
    created_at: '2026-03-01T08:00:00Z',
    updated_at: '2026-03-02T08:00:00Z',
    created_by_profile: { display_name: 'Maximilianus Dela Cruz Vásquez' },
  },
  {
    id: '00000000-0000-4000-8000-0000000000n2',
    trip_id: TRIP_ID,
    body: 'Rooftop bar reservation at 19:00 under the name Vásquez.\nDress code applies after sunset.',
    important: false,
    created_by: FAKE_USER_ID,
    created_at: '2026-03-02T09:00:00Z',
    updated_at: '2026-03-02T09:00:00Z',
    created_by_profile: { display_name: 'Maximilianus Dela Cruz Vásquez' },
  },
]

function makeHandler() {
  return async (route) => {
    const url = route.request().url()
    const method = route.request().method()
    if (url.includes('/auth/v1/token') && method === 'POST') { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) }); return }
    if (url.includes('/auth/v1/user')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession.user) }); return }
    if (url.includes('/rest/v1/trip_notes')) {
      if (method === 'POST') {
        const body = route.request().postDataJSON()
        const row = { ...body, id: '00000000-0000-4000-8000-0000000000n3', trip_id: TRIP_ID, created_by: FAKE_USER_ID, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), created_by_profile: { display_name: 'Maximilianus Dela Cruz Vásquez' } }
        notes.push(row)
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([row]) })
        return
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(notes) })
      return
    }
    if (url.includes('/rest/v1/trips')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) }); return }
    if (url.includes('/rest/v1/trip_members')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(members) }); return }
    if (url.includes('/rpc/member_balances')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    if (url.includes('/rest/v1/expenses')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    if (url.includes('/rest/v1/settlements')) { await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); return }
    await route.continue()
  }
}

async function signIn(page) {
  await page.route('**/*', makeHandler())
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/trips$/)
  await page.unroute('**/*')
  await page.route('**/*', makeHandler())
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(3000)

const browser = await chromium.launch()
const failures = []
try {
  // ═══ A · Members tab — the Notes card fits, at 360 and 320 ════════
  for (const width of [360, 320]) {
    const ctx = await browser.newContext({ viewport: { width, height: 740 } })
    const page = await ctx.newPage()
    await signIn(page)
    await page.goto(`${BASE}/trips/${TRIP_ID}`)
    const card = page.getByTestId('notes-card')
    await card.waitFor()
    await page.getByTestId('important-notes-list').waitFor()
    await sleep(400)

    const measure = await page.evaluate(() => {
      const innerW = window.innerWidth
      const cardEl = document.querySelector('[data-testid="notes-card"]')
      const bad = []
      // Every control inside the notes card must sit fully on-screen.
      for (const el of cardEl.querySelectorAll('button, a, textarea, input')) {
        const r = el.getBoundingClientRect()
        if (r.right > innerW + 1 || r.left < -1) bad.push(`${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}@r${Math.round(r.right)}`)
      }
      return {
        docScrollW: document.documentElement.scrollWidth,
        innerW,
        cardW: Math.round(cardEl.getBoundingClientRect().width),
        bad,
      }
    })
    console.log(`A/${width}px:`, JSON.stringify(measure))
    if (measure.docScrollW !== measure.innerW || measure.bad.length) {
      failures.push(`notes card @${width}px: ${JSON.stringify(measure)}`)
    }
    await page.screenshot({ path: `${OUT}/A-members-notes-${width}px.png`, fullPage: true })
    await ctx.close()
  }

  // ═══ B · Edit mode + the create form filled — fits at 360 ═════════
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await ctx.newPage()
  await signIn(page)
  await page.goto(`${BASE}/trips/${TRIP_ID}`)
  const card = page.getByTestId('notes-card')
  await card.waitFor()
  await card.locator('li').first().getByRole('button', { name: 'Edit' }).click()
  await card.getByLabel('Edit note').waitFor()
  await card.getByLabel('New note').fill('Try the ramen place two streets over — cash only.')
  await sleep(400)

  const measure = await page.evaluate(() => {
    const innerW = window.innerWidth
    const cardEl = document.querySelector('[data-testid="notes-card"]')
    const bad = []
    for (const el of cardEl.querySelectorAll('button, a, textarea, input')) {
      const r = el.getBoundingClientRect()
      if (r.right > innerW + 1 || r.left < -1) bad.push(`${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}@r${Math.round(r.right)}`)
    }
    return { docScrollW: document.documentElement.scrollWidth, innerW, bad }
  })
  console.log('B/edit-mode:', JSON.stringify(measure))
  if (measure.docScrollW !== measure.innerW || measure.bad.length) {
    failures.push(`notes edit mode: ${JSON.stringify(measure)}`)
  }
  await page.screenshot({ path: `${OUT}/B-notes-edit-360px.png`, fullPage: true })
  await ctx.close()

  console.log(failures.length ? `FAILURES:\n${failures.join('\n')}` : 'ALL VISUAL CHECKS PASSED')
} finally {
  await browser.close()
  server.kill()
}
console.log(`shots → ${OUT}`)
