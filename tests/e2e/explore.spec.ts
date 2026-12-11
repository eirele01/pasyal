/**
 * v2-14-17 — Public Trips pages, mocked (runs WITHOUT real Supabase
 * credentials — the pages.spec.ts pattern: the REST and auth endpoints
 * are intercepted with page.route(), so the whole UI stack renders
 * against deterministic data).
 *
 * Covers the plan's §6 e2e surface:
 *   * Explore list — cards, search, sort, the join-state machine;
 *   * join (open/follower) → the wall intact (tabs per toggles, write
 *     affordances absent) → leave;
 *   * the visitor trip page with every toggle OFF (header + join only);
 *   * offline Join refusal (D-PT-07 — context.setOffline);
 *   * the /trips Discover strip.
 */
import { expect, test, type Route } from '@playwright/test'

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'
const PUBLIC_TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const FULL_TRIP_ID = '00000000-0000-4000-8000-0000000000f3'

function base64url(json: unknown): string {
  return Buffer.from(JSON.stringify(json)).toString('base64url')
}

const fakeAccessToken = [
  base64url({ alg: 'HS256', typ: 'JWT' }),
  base64url({ sub: FAKE_USER_ID, role: 'authenticated', exp: 4102444800 }),
  'mock-signature',
].join('.')

const fakeSession = {
  access_token: fakeAccessToken,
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
    user_metadata: { display_name: 'Mock Traveler' },
    created_at: '2026-01-01T00:00:00Z',
  },
}

/** Explore rows — mutated between tests via a closure. */
let exploreRows: object[] = []

function exploreRow(overrides: Partial<Record<string, unknown>>): Record<string, unknown> {
  return {
    trip_id: PUBLIC_TRIP_ID,
    name: 'Mock Public Trip',
    start_date: '2027-04-01',
    end_date: '2027-04-06',
    owner_name: 'Mock Traveler',
    member_count: 2,
    joiner_count: 3,
    capacity: 50,
    join_mode: 'open',
    is_full: false,
    my_state: 'none',
    ...overrides,
  }
}

/** The visitor header (get_public_trip), toggle-controlled per test. */
let publicTripPayload: Record<string, unknown> | null = null

function publicTrip(overrides: Partial<Record<string, unknown>>): Record<string, unknown> {
  return {
    trip_id: PUBLIC_TRIP_ID,
    name: 'Mock Public Trip',
    start_date: '2027-04-01',
    end_date: '2027-04-06',
    base_currency: 'PHP',
    status: 'active',
    owner_name: 'Mock Traveler',
    is_public: true,
    join_mode: 'open',
    joiner_role: 'follower',
    capacity: 50,
    show_itinerary: false,
    show_members: false,
    show_expenses: false,
    show_location: false,
    ended: false,
    member_count: 2,
    joiner_count: 3,
    is_full: false,
    my_state: 'none',
    members: [{ id: '00000000-0000-4000-8000-0000000000e2', display_name: 'Ana Mock' }],
    ...overrides,
  }
}

async function mockSupabase(route: Route) {
  const url = route.request().url()

  if (url.includes('/auth/v1/token')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) })
    return
  }

  if (url.includes('/rpc/explore_trips')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(exploreRows),
    })
    return
  }

  if (url.includes('/rpc/get_public_trip')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(publicTripPayload ?? publicTrip()),
    })
    return
  }

  if (url.includes('/rpc/join_public_trip')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '"00000000-0000-4000-8000-0000000000f9"' })
    return
  }

  if (url.includes('/rpc/leave_public_trip')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
    return
  }

  if (url.includes('/rpc/my_trips_summary')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return
  }

  // The trips REST read for the visitor: no rows (the visitor is not a
  // member — the curated RPC carries the header instead).
  if (url.includes('/rest/v1/trips')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return
  }

  if (url.includes('/rest/v1/')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return
  }

  await route.continue()
}

test.beforeEach(() => {
  exploreRows = [
    exploreRow({ joiner_count: 3 }),
    exploreRow({
      trip_id: FULL_TRIP_ID,
      name: 'Mock Full Trip',
      capacity: 1,
      joiner_count: 1,
      is_full: true,
      my_state: 'none',
    }),
  ]
  publicTripPayload = null
})

async function signInMocked(page: import('@playwright/test').Page) {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)
}

test('Explore lists public trips with cards, search and sort (v2-14-17 §1.2)', async ({ page }) => {
  await signInMocked(page)

  await page.getByRole('link', { name: 'Explore' }).click()
  await expect(page).toHaveURL(/\/explore$/)
  await expect(page.getByRole('heading', { name: 'Explore trips' })).toBeVisible()

  // The two mocked cards.
  await expect(page.getByText('Mock Public Trip').first()).toBeVisible()
  await expect(page.getByText('Mock Full Trip')).toBeVisible()

  // The stranger's own-state buttons: Join on the open trip, Full on the
  // full one (the join-state machine).
  await expect(page.getByRole('button', { name: 'Join trip' })).toBeVisible()
  await expect(page.getByText('Full', { exact: true })).toBeVisible()

  // Search + sort controls.
  await expect(page.getByLabel('Search trips by name')).toBeVisible()
  await expect(page.getByLabel('Sort trips')).toHaveValue('newest')
})

test('join → following → leave: the card follows the state machine', async ({ page }) => {
  await signInMocked(page)

  await page.goto('/explore')
  await page.getByRole('button', { name: 'Join trip' }).click()
  await expect(page.getByText('Joined — you follow this trip now.')).toBeVisible()

  // The join flips my_state — the next load serves the follower card.
  exploreRows = [exploreRow({ my_state: 'follower' })]
  await page.reload()
  await expect(page.getByText('Mock Public Trip').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Following — leave/i })).toBeVisible()

  await page.getByRole('button', { name: /Following — leave/i }).click()
  await expect(page.getByText('You stopped following this trip.')).toBeVisible()
})

test('Join refuses offline with a clear message (D-PT-07)', async ({ page }) => {
  await signInMocked(page)

  await page.goto('/explore')
  // Let the initial (online) load finish before cutting the network —
  // then the refusal is purely the click-time guard.
  await expect(page.getByText('Mock Public Trip').first()).toBeVisible()
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Join trip' }).click()
  await expect(
    page.getByText(/this action needs a connection and is not queued/i),
  ).toBeVisible()
  await page.context().setOffline(false)
})

test('the visitor trip page with all toggles OFF is header + join only (§1.3 default)', async ({ page }) => {
  await signInMocked(page)

  await page.goto(`/trips/${PUBLIC_TRIP_ID}`)
  await expect(page.getByRole('heading', { name: 'Mock Public Trip' })).toBeVisible()
  await expect(page.getByText('by Mock Traveler')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Join trip' })).toBeVisible()

  // The all-private note and NO tab bar at all.
  await expect(page.getByTestId('visitor-all-private')).toBeVisible()
  await expect(page.locator('nav[aria-label="Trip sections"]')).toHaveCount(0)
})

test('the wall: expenses ON renders the tab WITHOUT write affordances; itinerary OFF hides the tab', async ({ page }) => {
  await signInMocked(page)

  // Expenses ON, itinerary/members/location OFF.
  publicTripPayload = publicTrip({ show_expenses: true })

  await page.goto(`/trips/${PUBLIC_TRIP_ID}`)
  await expect(page.getByRole('link', { name: 'Expenses' }).first()).toBeVisible()
  await expect(page.locator('nav[aria-label="Trip sections"]')).toBeVisible()

  // Itinerary stays absent with its toggle OFF.
  await expect(page.getByRole('link', { name: 'Itinerary' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Members' })).toHaveCount(0)

  // The read-only render mode (§4.1): the Expenses tab carries no
  // "Add expense" affordance for a visitor.
  await page.getByRole('link', { name: 'Expenses' }).first().click()
  await expect(page.getByRole('link', { name: 'Add expense' })).toHaveCount(0)
  await expect(page.getByText('No expenses yet')).toBeVisible()
})

test('the /trips home shows the Discover strip with See all (§1.2)', async ({ page }) => {
  await signInMocked(page)

  await expect(page.getByRole('heading', { name: 'Discover public trips' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'See all' })).toBeVisible()
  await expect(page.getByText('Mock Public Trip').first()).toBeVisible()
  await expect(page.getByText('Open', { exact: true }).first()).toBeVisible()

  await page.getByRole('link', { name: 'See all' }).click()
  await expect(page).toHaveURL(/\/explore$/)
})
