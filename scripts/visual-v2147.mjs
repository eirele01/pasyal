/**
 * v2-14-7 visual review — screenshots of the Record-a-payment dialog's
 * new INLINE "What's it for?" validation (production build, node .output;
 * port 4179):
 *   1. a pair with expenses outstanding, nothing selected, amount filled
 *      → submit is refused with the inline message INSIDE the dialog
 *   2. a pair with nothing outstanding → the same inline refusal (the
 *      old "general payment" escape hatch is gone — that payment was
 *      what minted the phantom owes/owed records)
 *   3. the dropdown's empty state copy
 *
 * Run: node scripts/visual-v2147.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4179
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v2147-shots'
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

// Owner viewer: Ana (the owner).
const members = [
  memberRow(M.ana, 'Ana', 'owner', FAKE_USER_ID, '2026-01-01T00:00:01Z'),
  memberRow(M.ben, 'Ben', 'member', null, '2026-01-01T00:00:02Z'),
  memberRow(M.carla, 'Carla', 'member', null, '2026-01-01T00:00:03Z'),
  memberRow(M.dan, 'Dan', 'member', null, '2026-01-01T00:00:04Z'),
  memberRow(M.ella, 'Ella', 'member', null, '2026-01-01T00:00:05Z'),
]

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
  datasetExpense('00000000-0000-4000-8000-0000000000e13', 'Train to Kyoto', 'transport', '2026-03-03', M.ana, 1600000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
]

const settlements = []

const balances = [
  { member_id: M.ana, display_name: 'Ana', role: 'owner', paid_minor: 4000000, owed_minor: 1600000, received_minor: 0, sent_minor: 0, net_minor: 2400000 },
  { member_id: M.ben, display_name: 'Ben', role: 'member', paid_minor: 0, owed_minor: 1600000, received_minor: 0, sent_minor: 0, net_minor: -1600000 },
  { member_id: M.carla, display_name: 'Carla', role: 'member', paid_minor: 0, owed_minor: 1600000, received_minor: 0, sent_minor: 0, net_minor: -1600000 },
  { member_id: M.dan, display_name: 'Dan', role: 'member', paid_minor: 0, owed_minor: 1600000, received_minor: 0, sent_minor: 0, net_minor: -1600000 },
  { member_id: M.ella, display_name: 'Ella', role: 'member', paid_minor: 0, owed_minor: 1600000, received_minor: 0, sent_minor: 0, net_minor: -1600000 },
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

async function signIn(page) {
  await page.route('**/*', makeHandler())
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
await sleep(3000)

const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await signIn(page)
  await page.route('**/*', makeHandler())
  await page.goto(`${BASE}/trips/${TRIP_ID}/balances`)
  await page.getByText('Net balances').waitFor()
  await sleep(600)

  // 1 — a pair WITH expenses outstanding, nothing selected: the submit is
  // refused inline inside the dialog.
  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ben' })
  await page.getByLabel('To').selectOption({ label: 'Ana' })
  await sleep(200)
  await page.getByLabel('Amount', { exact: true }).fill('8000')
  await page.getByRole('button', { name: 'Record payment' }).click()
  await page.getByTestId('record-error').waitFor()
  await sleep(300)
  await page.screenshot({ path: `${OUT}/01-required-refusal.png` })
  console.log('inline error (options case):', await page.getByTestId('record-error').innerText())
  await page.getByRole('button', { name: 'Cancel' }).click()
  await sleep(300)

  // 2 — a pair with NOTHING outstanding: the old escape hatch — the same
  // submit is refused too, inline.
  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ben' })
  await page.getByLabel('To').selectOption({ label: 'Ella' })
  await sleep(200)
  console.log('no-debt trigger label:', await page.getByTestId('expense-multi').innerText())
  await page.getByLabel('Amount', { exact: true }).fill('100')
  await page.getByRole('button', { name: 'Record payment' }).click()
  await page.getByTestId('record-error').waitFor()
  await sleep(300)
  await page.screenshot({ path: `${OUT}/02-nothing-outstanding-refusal.png` })
  console.log('inline error (empty pair):', await page.getByTestId('record-error').innerText())

  // 3 — the dropdown's empty state copy.
  await page.getByTestId('expense-multi').click()
  await sleep(300)
  await page.screenshot({ path: `${OUT}/03-empty-dropdown.png` })
  console.log('empty panel copy:', await page.getByTestId('expense-multi-panel').innerText())
  console.log('screenshots in', OUT)
} finally {
  await browser.close()
  server.kill()
}
