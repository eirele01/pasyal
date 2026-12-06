/**
 * v2-14-11 visual review — the two Expenses-page polish items:
 *   A. the per-row "Record payment" action on the expenses list
 *   B. the "Pay your share" / "Edit" / "Delete" pill row on the expense
 *      detail page (height parity)
 *
 * Production build (node .output; port 4174). Signs in as ANA (owner) on
 * the §6.6-style dataset: Ana owes a share of the dinner (Ben paid), the
 * train (Carla paid) and the taxi (Dan paid) → three actionable rows; the
 * hotel she paid herself → no action. Light + dark, 390 × 844.
 *
 * Beyond the screenshots it prints objective geometry: every pill's
 * bounding box on the detail header (heights must match) and the action
 * chip's box on the list (width must stay compact).
 *
 * Run: node scripts/visual-v21411.mjs   (build first)
 * OUT_DIR=/tmp/v21411-shots/before|after to separate passes.
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4174
const BASE = `http://localhost:${PORT}`
const OUT = process.env.OUT_DIR ?? '/tmp/v21411-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: FAKE_USER_ID,
  ben: '00000000-0000-4000-8000-0000000000a2',
  carla: '00000000-0000-4000-8000-0000000000a3',
  dan: '00000000-0000-4000-8000-0000000000a4',
  ella: '00000000-0000-4000-8000-0000000000a5',
}
const E12 = '00000000-0000-4000-8000-0000000000e12' // Shinjuku dinner (Ben paid)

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
  expense(E12, 'Shinjuku dinner', 'food', '2026-11-12', M.ben, 600000, 150000, [M.ana, M.ben, M.carla, M.dan]),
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
  if (url.includes('/rest/v1/expenses')) {
    // PostgREST semantics: honour the id filter so the detail page's
    // .maybeSingle() finds exactly one row.
    let rows = expenses
    const idFilter = url.match(/[?&]id=eq\.([^&]+)/)
    if (idFilter) rows = rows.filter((e) => e.id === idFilter[1])
    return route.fulfill(json(rows))
  }
  if (url.includes('/rest/v1/settlements')) return route.fulfill(json([]))
  if (url.includes('/rest/v1/activity_log')) return route.fulfill(json([]))
  if (url.includes('/rest/v1/')) return route.fulfill(json([]))
  return route.continue()
}

async function signIn(page) {
  await page.route('**/*', mockSupabase)
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByRole('button', { name: 'Open account menu' }).waitFor({ state: 'visible' })
}

/** Print the geometry of the action elements on the current page. */
async function reportGeometry(page, label) {
  const boxes = await page.evaluate(() => {
    const pick = (el) => {
      const r = el.getBoundingClientRect()
      return { text: (el.textContent ?? '').trim().slice(0, 24), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }
    }
    // Detail header pills (Fix 2): buttons/links in the header action row.
    const header = document.querySelector('main div.flex.flex-wrap.items-center.gap-2') ?? document.body
    const pills = Array.from(header.querySelectorAll('button, a')).filter(
      (el) => /pay your share|edit|delete|record payment/i.test(el.textContent ?? ''),
    )
    // List action chips (Fix 1): anchors to the prefilled record dialog.
    const chips = Array.from(document.querySelectorAll('a[href*="/balances?expense="]'))
    return { pills: pills.map(pick), chips: chips.map(pick) }
  })
  console.log(`[geometry:${label}] pills=${JSON.stringify(boxes.pills)}`)
  console.log(`[geometry:${label}] chips=${JSON.stringify(boxes.chips)}`)
}

async function run() {
  const server = spawn('node', ['.output/server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
    stdio: 'ignore',
  })
  await sleep(1500)

  const browser = await chromium.launch()
  try {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        colorScheme: scheme,
        deviceScaleFactor: 1,
      })
      const page = await context.newPage()
      await signIn(page)
      const prefix = scheme === 'dark' ? '1' : '0'

      // A — the expenses list with three actionable rows.
      await page.goto(`${BASE}/trips/${TRIP_ID}/expenses`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(500)
      await reportGeometry(page, `list-${scheme}`)
      await page.screenshot({ path: `${OUT}/${prefix}1-expenses-list.png` })

      // B — the expense detail header (Pay your share + Edit + Delete).
      await page.goto(`${BASE}/trips/${TRIP_ID}/expenses/${E12}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(500)
      await reportGeometry(page, `detail-${scheme}`)
      await page.screenshot({ path: `${OUT}/${prefix}2-expense-detail.png` })

      await context.close()
    }
  } finally {
    await browser.close()
    server.kill()
  }
  console.log(`shots → ${OUT}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
