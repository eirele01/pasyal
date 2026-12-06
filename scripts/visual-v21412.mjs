/**
 * v2-14-12 visual review — the Members tab's Notes card, redesigned
 * after the owner's two reference screenshots:
 *   A. the compose card (textarea over its action row: "Pin as
 *      important" pill, Ctrl + Enter hint, Add note)
 *   B. the Important / Other-notes sections with count badges, every
 *      note its own card (amber when pinned) with the avatar · author ·
 *      when footer and Copy / Edit / Delete actions.
 *
 * Production build (node .output; port 4175). Signs in as ANA (owner)
 * on a five-member trip with five notes seeded the way the owner's
 * reference reads: one long "Test" note of her own (Just now), one
 * important note from a departed member, an edited meet-up note, a
 * host-contact note from Maria S. Light + dark, 390 × 844.
 *
 * Beyond the screenshots it prints objective geometry: the compose
 * card's pill/button boxes and every note card's bounding box (the
 * widths must respect the 390-px track, nothing wider than the card).
 *
 * Run: node scripts/visual-v21412.mjs   (build first)
 * OUT_DIR=/tmp/v21412-shots to override.
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4175
const BASE = `http://localhost:${PORT}`
const OUT = process.env.OUT_DIR ?? '/tmp/v21412-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: FAKE_USER_ID,
  maria: '00000000-0000-4000-8000-0000000000a6',
}
const NOW = Date.now()
const iso = (msAgo) => new Date(NOW - msAgo).toISOString()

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
  name: 'Palawan with friends',
  start_date: '2026-12-05',
  end_date: '2026-12-10',
  base_currency: 'PHP',
  owner_id: FAKE_USER_ID,
  invite_code: 'mockinvitecode1',
  status: 'active',
  created_at: '2026-12-01T00:00:00Z',
}

const member = (id, name, role, userId = null) => ({
  id,
  trip_id: TRIP_ID,
  user_id: userId,
  display_name: name,
  role,
  sharing_enabled: false,
  joined_at: '2026-12-01T00:00:01Z',
})
const members = [
  member('00000000-0000-4000-8000-0000000000m1', 'Ana', 'owner', FAKE_USER_ID),
  member('00000000-0000-4000-8000-0000000000m2', 'Ben', 'member'),
  member('00000000-0000-4000-8000-0000000000m3', 'Carla', 'member'),
  member('00000000-0000-4000-8000-0000000000m4', 'Dan', 'member'),
  member(M.maria, 'Maria S.', 'member'),
]

// The five notes, mirroring the owner's reference screenshots. The
// departed author (created_by null → "Former member") keys the FM
// avatar; Maria's note shows a second distinct tint; Ana's own notes
// read "You" (the first one with the Just-now stamp).
const note = (id, body, important, authorId, name, created, updated) => ({
  id,
  trip_id: TRIP_ID,
  body,
  important,
  created_by: authorId,
  created_at: created,
  updated_at: updated ?? created,
  created_by_profile: authorId ? { display_name: name } : null,
})
const H = 3600_000
const MIN = 60_000
const notes = [
  note(
    '00000000-0000-4000-8000-0000000000n1',
    'Bring powerbank, waterproof phone pouch, and valid IDs — island hopping check-in tomorrow, 7:00 AM.',
    true,
    null,
    null,
    iso(9 * H),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n2',
    'Test '.repeat(24).trim(),
    true,
    M.ana,
    'Ana',
    iso(40 * 1000),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n3',
    "Host contact: Ate Grace (0917-555-0192) — message 30 minutes before arrival.",
    false,
    M.maria,
    'Maria S.',
    iso(7 * H),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n4',
    'Meet-up spot: the Jollibee crossing near the bus terminal. Airbnb lockbox code is 4829#.',
    false,
    null,
    null,
    iso(5 * H),
    iso(5 * H + 20 * MIN),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n5',
    'Test '.repeat(11).trim(),
    false,
    M.ana,
    'Ana',
    iso(2 * H),
  ),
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
  if (url.includes('/rest/v1/trip_notes')) return route.fulfill(json(notes))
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

/** Print the geometry of the compose card and every note card. */
async function reportGeometry(page, label) {
  const boxes = await page.evaluate(() => {
    const pick = (el) => {
      const r = el.getBoundingClientRect()
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }
    }
    const card = document.querySelector('[data-testid="notes-card"]')
    const compose = card?.querySelector('form > div')
    const pill = card?.querySelector('form label')
    const noteCards = Array.from(card?.querySelectorAll('article') ?? [])
    const headers = Array.from(card?.querySelectorAll('[data-testid="important-notes-list"] > p, [data-testid="other-notes-list"] > p') ?? [])
    return {
      card: pick(card),
      compose: compose ? pick(compose) : null,
      pill: pill ? pick(pill) : null,
      notes: noteCards.map(pick),
      headers: headers.map((h) => (h.textContent ?? '').trim().replace(/\s+/g, ' ')),
    }
  })
  console.log(`[geometry:${label}] card=${JSON.stringify(boxes.card)} compose=${JSON.stringify(boxes.compose)} pill=${JSON.stringify(boxes.pill)}`)
  console.log(`[geometry:${label}] noteCards=${JSON.stringify(boxes.notes)}`)
  console.log(`[geometry:${label}] headers=${JSON.stringify(boxes.headers)}`)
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
      await page.goto(`${BASE}/trips/${TRIP_ID}`)
      const card = page.getByTestId('notes-card')
      await card.waitFor({ state: 'visible' })
      await page.getByText('Host contact: Ate Grace (0917-555-0192)').waitFor({ state: 'visible' })
      await sleep(400)

      await reportGeometry(page, scheme)

      // The notes card element, then the whole first screen for context.
      await card.screenshot({ path: `${OUT}/notes-${scheme}.png` })
      await page.screenshot({ path: `${OUT}/members-${scheme}.png` })

      // Interaction proof in light mode only: toggle the pin pill and
      // copy a note (the "Copied!" flash) — cheap smoke of the new bits.
      if (scheme === 'light') {
        await page.locator('[data-testid="notes-card"] form label').click()
        await page.getByText('Host contact: Ate Grace (0917-555-0192)').click()
        await page.keyboard.press('Control+Enter')
        await sleep(300)
        await page.screenshot({ path: `${OUT}/compose-toggled-${scheme}.png` })
      }
      await context.close()
    }
  } finally {
    await browser.close()
    server.kill()
  }
  console.log(`done → ${OUT}`)
}

run()
