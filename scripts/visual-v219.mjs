/**
 * v2-14-9 visual review (production build, node .output; port 4182):
 *   A. Itinerary — "Open booking" and "Open in Maps" must share ONE row
 *      on real phone widths, worst cases included: a 360 px viewport AND
 *      a 320 px viewport, with a long title and a long "edited by" name
 *      in the same card (the pills are measured: same top edge, both
 *      inside the viewport).
 *   B. Balances — the member drill-down modal ("X's balance", the
 *      owner's "Members Balance" table) must fit a 360 px screen with NO
 *      horizontal scroll: long names, long expense titles and big
 *      amounts; the Record buttons fully visible. The page behind it is
 *      measured too, plus the record dialog's "What's it for?" dropdown
 *      with the same long titles.
 *
 * Run: node scripts/visual-v219.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4182
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v219-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const D1 = '00000000-0000-4000-8000-0000000000d1'
const D2 = '00000000-0000-4000-8000-0000000000d2'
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

// ── Itinerary mocks: one card carries BOTH pills + a long title + a
// long editor name — the v2-14-5 wrap reproducer.
const itineraryDays = [
  { id: D1, trip_id: TRIP_ID, day_index: 0, date: '2026-03-01', title: null },
  { id: D2, trip_id: TRIP_ID, day_index: 1, date: '2026-03-02', title: null },
]
function mockItem(id, dayId, sortOrder, extra) {
  return {
    id, trip_id: TRIP_ID, day_id: dayId, sort_order: sortOrder,
    title: '', description: null, start_time: null, end_time: null,
    place_name: null, address: null, lat: null, lng: null,
    external_url: null, category: null, created_by: FAKE_USER_ID,
    created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-01T00:00:00Z',
    updated_by: null, updated_by_profile: null, ...extra,
  }
}
const itineraryItems = [
  mockItem('00000000-0000-4000-8000-0000000000i1', D1, 0, {
    title: 'Island hopping Tour A with the Bacuit Bay sunset dinner extension',
    place_name: 'Bacuit Bay',
    lat: 11.1936, lng: 119.3903,
    category: 'activity',
    external_url: 'https://booking.example/tour-a',
    updated_by: '00000000-0000-4000-8000-0000000000e9',
    updated_by_profile: { display_name: 'Constantinopolitanopolitanus Reyes' },
  }),
  mockItem('00000000-0000-4000-8000-0000000000i2', D1, 1, {
    title: 'Flight to Puerto Princesa',
    place_name: 'Puerto Princesa Airport',
    lat: 9.7425, lng: 118.7588,
    category: 'transport',
    external_url: 'https://booking.example/flight',
  }),
]

// ── Balances mocks: long names / long titles / big amounts — the
// grid-blowout reproducer.
const members = [
  { id: M.ana, trip_id: TRIP_ID, user_id: FAKE_USER_ID, display_name: 'Maximilianus Dela Cruz Vásquez', role: 'owner', sharing_enabled: false, joined_at: '2026-01-01T00:00:01Z' },
  { id: M.ben, trip_id: TRIP_ID, user_id: null, display_name: 'Constantinopolitanopolitanus Reyes', role: 'member', sharing_enabled: false, joined_at: '2026-01-01T00:00:02Z' },
  { id: M.carla, trip_id: TRIP_ID, user_id: null, display_name: 'Archipelago Adventure Traveler', role: 'member', sharing_enabled: false, joined_at: '2026-01-01T00:00:03Z' },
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
    if (url.includes('/rest/v1/itinerary_days')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(itineraryDays) }); return }
    if (url.includes('/rest/v1/itinerary_items')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(itineraryItems) }); return }
    if (url.includes('/rest/v1/trips')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([tripRow]) }); return }
    if (url.includes('/rest/v1/trip_members')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(members) }); return }
    if (url.includes('/rpc/member_balances')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(balances) }); return }
    if (url.includes('/rest/v1/expenses')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(expenses) }); return }
    if (url.includes('/rest/v1/settlements')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settlements) }); return }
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
  // ═══ A · Itinerary — pills in ONE row, at 360 and 320 ════════════════
  for (const width of [360, 320]) {
    const ctx = await browser.newContext({ viewport: { width, height: 740 } })
    const page = await ctx.newPage()
    await signIn(page)
    await page.goto(`${BASE}/trips/${TRIP_ID}/itinerary`)
    await page.getByText('Island hopping Tour A', { exact: false }).first().waitFor()

    const booking = page.getByRole('link', { name: 'Open booking' }).first()
    const maps = page.getByRole('link', { name: 'Open in Maps' }).first()
    await booking.waitFor()
    await maps.waitFor()
    const bb = (await booking.boundingBox())
    const mb = (await maps.boundingBox())
    const sameRow = bb && mb && Math.abs(bb.y - mb.y) < 2
    const inside = bb && mb && bb.x + bb.width <= width && mb.x + mb.width <= width
    console.log(`A/${width}px pills: sameRow=${sameRow} bookingRight=${bb ? Math.round(bb.x + bb.width) : '?'} mapsRight=${mb ? Math.round(mb.x + mb.width) : '?'} viewport=${width}`)
    if (!sameRow || !inside) failures.push(`itinerary pills @${width}px: sameRow=${sameRow} inside=${inside}`)
    await page.screenshot({ path: `${OUT}/A-itinerary-${width}px.png`, fullPage: true })
    await ctx.close()
  }

  // ═══ B · Balances drill modal + record dialog, at 360 ═══════════════
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await ctx.newPage()
  await signIn(page)
  await page.goto(`${BASE}/trips/${TRIP_ID}/balances`)
  await page.getByText('Net balances').waitFor()

  // Drill-down ("Members Balance" modal): no horizontal scroll anywhere,
  // every Record button fully on-screen.
  await page.getByRole('button', { name: /Maximilianus Dela Cruz Vásquez/ }).first().click()
  await page.getByRole('dialog').waitFor()
  await sleep(500)
  const drill = await page.evaluate(() => {
    const innerW = window.innerWidth
    const doc = { docScrollW: document.documentElement.scrollWidth, innerW }
    const dialog = document.querySelector('[role="dialog"]')
    const bad = []
    if (dialog) {
      for (const el of dialog.querySelectorAll('button, a')) {
        const r = el.getBoundingClientRect()
        if (r.right > innerW + 1) bad.push(`${el.textContent.trim()}@${Math.round(r.right)}`)
      }
    }
    return { ...doc, bad, dialogScrollW: dialog?.scrollWidth, dialogClientW: dialog?.clientWidth }
  })
  console.log('B/drill:', JSON.stringify(drill))
  if (drill.docScrollW !== drill.innerW || drill.bad.length || drill.dialogScrollW !== drill.dialogClientW) {
    failures.push(`drill: ${JSON.stringify(drill)}`)
  }
  await page.screenshot({ path: `${OUT}/B-drill-360px.png`, fullPage: true })

  // Record dialog + the "What's it for?" picker with the long titles.
  await page.keyboard.press('Escape')
  await sleep(300)
  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Constantinopolitanopolitanus Reyes' })
  await page.getByLabel('To').selectOption({ label: 'Maximilianus Dela Cruz Vásquez' })
  await sleep(300)
  await page.getByTestId('expense-multi').click()
  await sleep(300)
  const record = await page.evaluate(() => {
    const innerW = window.innerWidth
    const dialog = document.querySelector('[role="dialog"]')
    const bad = []
    if (dialog) {
      for (const el of dialog.querySelectorAll('button, a, input, select')) {
        const r = el.getBoundingClientRect()
        if (r.right > innerW + 1) bad.push(`${(el.textContent || '').trim().slice(0, 30)}@${Math.round(r.right)}`)
      }
    }
    return {
      docScrollW: document.documentElement.scrollWidth, innerW,
      dialogScrollW: dialog?.scrollWidth, dialogClientW: dialog?.clientWidth, bad,
    }
  })
  console.log('B/record:', JSON.stringify(record))
  if (record.docScrollW !== record.innerW || record.bad.length || record.dialogScrollW !== record.dialogClientW) {
    failures.push(`record: ${JSON.stringify(record)}`)
  }
  await page.screenshot({ path: `${OUT}/C-record-picker-360px.png`, fullPage: true })
  await ctx.close()

  console.log(failures.length ? `FAILURES:\n${failures.join('\n')}` : 'ALL VISUAL CHECKS PASSED')
} finally {
  await browser.close()
  server.kill()
}
console.log(`shots → ${OUT}`)
