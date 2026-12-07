/**
 * v2-14-14 visual review — the Members tab's Notes card on the phone
 * screen, after the owner's six asks:
 *   1. the compose "Ctrl + Enter" hint is hidden below sm,
 *   2. the footer carries the CREATOR's name (a long one truncates),
 *   3. Edit/Delete live behind the ellipses popover (Copy stays inline),
 *   4. the footer is ONE line — avatar · name · time · Copy · ⋯,
 *   5. long names/times truncate instead of wrapping,
 *   6. the avatar accent is the app's emerald primary (a departed
 *      author reads the muted gray chip).
 *
 * Production build (node .output; port 4175). Signs in as ANA (owner)
 * on a five-member trip with five notes: her pinned "Test" note (Just
 * now), Maria S.'s pinned powerbank note, a long-named author's host
 * contact, a LEGACY departed row (created_by null — the pre-fix shape
 * that used to hit every note) and her second Test note. Light + dark,
 * 390 × 844.
 *
 * Beyond the screenshots it prints objective geometry and computed
 * colors: every footer's meta height (one line), the truncating flag,
 * and each avatar chip's background/text color (emerald tint vs muted).
 *
 * Run: node scripts/visual-v21414.mjs   (build first)
 * OUT_DIR=/tmp/v21414-shots to override.
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4175
const BASE = `http://localhost:${PORT}`
const OUT = process.env.OUT_DIR ?? '/tmp/v21414-shots'
mkdirSync(OUT, { recursive: true })

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const M = {
  ana: FAKE_USER_ID,
  maria: '00000000-0000-4000-8000-0000000000a6',
  ferdinand: '00000000-0000-4000-8000-0000000000e9',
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

// The five notes. Every authored row resolves its creator (the
// v2-14-14 stamping fix); ONE legacy row keeps created_by null — the
// pre-fix shape every note used to have — to show the graceful
// "Former member" muted fallback. Ferdinand's long name proves the
// footer truncates instead of wrapping.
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
    'Test '.repeat(24).trim(),
    true,
    M.ana,
    'Ana',
    iso(40 * 1000),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n2',
    'Bring powerbank, waterproof phone pouch, and valid IDs — island hopping check-in tomorrow, 7:00 AM.',
    true,
    M.maria,
    'Maria S.',
    iso(9 * H),
  ),
  note(
    '00000000-0000-4000-8000-0000000000n3',
    'Host contact: Ate Grace (0917-555-0192) — message 30 minutes before arrival.',
    false,
    M.ferdinand,
    'Ferdinand Maximilian Dela Cruz III',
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

/** The v2-14-14 objective checks: hint hidden, one-line footers,
 *  truncation, avatar accent colors, ellipses presence. */
async function reportChecks(page, label) {
  const checks = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="notes-card"]')
    const hint = card?.querySelector('form span')
    const articles = Array.from(card?.querySelectorAll('article') ?? [])
    const pick = (el) => {
      const r = el.getBoundingClientRect()
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }
    }
    return {
      hintDisplay: hint ? getComputedStyle(hint).display : 'n/a',
      noteCards: articles.map(pick),
      footers: articles.map((a) => {
        const meta = a.querySelector('footer > p')
        const avatar = a.querySelector('footer > p > span')
        const trunc = a.querySelector('footer > p > span.truncate')
        const ellipsis = a.querySelector('button[aria-label="Note actions"]')
        const desktopButtons = Array.from(a.querySelectorAll('footer button')).filter(
          (b) => (b.textContent ?? '').trim() === 'Edit' || (b.textContent ?? '').trim() === 'Delete',
        )
        const acs = avatar ? getComputedStyle(avatar) : null
        return {
          metaH: meta ? +meta.getBoundingClientRect().height.toFixed(1) : null,
          truncating: trunc ? trunc.scrollWidth > trunc.clientWidth : null,
          avatarBg: acs ? acs.backgroundColor : null,
          avatarFg: acs ? acs.color : null,
          ellipsisVisible: ellipsis ? getComputedStyle(ellipsis).display !== 'none' : null,
          desktopButtonsHidden: desktopButtons.every((b) => getComputedStyle(b).display === 'none'),
        }
      }),
    }
  })
  console.log(`[checks:${label}] hintDisplay=${checks.hintDisplay}`)
  console.log(`[checks:${label}] noteCards=${JSON.stringify(checks.noteCards)}`)
  for (const f of checks.footers) console.log(`[checks:${label}] footer=${JSON.stringify(f)}`)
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

      await reportChecks(page, scheme)
      await card.screenshot({ path: `${OUT}/notes-${scheme}.png` })
      await page.screenshot({ path: `${OUT}/members-${scheme}.png` })

      // Interaction proof in light mode only: open the ellipses popover
      // (Edit/Delete ride the menu), then close it through the backdrop.
      if (scheme === 'light') {
        const firstNote = page.locator('[data-testid="notes-card"] article').first()
        await firstNote.locator('button[aria-label="Note actions"]').click()
        await page.getByRole('menuitem', { name: 'Edit note' }).waitFor({ state: 'visible' })
        await page.screenshot({ path: `${OUT}/popover-${scheme}.png` })
        await page.mouse.click(10, 10) // backdrop close
        await page.getByRole('menuitem', { name: 'Edit note' }).waitFor({ state: 'detached' })
        console.log('[interaction] popover opened and backdrop-closed ✔')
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
