/**
 * v2-14-6 visual review — screenshots of the Map page's day filter
 * relabeling (production build, node .output; port 4178):
 *   1. the day filter pills in the normal state (All days, Day 1, Day 2)
 *   2. the post-delete state: only the old Day 2 row (stale day_index 1)
 *      remains — the pill reads Day 1, agreeing with the itinerary page
 *      (the v2-14-5 fix extended to the map), and the lone located stop
 *      renumbers to 2, matching its number in the day view.
 *
 * Run: node scripts/visual-v2146.mjs   (build first)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4178
const BASE = `http://localhost:${PORT}`
const OUT = '/tmp/v2146-shots'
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
    updated_at: '2026-02-01T00:00:00Z',
    updated_by: null,
    updated_by_profile: null,
    ...extra,
  }
}

const mockItems = [
  mockItem('00000000-0000-4000-8000-0000000000i1', D1, 0, {
    title: 'Flight to Puerto Princesa',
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
    if (url.endsWith('.png') && !url.includes('supabase')) {
      // 1×1 transparent tile — no network, no provider burden.
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
          'base64',
        ),
      })
      return
    }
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
  await page.goto(`${BASE}/trips/${TRIP_ID}/map`)
  await page.locator('.pasyal-marker').first().waitFor({ timeout: 15_000 })
  await sleep(700)

  // Normal state: the filter reads "All days, Day 1, Day 2"; three
  // markers numbered 1, 2, 4 (the full itinerary order).
  await page.screenshot({ path: `${OUT}/01-map-normal.png` })
  const pills = page.getByRole('group', { name: 'Filter markers by day' }).getByRole('button')
  console.log('normal-state pills:', await pills.allInnerTexts())
  console.log(
    'normal-state marker numbers:',
    await page.locator('.pasyal-marker').allInnerTexts(),
  )

  // Post-delete state: only the old Day 2 row (stale day_index 1) + its
  // items — the pill reads Day 1 (by position), and the lone located
  // stop renumbers to 2, matching the itinerary page's rows.
  days = [mockDays[1]]
  items = mockItems.filter((i) => i.day_id === D2)
  await page.reload()
  await page.locator('.pasyal-marker').first().waitFor({ timeout: 15_000 })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/02-map-after-delete.png` })
  console.log('post-delete pills:', await pills.allInnerTexts())
  console.log(
    'post-delete marker numbers:',
    await page.locator('.pasyal-marker').allInnerTexts(),
  )
  console.log('screenshots in', OUT)
} finally {
  await browser.close()
  server.kill()
}
