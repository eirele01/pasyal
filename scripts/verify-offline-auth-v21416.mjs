/**
 * v2-14-16 offline-auth verification — the owner's exact report, replayed
 * against the real production build (`.output`) + the real service worker.
 *
 * Scenario (owner, 2026-12-08): "yesterday i used it online and login
 * after sleeping, i tried to use it today offline, but i cannot see my
 * trips and other information and specially i am logged out, i only see
 * create and sign in so i cannot use the app any further. but when turned
 * on the data internet, it will refresh as logged in and i now see my
 * trips."
 *
 * Root cause under test: supabase-js keeps the session in localStorage but
 * refuses to surface it once the 1-hour access token is expired and the
 * refresh call fails (offline it always fails), so the old plugin booted
 * "signed out". The fix restores the user from the stored session while
 * offline.
 *
 * Phases:
 *   0  "Yesterday, online": visit /trips online (route-mocked Supabase)
 *      with a stored session; snapshot + navigation cache warm up.
 *      Then age the stored token into the past — the night passes.
 *   1  "Today, offline": setOffline(true), reload /trips. Expect: still
 *      signed in (Sign out visible, no Sign-in link), stale banner, trip.
 *   2  "Fresh offline open": a new page in the same (offline) profile —
 *      the owner's device: SW registered, shell precached, only the
 *      network gone. Expect a signed-in header and a fast boot (no
 *      ~30 s refresh marathon).
 *   3  "Data back on": reconnect + reload; expect signed in and the live
 *      (mocked) trips list with no stale banner.
 *   4  "Control — genuinely signed-out device, offline": empty storage →
 *      Sign in visible. The restore must not fabricate a user.
 *   5  "Origin unreachable": stop the server entirely; an offline open
 *      of the precached shell still shows the signed-in header.
 *
 * Run: node scripts/verify-offline-auth-v21416.mjs   (build first; port 4188)
 */
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const PORT = 4188
const BASE = `http://localhost:${PORT}`

// The Supabase URL the production build baked in (nitro runtime config);
// the auth session lives under supabase-js's default sb-<ref>-auth-token.
const SUPABASE_URL = 'https://foiltfxiazkfdzuwbvio.supabase.co'
const AUTH_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`

const USER_ID = '00000000-0000-4000-8000-0000000000e1'
const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'

const storedUser = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'ana@pasyal.test',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'Ana Traveler' },
  created_at: '2026-01-01T00:00:00Z',
}

/** A session whose access token expired `secondsAgo` seconds ago. */
function sessionJson(secondsAgo) {
  return JSON.stringify({
    access_token: 'expired-or-fake-access-token',
    refresh_token: 'a-refresh-token-still-valid-on-the-server',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) - secondsAgo,
    user: storedUser,
  })
}

const tripSummaryRow = {
  trip_id: TRIP_ID,
  name: 'Japan with friends',
  start_date: '2026-11-11',
  end_date: '2026-11-17',
  status: 'active',
  base_currency: 'PHP',
  my_role: 'owner',
  member_count: 5,
  my_net_minor: 123456,
}

const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

/** Route mocks: the Supabase the offline device cannot reach, answering. */
async function mockSupabase(route) {
  const url = route.request().url()
  if (url.includes('/auth/v1/token')) {
    // A refresh that succeeds once "data internet" is back on.
    return route.fulfill(
      json({
        access_token: 'refreshed-access-token',
        refresh_token: 'rotated-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: storedUser,
      }),
    )
  }
  if (url.includes('/rpc/my_trips_summary')) return route.fulfill(json([tripSummaryRow]))
  if (url.includes('/rpc/member_balances')) return route.fulfill(json([]))
  if (url.includes('/rpc/my_trip_balances')) return route.fulfill(json([]))
  if (url.includes('/rest/v1/currencies')) {
    return route.fulfill(json([{ code: 'PHP', name: 'Philippine peso', minor_unit_exponent: 2, enabled_for_trips: true }]))
  }
  if (url.includes('/rest/v1/')) return route.fulfill(json([]))
  return route.continue()
}

/** Seeds the auth session (and optional trips snapshot) before any app script. */
function seedStorage({ session, withListSnapshot }) {
  const parts = []
  if (session !== null) parts.push(`localStorage.setItem(${JSON.stringify(AUTH_KEY)}, ${JSON.stringify(session)})`)
  if (session === null) parts.push(`localStorage.removeItem(${JSON.stringify(AUTH_KEY)})`)
  if (withListSnapshot) {
    const snap = JSON.stringify({ savedAt: Date.now(), data: [tripSummaryRow] })
    parts.push(`localStorage.setItem('pasyal:snap:v1:expenses:__trips_list', ${JSON.stringify(snap)})`)
  }
  return `(() => { try { ${parts.join('; ')} } catch (e) {} })()`
}

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const server = spawn('node', ['.output/server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
  stdio: 'ignore',
})
await sleep(1500)

const browser = await chromium.launch()
let failures = 0
try {
  // ── Phase 0: "Yesterday, online" ───────────────────────────────────
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    // Boot yesterday with a still-valid session (1 minute old) — signed in.
    await context.addInitScript(seedStorage({ session: sessionJson(60), withListSnapshot: false }))
    await context.route('**/*', mockSupabase)
    const page = await context.newPage()
    await page.goto(`${BASE}/trips`)
    await page.getByRole('link', { name: 'Japan with friends' }).waitFor({ state: 'visible', timeout: 15_000 })
    await page.evaluate(() => navigator.serviceWorker.ready)
    // The first load registers the SW but its navigation bypasses it; a
    // second online load goes through the now-active SW and fills the
    // navigation cache — the state a device is in after a real day of
    // online usage (the owner's "yesterday").
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page.getByRole('link', { name: 'Japan with friends' }).waitFor({ state: 'visible', timeout: 15_000 })
    await page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem('pasyal:snap:v1:expenses:__trips_list') ?? 'null')
      if (!list) throw new Error('no trips-list snapshot after the online visit')
    })

    // The night passes: the access token is now long expired.
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key) ?? '{}')
      s.expires_at = Math.floor(Date.now() / 1000) - 3600
      localStorage.setItem(key, JSON.stringify(s))
    }, AUTH_KEY)
    await page.evaluate(() => localStorage.removeItem('pasyal:snap:v1:expenses:__trips_list'))
    // (the snapshot is re-seeded below to keep the test focused on auth;
    // offline-list behavior has its own v2.11 verification)
    await page.evaluate((snap) => localStorage.setItem('pasyal:snap:v1:expenses:__trips_list', snap), JSON.stringify({ savedAt: Date.now(), data: [tripSummaryRow] }))

    // ── Phase 1: "Today, offline" — reload /trips with the aged token ──
    await context.setOffline(true)
    const t0 = Date.now()
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page.locator('header').getByRole('button', { name: 'Sign out' }).waitFor({ state: 'visible', timeout: 12_000 })
    check('offline /trips: header is signed in (Sign out visible)', true)
    check('offline /trips: no Sign-in link', !(await page.locator('header').getByRole('link', { name: 'Sign in' }).isVisible().catch(() => false)))
    await page.getByTestId('stale-banner').waitFor({ state: 'visible', timeout: 12_000 })
    check('offline /trips: stale banner shows', true)
    await page.getByRole('link', { name: 'Japan with friends' }).waitFor({ state: 'visible', timeout: 12_000 })
    check('offline /trips: the trip row renders from the snapshot', true)
    check(`offline /trips: boot not blocked by a refresh marathon (${Date.now() - t0} ms)`, Date.now() - t0 < 15_000, `${Date.now() - t0} ms`)

    // Phase 2: "fresh offline open" of the precached landing — a new page
    // in the SAME profile (the owner's device: the SW is registered, the
    // shell precached, only the network is gone).
    {
      const page2 = await context.newPage()
      const t0 = Date.now()
      await page2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      await page2.locator('header').getByRole('button', { name: 'Sign out' }).waitFor({ state: 'visible', timeout: 12_000 })
      check('offline fresh open: header is signed in', true)
      check('offline fresh open: no Sign-in link', !(await page2.locator('header').getByRole('link', { name: 'Sign in' }).isVisible().catch(() => false)))
      check('offline fresh open: Trips nav link present', await page2.locator('header').getByRole('link', { name: 'Trips', exact: true }).isVisible().catch(() => false))
      check(`offline fresh open: instant boot (${Date.now() - t0} ms)`, Date.now() - t0 < 15_000, `${Date.now() - t0} ms`)
    }

    // Phase 3: "data internet" back on.
    await context.route('**/*', mockSupabase)
    await context.setOffline(false)
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page.locator('header').getByRole('button', { name: 'Sign out' }).waitFor({ state: 'visible', timeout: 15_000 })
    check('reconnect: still signed in after reload', true)
    await page.goto(`${BASE}/trips`)
    await page.getByRole('link', { name: 'Japan with friends' }).waitFor({ state: 'visible', timeout: 15_000 })
    check('reconnect: live trips list renders', true)
    const stale = await page.getByTestId('stale-banner').isVisible().catch(() => false)
    check('reconnect: no stale banner (fresh load)', !stale)
    await context.close()
  }

  // ── Phase 4: control — a genuinely signed-out device, offline ────────
  // A separate profile that visited the app once online (the SW is
  // installed, no session stored — a signed-out device), then lost the
  // network.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page.evaluate(() => navigator.serviceWorker.ready)
    await context.setOffline(true)
    const page2 = await context.newPage()
    await page2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page2.locator('header').getByRole('link', { name: 'Sign in' }).waitFor({ state: 'visible', timeout: 12_000 })
    check('control (no stored session): Sign in shows offline', true)
    check('control (no stored session): no Sign out button', !(await page2.locator('header').getByRole('button', { name: 'Sign out' }).isVisible().catch(() => false)))
    await context.close()
  }

  // Phase 5: "Origin unreachable" — the server is stopped entirely; the
  // installed SW still serves the precached shell, and the stored session
  // still signs the user in. (The SW must be installed BEFORE the kill, so
  // this context visits the shell online first — with a still-valid token
  // so the boot makes no network call at all — and the night ages it only
  // after the origin is gone.)
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await context.addInitScript(seedStorage({ session: sessionJson(60), withListSnapshot: false }))
    const page = await context.newPage()
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page.evaluate(() => navigator.serviceWorker.ready)
    server.kill('SIGKILL')
    await sleep(300)
    // The night passes while the origin is unreachable.
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key) ?? '{}')
      s.expires_at = Math.floor(Date.now() / 1000) - 3600
      localStorage.setItem(key, JSON.stringify(s))
    }, AUTH_KEY)
    await context.setOffline(true)
    const page2 = await context.newPage()
    await page2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 })
    await page2.locator('header').getByRole('button', { name: 'Sign out' }).waitFor({ state: 'visible', timeout: 12_000 })
    check('origin stopped + offline: signed-in header from the SW shell', true)
    check('origin stopped + offline: no Sign-in link', !(await page2.locator('header').getByRole('link', { name: 'Sign in' }).isVisible().catch(() => false)))
    await context.close()
  }
} catch (err) {
  failures += 1
  console.error('SCRIPT ERROR:', err && err.message ? err.message : err)
} finally {
  server.kill('SIGKILL')
  await browser.close().catch(() => {})
}

failures += results.filter((r) => !r.ok).length
console.log('─'.repeat(64))
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed${failures ? `, ${failures} failed` : ''}`)
process.exit(failures ? 1 : 0)
