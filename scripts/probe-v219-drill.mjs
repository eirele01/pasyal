/**
 * v2-14-9 diagnostic probe — reproduce the owner's report: the member
 * balance drill-down dialog overflows a phone screen horizontally
 * ("need to scroll to the right to read the other info or click the
 * Record button"). Production build, port 4181, 360px viewport,
 * realistic long names / titles / big amounts. Reports which elements
 * exceed the viewport and where the horizontal scroll lives.
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4181
const BASE = `http://localhost:${PORT}`

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: '00000000-0000-4000-8000-0000000000a1',
  ben: '00000000-0000-4000-8000-0000000000a2',
  carla: '00000000-0000-4000-8000-0000000000a3',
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
    email: 'mock@pasyal.test',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Maximilianus Vásquez' },
    created_at: '2026-01-01T00:00:00Z',
  },
}

const tripRow = { id: TRIP_ID, name: 'Japan Trip', start_date: '2026-03-01', end_date: '2026-03-08', base_currency: 'PHP', owner_id: FAKE_USER_ID, invite_code: 'mockinvitecode1', status: 'active', created_at: '2026-01-01T00:00:00Z' }

const memberRow = (id, name, role, userId) => ({ id, trip_id: TRIP_ID, user_id: userId, display_name: name, role, sharing_enabled: false, joined_at: '2026-01-01T00:00:01Z' })
const members = [
  memberRow(M.ana, 'Maximilianus Dela Cruz Vásquez', 'owner', FAKE_USER_ID),
  memberRow(M.ben, 'Constantinopolitanopolitanus Reyes', 'member', null),
  memberRow(M.carla, 'Archipelago Adventure Traveler', 'member', null),
]

const expenses = [
  {
    id: '00000000-0000-4000-8000-0000000000e11', trip_id: TRIP_ID,
    title: 'Round-trip airport transfer van rental with tolls and gratuity', category: 'lodging',
    expense_date: '2026-03-01', currency: 'PHP', amount_minor: 24000000, fx_rate: '1',
    fx_rate_date: '2026-03-01', fx_source: 'manual', base_amount_minor: 24000000,
    split_type: 'equal', note: null, receipt_path: null, created_by: FAKE_USER_ID,
    created_at: '2026-03-01T12:00:00Z', updated_at: '2026-03-01T12:00:00Z', deleted_at: null,
    expense_payers: [{ id: 'e11p1', expense_id: '00000000-0000-4000-8000-0000000000e11', member_id: M.ana, amount_minor: 24000000 }],
    expense_splits: [M.ben, M.carla, M.ana].map((memberId, i) => ({ id: `e11s${i}`, expense_id: '00000000-0000-4000-8000-0000000000e11', member_id: memberId, owed_base_minor: 8000000, weight_or_percent_or_exact: null })),
  },
  {
    id: '00000000-0000-4000-8000-0000000000e13', trip_id: TRIP_ID,
    title: 'Shinkansen reserved seats and the luggage forwarding service upgrade', category: 'transport',
    expense_date: '2026-03-03', currency: 'PHP', amount_minor: 16000000, fx_rate: '1',
    fx_rate_date: '2026-03-03', fx_source: 'manual', base_amount_minor: 16000000,
    split_type: 'equal', note: null, receipt_path: null, created_by: FAKE_USER_ID,
    created_at: '2026-03-03T12:00:00Z', updated_at: '2026-03-03T12:00:00Z', deleted_at: null,
    expense_payers: [{ id: 'e13p1', expense_id: '00000000-0000-4000-8000-0000000000e13', member_id: M.ana, amount_minor: 16000000 }],
    expense_splits: [M.ben, M.carla, M.ana].map((memberId, i) => ({ id: `e13s${i}`, expense_id: '00000000-0000-4000-8000-0000000000e13', member_id: memberId, owed_base_minor: 5333334, weight_or_percent_or_exact: null })),
  },
]

const settlements = []

const balances = [
  { member_id: M.ana, display_name: 'Maximilianus Dela Cruz Vásquez', role: 'owner', paid_minor: 40000000, owed_minor: 13333334, received_minor: 0, sent_minor: 0, net_minor: 26666666 },
  { member_id: M.ben, display_name: 'Constantinopolitanopolitanus Reyes', role: 'member', paid_minor: 0, owed_minor: 13333334, received_minor: 0, sent_minor: 0, net_minor: -13333334 },
  { member_id: M.carla, display_name: 'Archipelago Adventure Traveler', role: 'member', paid_minor: 0, owed_minor: 13333334, received_minor: 0, sent_minor: 0, net_minor: -13333334 },
]

function makeHandler() {
  return async (route) => {
    const url = route.request().url()
    const method = route.request().method()
    if (url.includes('/auth/v1/token') && method === 'POST') { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) }); return }
    if (url.includes('/auth/v1/user')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession.user) }); return }
    if (url.includes('/rest/v1/trips')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) }); return }
    if (url.includes('/rest/v1/trip_members')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(members) }); return }
    if (url.includes('/rpc/member_balances')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(balances) }); return }
    if (url.includes('/rest/v1/expenses')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(expenses) }); return }
    if (url.includes('/rest/v1/settlements')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settlements) }); return }
    await route.continue()
  }
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(3000)

const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await ctx.newPage()
  await page.route('**/*', makeHandler())
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/trips$/)
  await page.goto(`${BASE}/trips/${TRIP_ID}/balances`)
  await page.getByText('Net balances').waitFor()

  // Open the first member's drill-down ("Members Balance" modal).
  await page.getByRole('button', { name: /Maximilianus Dela Cruz Vásquez/ }).first().click()
  await page.getByRole('dialog').waitFor()
  await sleep(600)

  const report = await page.evaluate(() => {
    const innerW = window.innerWidth
    const out = { innerW, docScrollW: document.documentElement.scrollWidth }
    const dialog = document.querySelector('[role="dialog"]')
    out.dialog = dialog ? { scrollW: dialog.scrollWidth, clientW: dialog.clientWidth } : null
    // Where does the horizontal scroll live? Walk scrollable ancestors.
    const scrollers = []
    for (const el of document.querySelectorAll('*')) {
      if (el.scrollWidth > el.clientWidth + 1) {
        scrollers.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 90),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
        })
      }
    }
    out.scrollers = scrollers
    // Elements sticking out past the right edge, inside the dialog.
    if (dialog) {
      const sticking = []
      for (const el of dialog.querySelectorAll('*')) {
        const r = el.getBoundingClientRect()
        if (r.right > innerW + 1 && r.width > 4) {
          sticking.push({
            el,
            tag: el.tagName.toLowerCase(),
            cls: String(el.className).slice(0, 90),
            right: Math.round(r.right),
            text: (el.textContent || '').trim().slice(0, 40),
          })
        }
      }
      out.sticking = sticking.slice(0, 15)
      // Ancestry of the worst offender: each level's boxes.
      const worst = sticking
        .map((s) => s.el)
        .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0]
      const chain = []
      let el = worst
      while (el && el !== document.body) {
        const r = el.getBoundingClientRect()
        chain.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 70),
          left: Math.round(r.left),
          right: Math.round(r.right),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
        })
        el = el.parentElement
      }
      out.chain = chain
    }
    return out
  })
  console.log(JSON.stringify(report, null, 2))
  await page.screenshot({ path: '/tmp/v219-probe/drill-overflow.png', fullPage: true })
} finally {
  await browser.close()
  server.kill()
}
