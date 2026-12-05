/**
 * v2-14-5 visual review — screenshots of the Itinerary page's five owner
 * fixes (production build, node .output; port 4177):
 *   1. day labels by position (post-delete state shown too)
 *   2. item numbers in full itinerary order
 *   3. line icons everywhere (category/ticket/map/clock/pin/pencil/trash)
 *   4. "Open booking" + "Open in Maps" in one row
 *   5. the add-item dialog without a Day select
 *
 * Run: node scripts/visual-v2145.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4177
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v2145-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const D1 = '00000000-0000-4000-8000-0000000000d1'
const D2 = '00000000-0000-4000-8000-0000000000d2'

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
  name: 'Palawan Trip',
  start_date: '2026-03-01',
  end_date: '2026-03-02',
  base_currency: 'PHP',
  owner_id: FAKE_USER_ID,
  invite_code: 'mockinvitecode1',
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
}

const members = [
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    trip_id: TRIP_ID,
    user_id: FAKE_USER_ID,
    display_name: 'Ana',
    role: 'owner',
    sharing_enabled: false,
    joined_at: '2026-01-01T00:00:01Z',
  },
]

const mockDays = [
  { id: D1, trip_id: TRIP_ID, day_index: 0, date: '2026-03-01', title: null },
  { id: D2, trip_id: TRIP_ID, day_index: 1, date: '2026-03-02', title: null },
]

function mockItem(id, dayId, sortOrder, extra) {
  return {
    id,
    trip_id: TRIP_ID,
    day_id: dayId,
    sort_order: sortOrder,
    title: '',
    description: null,
    start_time: null,
    end_time: null,
    place_name: null,
    address: null,
    lat: null,
    lng: null,
    external_url: null,
    category: null,
    created_by: FAKE_USER_ID,
    created_at: '2026-02-01T00:00:00Z',
    updated_by: '00000000-0000-4000-8000-0000000000e9',
    updated_at: '2026-02-01T00:00:00Z',
    updated_by_profile: null,
    ...extra,
  }
}

const mockItems = [
  mockItem('00000000-0000-4000-8000-0000000000i1', D1, 0, {
    title: 'Flight to Puerto Princesa',
    description: 'PPS → El Nido van',
    start_time: '09:00',
    end_time: '14:00',
    place_name: 'Puerto Princesa Airport',
    lat: 9.7425,
    lng: 118.7588,
    category: 'transport',
  }),
  mockItem('00000000-0000-4000-8000-0000000000i2', D1, 1, {
    title: 'Island hopping Tour A',
    place_name: 'Bacuit Bay',
    lat: 11.1936,
    lng: 119.3903,
    category: 'activity',
    external_url: 'https://booking.example/tour-a',
    updated_by_profile: { display_name: 'Ben Editor' },
  }),
  mockItem('00000000-0000-4000-8000-0000000000i3', D2, 0, {
    title: 'Beach chill (no spot)',
  }),
  mockItem('00000000-0000-4000-8000-0000000000i4', D2, 1, {
    title: 'Nacpan beach day',
    place_name: 'Nacpan Beach',
    lat: 11.3203,
    lng: 119.3947,
    category: 'beach',
  }),
]

let days = mockDays
let items = mockItems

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
    if (url.includes('/rest/v1/itinerary_days')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(days) })
      return
    }
    if (url.includes('/rest/v1/itinerary_items')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(items) })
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
  await page.goto(`${BASE}/trips/${TRIP_ID}/itinerary`)
  await page.getByRole('heading', { name: 'Day 1' }).waitFor()
  await sleep(700)

  // Full page: two day cards, line icons, ordered numbers, one-row pills.
  await page.screenshot({ path: `${OUT}/01-itinerary-full.png`, fullPage: true })
  console.log('day headings:', await page.getByRole('heading', { name: /Day/ }).allInnerTexts())
  console.log(
    'item numbers:',
    await page.locator('[data-testid="item-number"]').allInnerTexts(),
  )

  // Close-up of a card with both pills in one row.
  const hopping = page.locator('[data-item-title="Island hopping Tour A"]')
  await hopping.screenshot({ path: `${OUT}/02-item-card.png` })
  const pillRow = hopping.locator('a', { hasText: 'Open booking' }).locator('xpath=..')
  const box = await pillRow.boundingBox()
  console.log('booking+maps row height (one line if ~28-32px):', Math.round(box?.height ?? -1))

  // The add-item dialog — no Day select.
  await page.getByRole('button', { name: '+ Add item' }).first().click()
  await page.getByRole('dialog').waitFor()
  await sleep(300)
  await page.screenshot({ path: `${OUT}/03-add-dialog.png` })
  console.log('day-field count in dialog:', await page.getByRole('dialog').locator('#item-day').count())

  // Post-delete state: only the old Day 2 row (stale day_index 1) + its
  // items — the label reads Day 1, items renumber 1-2.
  days = [mockDays[1]]
  items = mockItems.filter((i) => i.day_id === D2)
  await page.reload()
  await page.getByRole('heading', { name: 'Day 1' }).waitFor()
  await sleep(500)
  await page.screenshot({ path: `${OUT}/04-after-delete.png`, fullPage: true })
  console.log('post-delete headings:', await page.getByRole('heading', { name: /Day/ }).allInnerTexts())
  console.log('post-delete numbers:', await page.locator('[data-testid="item-number"]').allInnerTexts())
  console.log('screenshots in', OUT)
} finally {
  await browser.close()
  server.kill()
}
