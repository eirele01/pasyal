/**
 * v2-14-3 visual review — screenshots of the reworked Balances page
 * (production build, node .output): the removed Settle-up card, the
 * always-rendered Payments card with the generic entry, the drill-down
 * with whole-pair attribution, and the From lock for a non-owner.
 *
 * Run: node scripts/visual-v2143.mjs   (build first; port 4175)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4175
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v2143-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: '00000000-0000-4000-8000-0000000000a1',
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
  name: 'Japan Trip',
  start_date: '2026-03-01',
  end_date: '2026-03-08',
  base_currency: 'PHP',
  owner_id: FAKE_USER_ID,
  invite_code: 'mockinvitecode1',
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
}

const memberRow = (id, name, role, userId, joined) => ({
  id,
  trip_id: TRIP_ID,
  user_id: userId,
  display_name: name,
  role,
  sharing_enabled: false,
  joined_at: joined,
})

// Owner viewer: Ana is the owner. Non-owner viewer variant swaps Ana/Ben ids.
const membersOwner = [
  memberRow(M.ana, 'Ana', 'owner', FAKE_USER_ID, '2026-01-01T00:00:01Z'),
  memberRow(M.ben, 'Ben', 'member', null, '2026-01-01T00:00:02Z'),
  memberRow(M.carla, 'Carla', 'member', null, '2026-01-01T00:00:03Z'),
  memberRow(M.dan, 'Dan', 'member', null, '2026-01-01T00:00:04Z'),
  memberRow(M.ella, 'Ella', 'member', null, '2026-01-01T00:00:05Z'),
]
const membersNonOwner = membersOwner.map((m) =>
  m.id === M.ana
    ? { ...m, user_id: '00000000-0000-4000-8000-0000000000ff' }
    : m.id === M.ben
      ? { ...m, user_id: FAKE_USER_ID, role: 'member' }
      : m,
)

// §6.6 four expenses (full dataset, like pages.spec.ts).
const datasetExpense = (id, title, category, date, payer, payerAmount, splitMembers) => ({
  id,
  trip_id: TRIP_ID,
  title,
  category,
  expense_date: date,
  currency: 'PHP',
  amount_minor: payerAmount,
  fx_rate: '1',
  fx_rate_date: date,
  fx_source: 'manual',
  base_amount_minor: payerAmount,
  split_type: 'equal',
  note: null,
  receipt_path: null,
  created_by: FAKE_USER_ID,
  created_at: `${date}T12:00:00Z`,
  updated_at: `${date}T12:00:00Z`,
  deleted_at: null,
  expense_payers: [
    { id: `${id}p1`, expense_id: id, member_id: payer, amount_minor: payerAmount },
  ],
  expense_splits: splitMembers.map((memberId, i) => ({
    id: `${id}s${i}`,
    expense_id: id,
    member_id: memberId,
    owed_base_minor: Math.floor(payerAmount / splitMembers.length),
    weight_or_percent_or_exact: null,
  })),
})

const expenses = [
  datasetExpense('00000000-0000-4000-8000-0000000000e11', 'Tokyo hotel', 'lodging', '2026-03-01', M.ana, 2400000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  datasetExpense('00000000-0000-4000-8000-0000000000e12', 'Shinjuku dinner', 'food', '2026-03-02', M.ben, 600000, [M.ana, M.ben, M.carla, M.dan]),
  datasetExpense('00000000-0000-4000-8000-0000000000e13', 'Train to Kyoto', 'transport', '2026-03-03', M.carla, 1600000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  datasetExpense('00000000-0000-4000-8000-0000000000e14', 'Airport taxi', 'transport', '2026-03-04', M.dan, 250000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
]

// Ella's two GENERAL payments: 2,400 to Ana (half the hotel), 500 to Dan
// (the taxi, full coverage) — the exact flows the removed card created.
const settlements = [
  { id: '00000000-0000-4000-8000-0000000000c1', trip_id: TRIP_ID, from_member_id: M.ella, to_member_id: M.ana, amount_base_minor: 240000, status: 'confirmed', created_at: '2026-03-05T00:00:00Z', confirmed_at: '2026-03-05T01:00:00Z', expense_id: null, note: 'GCash' },
  { id: '00000000-0000-4000-8000-0000000000c2', trip_id: TRIP_ID, from_member_id: M.ella, to_member_id: M.dan, amount_base_minor: 50000, status: 'recorded', created_at: '2026-03-05T00:00:00Z', confirmed_at: null, expense_id: null, note: null },
]

// Nets for display purposes (RPC shape; the page also loads expenses +
// settlements and computes pairwise client-side).
const balances = [
  { member_id: M.ana, display_name: 'Ana', role: 'owner', paid_minor: 2400000, owed_minor: 1000000, received_minor: 240000, sent_minor: 0, net_minor: 1400000 },
  { member_id: M.ben, display_name: 'Ben', role: 'member', paid_minor: 600000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: -400000 },
  { member_id: M.carla, display_name: 'Carla', role: 'member', paid_minor: 1600000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: 600000 },
  { member_id: M.dan, display_name: 'Dan', role: 'member', paid_minor: 250000, owed_minor: 1000000, received_minor: 50000, sent_minor: 0, net_minor: -750000 },
  { member_id: M.ella, display_name: 'Ella', role: 'member', paid_minor: 0, owed_minor: 1000000, received_minor: 0, sent_minor: 290000, net_minor: -850000 },
]

function makeHandler(members) {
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
    if (url.includes('/rest/v1/trips') && url.includes(`id=eq.${TRIP_ID}`)) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) })
      return
    }
    if (url.includes('/rest/v1/trips')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) })
      return
    }
    if (url.includes('/rest/v1/trip_members')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(members) })
      return
    }
    if (url.includes('/rpc/member_balances')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(balances) })
      return
    }
    if (url.includes('/rest/v1/expenses')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(expenses) })
      return
    }
    if (url.includes('/rest/v1/settlements')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settlements) })
      return
    }
    await route.continue()
  }
}

async function signIn(page, handler) {
  await page.route('**/*', handler)
  await page.goto(`${BASE}/auth/signin`)
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/\/trips$/)
  await page.unroute('**/*')
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(1500)

const browser = await chromium.launch()
try {
  // ── Owner pass ──────────────────────────────────────────────────────
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await signIn(page, makeHandler(membersOwner))
  await page.route('**/*', makeHandler(membersOwner))
  await page.goto(`${BASE}/trips/${TRIP_ID}/balances`)
  await page.getByText('Net balances').waitFor()
  await sleep(600)

  const settleUpGone = await page.getByText('The fewest practical payments', { exact: false }).count() === 0
  const paymentsVisible = await page.getByText('Payments').first().isVisible()
  const recordEntry = await page.getByRole('button', { name: 'Record a payment' }).count()
  const historyRow = await page.getByText('GCash').count()
  await page.screenshot({ path: `${OUT}/01-balances-owner.png`, fullPage: true })
  console.log(`owner: settle-up card gone=${settleUpGone} payments card=${paymentsVisible} record entry=${recordEntry} history rows=${historyRow}`)

  // Drill Ella — attribution: Ana row ₱2,400 with hotel line, Dan gone.
  await page.getByRole('button', { name: 'Ella' }).click()
  await page.getByText('Who Ella owes').waitFor()
  const modalText = await page.getByRole('dialog').innerText()
  await page.screenshot({ path: `${OUT}/02-drill-ella.png` })
  console.log('drill Ella has 2,400 row:', modalText.includes('2,400'), '| hotel line 2,400:', /Tokyo hotel[\s\S]*2,400/.test(modalText), '| Dan row absent:', !/Who Ella owes[\s\S]*Dan/.test(modalText.split('Who owes Ella')[0]))
  await page.keyboard.press('Escape')

  // ── Non-owner pass (Ben) ────────────────────────────────────────────
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page2 = await ctx2.newPage()
  await signIn(page2, makeHandler(membersNonOwner))
  await page2.route('**/*', makeHandler(membersNonOwner))
  await page2.goto(`${BASE}/trips/${TRIP_ID}/balances`)
  await page2.getByText('Net balances').waitFor()
  await sleep(600)

  await page2.getByRole('button', { name: 'Ben' }).click()
  await page2.getByText('Who Ben owes').waitFor()
  await page2.getByRole('dialog').innerText()
  const benButtons = await page2.getByRole('dialog').getByRole('button', { name: 'Record', exact: true }).count()
  await page2.screenshot({ path: `${OUT}/03-drill-ben-nonowner.png` })
  console.log('non-owner Ben modal Record buttons (own rows only):', benButtons)
  await page2.keyboard.press('Escape')

  await page2.getByRole('button', { name: 'Record a payment' }).click()
  await page2.getByLabel('Amount', { exact: true }).waitFor()
  const fromDisabled = await page2.getByLabel('From').isDisabled()
  const fromValue = await page2.getByLabel('From').inputValue()
  await page2.screenshot({ path: `${OUT}/04-record-dialog-nonowner.png` })
  console.log('non-owner record dialog: From disabled=', fromDisabled, 'value=', fromValue)
  console.log('screenshots in', OUT)
} finally {
  await browser.close()
  server.kill()
}
