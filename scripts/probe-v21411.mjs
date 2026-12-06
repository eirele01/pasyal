/**
 * v2-14-11 geometry probe — objective overflow + crowding check on the
 * expenses list (390 × 844). Prints:
 *   - document.scrollWidth vs window.innerWidth (horizontal overflow)
 *   - every element whose bounding box crosses the 390 px right edge
 *   - each row's title/clientWidth (truncation pressure) and the chip box
 *
 * Run: node scripts/probe-v21411.mjs   (build first; port 4175)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4175
const BASE = `http://localhost:${PORT}`

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: FAKE_USER_ID,
  ben: '00000000-0000-4000-8000-0000000000a2',
  carla: '00000000-0000-4000-8000-0000000000a3',
  dan: '00000000-0000-4000-8000-0000000000a4',
  ella: '00000000-0000-4000-8000-0000000000a5',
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
    user_metadata: { display_name: 'Ana Traveler' },
    created_at: '2026-01-01T00:00:00Z',
  },
}
const tripRow = {
  id: TRIP_ID,
  name: 'Japan with friends',
  start_date: '2026-11-11',
  end_date: '2026-11-17',
  base_currency: 'PHP',
  owner_id: FAKE_USER_ID,
  invite_code: 'mockinvitecode1',
  status: 'active',
  created_at: '2026-11-01T00:00:00Z',
}
const member = (id, name, role) => ({
  id,
  trip_id: TRIP_ID,
  user_id: role === 'owner' ? FAKE_USER_ID : null,
  display_name: name,
  role,
  sharing_enabled: false,
  joined_at: '2026-01-01T00:00:01Z',
})
const members = [
  member(M.ana, 'Ana', 'owner'),
  member(M.ben, 'Ben', 'member'),
  member(M.carla, 'Carla', 'member'),
  member(M.dan, 'Dan', 'member'),
  member(M.ella, 'Ella', 'guest'),
]
const expense = (id, title, category, date, payer, total, perShare, sharers) => ({
  id,
  trip_id: TRIP_ID,
  title,
  category,
  expense_date: date,
  currency: 'PHP',
  amount_minor: total,
  fx_rate: '1',
  fx_rate_date: date,
  fx_source: 'manual',
  base_amount_minor: total,
  split_type: 'equal',
  note: null,
  receipt_path: null,
  created_by: FAKE_USER_ID,
  created_at: `${date}T12:00:00Z`,
  updated_at: `${date}T12:00:00Z`,
  deleted_at: null,
  expense_payers: [{ id: `${id}p`, expense_id: id, member_id: payer, amount_minor: total }],
  expense_splits: sharers.map((m, i) => ({
    id: `${id}s${i}`,
    expense_id: id,
    member_id: m,
    owed_base_minor: perShare,
    weight_or_percent_or_exact: null,
  })),
})
const expenses = [
  expense('00000000-0000-4000-8000-0000000000e11', 'Tokyo hotel', 'lodging', '2026-11-11', M.ana, 2400000, 480000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  expense('00000000-0000-4000-8000-0000000000e12', 'Shinjuku dinner', 'food', '2026-11-12', M.ben, 600000, 150000, [M.ana, M.ben, M.carla, M.dan]),
  expense('00000000-0000-4000-8000-0000000000e13', 'Train to Kyoto', 'transport', '2026-11-13', M.carla, 1600000, 320000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  expense('00000000-0000-4000-8000-0000000000e14', 'Airport taxi', 'transport', '2026-11-14', M.dan, 250000, 50000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
]
const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function mockSupabase(route) {
  const url = route.request().url()
  if (url.includes('/auth/v1/token')) return route.fulfill(json(fakeSession))
  if (url.includes('/rpc/member_balances')) return route.fulfill(json([]))
  if (url.includes('/rpc/my_trip_balances')) return route.fulfill(json([]))
  if (url.includes('/rest/v1/currencies')) {
    return route.fulfill(json([{ code: 'PHP', name: 'Philippine peso', minor_unit_exponent: 2, enabled_for_trips: true }]))
  }
  if (url.includes('/rest/v1/trips?')) return route.fulfill(json([tripRow]))
  if (url.includes('/rest/v1/trip_members')) return route.fulfill(json(members))
  if (url.includes('/rest/v1/expenses')) return route.fulfill(json(expenses))
  if (url.includes('/rest/v1/settlements')) return route.fulfill(json([]))
  if (url.includes('/rest/v1/')) return route.fulfill(json([]))
  return route.continue()
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(1500)

const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.route('**/*', mockSupabase)
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('button', { name: 'Open account menu' }).waitFor({ state: 'visible' })
  await page.goto(`${BASE}/trips/${TRIP_ID}/expenses`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)

  const report = await page.evaluate(() => {
    const vw = window.innerWidth
    const overflowEls = []
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && (r.right > vw + 0.5 || r.left < -0.5)) {
        overflowEls.push({
          tag: el.tagName,
          text: (el.textContent ?? '').trim().slice(0, 30),
          left: +r.left.toFixed(1),
          right: +r.right.toFixed(1),
        })
      }
    }
    const rows = []
    // Ancestor chain of the first chip — which element is wider than the
    // viewport, i.e. where the blowout lives.
    const chain = []
    const firstChip = document.querySelector('a[href*="/balances?expense="]')
    if (firstChip) {
      let el = firstChip
      for (let i = 0; i < 8 && el; i++) {
        const r = el.getBoundingClientRect()
        chain.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 60),
          w: +r.width.toFixed(1),
          right: +r.right.toFixed(1),
        })
        el = el.parentElement
      }
    }
    for (const link of document.querySelectorAll('a[href*="/trips/"][href*="/expenses/"]')) {
      if (link.closest('[data-testid="pending-expense-card"]')) continue
      const title = link.querySelector('p')
      const chip = link.parentElement.querySelector('a[href*="/balances?expense="]')
      rows.push({
        title: (title?.textContent ?? '').slice(0, 30),
        titleW: title ? +title.getBoundingClientRect().width.toFixed(1) : null,
        titleScrolls: title ? title.scrollWidth > title.clientWidth : null,
        chip: chip
          ? {
              text: (chip.textContent ?? '').trim(),
              left: +chip.getBoundingClientRect().left.toFixed(1),
              right: +chip.getBoundingClientRect().right.toFixed(1),
              w: +chip.getBoundingClientRect().width.toFixed(1),
            }
          : null,
      })
    }
    return {
      innerW: vw,
      scrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
      overflowCount: overflowEls.length,
      overflowEls: overflowEls.slice(0, 8),
      chain,
      rows,
    }
  })
  console.log(JSON.stringify(report, null, 2))
  await context.close()
} finally {
  await browser.close()
  server.kill()
}
// appended: ancestor width chain of the first chip
