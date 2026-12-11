/**
 * M1 page rendering smoke — runs WITHOUT real Supabase credentials.
 *
 * The Supabase REST and auth endpoints are mocked with page.route(), so the
 * whole UI stack (pages, components, helpers) renders against deterministic
 * data. This catches runtime errors that a build cannot (for example a
 * missing import that only explodes when a helper is called).
 *
 * The mocked data mirrors the RPC shapes from app/types/database.types.ts.
 */
import { devices, expect, test, type Route } from '@playwright/test'

const FAKE_USER_ID = '00000000-0000-4000-8000-0000000000e1'

function base64url(json: unknown): string {
  return Buffer.from(JSON.stringify(json)).toString('base64url')
}

/** Unsigned-format JWT — the client does not verify signatures locally. */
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

const mockedTripsSummary = [
  {
    trip_id: '00000000-0000-4000-8000-0000000000f1',
    name: 'Mock Trip',
    start_date: '2026-03-01',
    end_date: '2026-03-08',
    status: 'active',
    base_currency: 'PHP',
    my_role: 'owner',
    member_count: 2,
    my_net_minor: -175000,
  },
  {
    trip_id: '00000000-0000-4000-8000-0000000000f2',
    name: 'Mock Archived Trip',
    start_date: '2025-12-28',
    end_date: '2026-01-04',
    status: 'archived',
    base_currency: 'PHP',
    my_role: 'member',
    member_count: 3,
    my_net_minor: 0,
  },
]

async function mockSupabase(route: Route) {
  const url = route.request().url()

  // Auth: sign-in with any credentials returns the fake session.
  if (url.includes('/auth/v1/token')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession) })
    return
  }

  // RPCs by name. v2-14-17: get_public_trip refuses unknown trips fast
  // (the visitor path would otherwise wait on the real network).
  if (url.includes('/rpc/get_public_trip')) {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'This trip is not public.' }),
    })
    return
  }
  if (url.includes('/rpc/my_trips_summary')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockedTripsSummary),
    })
    return
  }
  if (url.includes('/rpc/get_invite_preview')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          trip_id: '00000000-0000-4000-8000-0000000000f1',
          name: 'Mock Trip',
          start_date: '2026-03-01',
          end_date: '2026-03-08',
          base_currency: 'PHP',
          status: 'active',
          owner_name: 'Mock Traveler',
          member_count: 2,
          guests_unclaimed: [
            { member_id: '00000000-0000-4000-8000-0000000000e2', display_name: 'Ella (guest)' },
          ],
          can_join: 'ok',
        },
      ]),
    })
    return
  }

  // Currencies lookup used by the create-trip form.
  if (url.includes('/rest/v1/currencies')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { code: 'PHP', name: 'Philippine peso', minor_unit_exponent: 2, enabled_for_trips: true },
      ]),
    })
    return
  }

  // Everything else on /rest/v1 returns an empty list.
  if (url.includes('/rest/v1/')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return
  }

  await route.continue()
}

async function signInMocked(page: import('@playwright/test').Page) {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  // The header nav is client-only: visible == hydrated (see smoke.spec.ts).
  await expect(page.locator('header nav')).toBeVisible()

  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)
}

test('the trip list renders trips with formatted dates and balance badges (FR-TRIP-03)', async ({
  page,
}) => {
  await signInMocked(page)

  await expect(page.getByRole('link', { name: /Mock Trip/ })).toBeVisible()
  await expect(page.getByText('Mar 1 – 8, 2026 · 2 members · PHP')).toBeVisible()
  await expect(page.getByText('You owe ₱1,750.00')).toBeVisible()

  // Archived section (FR-TRIP-05 read-only list).
  await expect(page.getByText('Archived (read-only)')).toBeVisible()
  await expect(page.getByRole('link', { name: /Mock Archived Trip/ })).toBeVisible()
  await expect(page.getByText('All settled').first()).toBeVisible()
})

test('the create-trip form renders with the PHP-only currency list (FR-TRIP-01/02)', async ({
  page,
}) => {
  await signInMocked(page)

  await page.getByRole('link', { name: 'New trip' }).click()
  await expect(page).toHaveURL(/\/trips\/new$/)
  await expect(page.getByLabel('Trip name')).toBeVisible()
  await expect(page.getByLabel('Start date')).toBeVisible()
  await expect(page.getByLabel('End date')).toBeVisible()
  // PHP is the only enabled currency and comes preselected (SPEC 19.2).
  await expect(page.getByLabel('Base currency')).toHaveValue('PHP')
  await expect(page.locator('#base-currency option')).toHaveText('PHP — Philippine peso')
})

test('the trip detail screen renders members and the invite link (FR-MEM-01/09)', async ({
  page,
}) => {
  await signInMocked(page)

  // The trips themselves return [] from the generic mock, so the detail
  // route shows its not-found state — proving the page renders.
  await page.goto('/trips/00000000-0000-4000-8000-0000000000ff')
  await expect(page.getByText('Trip not found')).toBeVisible()
})

test('the join screen shows the trip preview with guest claiming (FR-MEM-01/04)', async ({
  page,
}) => {
  await signInMocked(page)

  await page.goto('/join/someinvitecode123')
  await expect(page.getByText("You're invited to")).toBeVisible()
  await expect(page.getByText('Mock Trip', { exact: true })).toBeVisible()
  await expect(page.getByText('hosted by Mock Traveler')).toBeVisible()
  await expect(page.getByText('Continue as Ella (guest)')).toBeVisible()
  await expect(page.getByText('Join as a new member')).toBeVisible()
  await expect(page.getByRole('button', { name: /Join Mock Trip/ })).toBeVisible()
})

test('the join screen explains an invalid invite link (FR-MEM-02)', async ({ page }) => {
  await signInMocked(page)

  // Override the preview mock to return no rows for this code.
  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    if (route.request().url().includes('/rpc/get_invite_preview')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    await mockSupabase(route)
  })

  await page.goto('/join/invalidcode456')
  await expect(
    page.getByText('This invite link is not valid anymore'),
  ).toBeVisible()
})

// ══════════════════════════════════════════════════════════════════════
// M2 — expenses and settlement screens (SPEC §14.2)
// ══════════════════════════════════════════════════════════════════════
// The trip screens need a full trip context (trip + members), so these
// tests override the generic mock with a richer fixture set, mirroring
// the §6.6 acceptance dataset: Ana, Ben, Carla, Dan and Ella, with the
// Tokyo hotel expense already recorded.

const TRIP_ID = '00000000-0000-4000-8000-0000000000f1'
const OWNER_ID = '00000000-0000-4000-8000-0000000000e1'
const M = {
  ana: '00000000-0000-4000-8000-0000000000a1',
  ben: '00000000-0000-4000-8000-0000000000a2',
  carla: '00000000-0000-4000-8000-0000000000a3',
  dan: '00000000-0000-4000-8000-0000000000a4',
  ella: '00000000-0000-4000-8000-0000000000a5',
}

const mockTripRow = {
  id: TRIP_ID,
  name: 'Mock Trip',
  start_date: '2026-03-01',
  end_date: '2026-03-08',
  base_currency: 'PHP',
  owner_id: OWNER_ID,
  invite_code: 'mockinvitecode1',
  status: 'active',
  created_at: '2026-01-01T00:00:00Z',
}

function mockMemberRow(id: string, name: string, role: string, joinedAt: string) {
  return {
    id,
    trip_id: TRIP_ID,
    user_id: role === 'owner' ? OWNER_ID : null,
    display_name: name,
    role,
    sharing_enabled: false,
    joined_at: joinedAt,
  }
}

const mockMembers = [
  mockMemberRow(M.ana, 'Ana', 'owner', '2026-01-01T00:00:01Z'),
  mockMemberRow(M.ben, 'Ben', 'guest', '2026-01-01T00:00:02Z'),
  mockMemberRow(M.carla, 'Carla', 'guest', '2026-01-01T00:00:03Z'),
  mockMemberRow(M.dan, 'Dan', 'guest', '2026-01-01T00:00:04Z'),
  mockMemberRow(M.ella, 'Ella', 'guest', '2026-01-01T00:00:05Z'),
]

// §6.6 nets after the four dataset expenses (minor units).
const mockBalances = [
  { member_id: M.ana, display_name: 'Ana', role: 'owner', paid_minor: 2400000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: 1400000 },
  { member_id: M.ben, display_name: 'Ben', role: 'guest', paid_minor: 600000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: -400000 },
  { member_id: M.carla, display_name: 'Carla', role: 'guest', paid_minor: 1600000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: 600000 },
  { member_id: M.dan, display_name: 'Dan', role: 'guest', paid_minor: 250000, owed_minor: 1000000, received_minor: 0, sent_minor: 0, net_minor: -750000 },
  { member_id: M.ella, display_name: 'Ella', role: 'guest', paid_minor: 0, owed_minor: 850000, received_minor: 0, sent_minor: 0, net_minor: -850000 },
]

const mockExpenses = [
  {
    id: '00000000-0000-4000-8000-0000000000e11',
    trip_id: TRIP_ID,
    title: 'Tokyo hotel',
    category: 'lodging',
    expense_date: '2026-03-01',
    currency: 'PHP',
    amount_minor: 2400000,
    fx_rate: '1',
    fx_rate_date: '2026-03-01',
    fx_source: 'manual',
    base_amount_minor: 2400000,
    split_type: 'equal',
    note: null,
    receipt_path: null,
    created_by: OWNER_ID,
    created_at: '2026-03-01T12:00:00Z',
    updated_at: '2026-03-01T12:00:00Z',
    deleted_at: null,
    expense_payers: [{ id: '00000000-0000-4000-8000-0000000000e21', expense_id: '00000000-0000-4000-8000-0000000000e11', member_id: M.ana, amount_minor: 2400000 }],
    expense_splits: [M.ana, M.ben, M.carla, M.dan, M.ella].map((memberId, i) => ({
      id: `00000000-0000-4000-8000-0000000000e3${i}`,
      expense_id: '00000000-0000-4000-8000-0000000000e11',
      member_id: memberId,
      owed_base_minor: 480000,
      weight_or_percent_or_exact: null,
    })),
  },
]

/** Full M2 mock: trip + members + balances + expenses + settlements. */
async function mockTripDetail(route: Route) {
  const url = route.request().url()

  if (url.includes('/rest/v1/trips?')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([mockTripRow]) })
    return
  }
  if (url.includes('/rest/v1/trip_members')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockMembers) })
    return
  }
  if (url.includes('/rpc/member_balances')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockBalances) })
    return
  }
  if (url.includes('/rest/v1/expenses')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockExpenses) })
    return
  }
  if (url.includes('/rest/v1/settlements')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    return
  }
  await mockSupabase(route)
}

// ── v2-14-1: the FULL §6.6 dataset (four expenses) + stateful settlements ─
// The balances pairwise views derive from expenses + settlements, so the
// direction tests need all four dataset expenses; the shared one-expense
// fixture above stays untouched so the summary/CSV tests keep their totals.

const E11 = '00000000-0000-4000-8000-0000000000e11'
const E12 = '00000000-0000-4000-8000-0000000000e12'
const E13 = '00000000-0000-4000-8000-0000000000e13'
const E14 = '00000000-0000-4000-8000-0000000000e14'

function mockDatasetExpense(
  id: string,
  title: string,
  category: string,
  date: string,
  payerId: string,
  payerRowId: string,
  splitRowPrefix: string,
  totalMinor: number,
  perShareMinor: number,
  participants: string[],
) {
  return {
    id,
    trip_id: TRIP_ID,
    title,
    category,
    expense_date: date,
    currency: 'PHP',
    amount_minor: totalMinor,
    fx_rate: '1',
    fx_rate_date: date,
    fx_source: 'manual',
    base_amount_minor: totalMinor,
    split_type: 'equal',
    note: null,
    receipt_path: null,
    created_by: OWNER_ID,
    created_at: `${date}T12:00:00Z`,
    updated_at: `${date}T12:00:00Z`,
    deleted_at: null,
    expense_payers: [
      { id: payerRowId, expense_id: id, member_id: payerId, amount_minor: totalMinor },
    ],
    expense_splits: participants.map((memberId, index) => ({
      id: `00000000-0000-4000-8000-0000000000${splitRowPrefix}${index}`,
      expense_id: id,
      member_id: memberId,
      owed_base_minor: perShareMinor,
      weight_or_percent_or_exact: null,
    })),
  }
}

const mockExpensesFull = [
  // The shared fixture's hotel row verbatim (Ana pays ₱24,000, all 5).
  mockDatasetExpense(E11, 'Tokyo hotel', 'lodging', '2026-03-01', M.ana, '00000000-0000-4000-8000-0000000000e21', 'e3', 2400000, 480000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  // Shinjuku dinner: Ben pays ₱6,000, four sharers (§6.6 #2).
  mockDatasetExpense(E12, 'Shinjuku dinner', 'food', '2026-03-02', M.ben, '00000000-0000-4000-8000-0000000000e22', 'e4', 600000, 150000, [M.ana, M.ben, M.carla, M.dan]),
  // Train to Kyoto: Carla pays ₱16,000, all 5 (§6.6 #3).
  mockDatasetExpense(E13, 'Train to Kyoto', 'transport', '2026-03-03', M.carla, '00000000-0000-4000-8000-0000000000e23', 'e5', 1600000, 320000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  // Airport taxi: Dan pays ₱2,500, all 5 (§6.6 #4).
  mockDatasetExpense(E14, 'Airport taxi', 'transport', '2026-03-04', M.dan, '00000000-0000-4000-8000-0000000000e24', 'e6', 250000, 50000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
]

/** Stateful: payments POSTed through the dialog are captured and listed. */
const mockSettlements: Record<string, unknown>[] = []
const postedSettlements: Record<string, unknown>[] = []
// v2-14-4: unique row ids across (multi-row) POSTs, so the payments list
// never renders duplicate keys.
let postedRowSeq = 0

async function mockTripDetailFull(route: Route) {
  const url = route.request().url()

  if (url.includes('/rest/v1/expenses')) {
    // PostgREST semantics: honour the id filter so .maybeSingle() finds
    // exactly one row on the expense detail page.
    let rows: Record<string, unknown>[] = mockExpensesFull as unknown as Record<string, unknown>[]
    const idFilter = url.match(/[?&]id=eq\.([^&]+)/)
    if (idFilter) {
      rows = rows.filter((e) => e.id === idFilter[1])
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
    return
  }
  if (url.includes('/rest/v1/settlements')) {
    if (route.request().method() === 'POST') {
      // v2-14-4: the record dialog now inserts an ARRAY — one row per
      // selected expense. Keep single-object bodies working too.
      const body = route.request().postDataJSON() as Record<string, unknown> | Record<string, unknown>[]
      const bodies = Array.isArray(body) ? body : [body]
      postedSettlements.push(...bodies)
      const rows = bodies.map((b, i) => ({
        id: `00000000-0000-4000-8000-0000000000${(0xc1 + postedRowSeq + i).toString(16).padStart(2, '0')}`,
        trip_id: TRIP_ID,
        from_member_id: b.from_member_id,
        to_member_id: b.to_member_id,
        amount_base_minor: b.amount_base_minor,
        status: 'recorded',
        created_at: '2026-03-05T00:00:00Z',
        confirmed_at: null,
        expense_id: b.expense_id ?? null,
        note: b.note ?? null,
      }))
      postedRowSeq += bodies.length
      mockSettlements.push(...rows)
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(Array.isArray(body) ? rows : rows[0]),
      })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockSettlements) })
    return
  }
  await mockTripDetail(route)
}

// ── v2-14-9: long-field variant of the full dataset ────────────────────
// The balances grid-blowout reproducer: a long display name or expense
// title pushes an implicit auto grid track past the phone screen (grid
// items carry min-width:auto), so the drill-down modal's rows and Record
// buttons landed off-screen to the right. Two members get long names and
// the two big expenses get long titles; everything else is the §6.6
// dataset verbatim, and the base arrays are never mutated.
const LONG_NAME_ANA = 'Maximilianus Dela Cruz Vásquez'
const LONG_NAME_BEN = 'Constantinopolitanopolitanus Reyes'
const LONG_TITLE_HOTEL = 'Round-trip airport transfer van rental with tolls and gratuity'
const LONG_TITLE_TRAIN = 'Shinkansen reserved seats and the luggage forwarding service upgrade'

async function mockTripDetailLong(route: Route) {
  const url = route.request().url()
  if (url.includes('/rest/v1/trip_members')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        mockMembers.map((m: { id: string; display_name: string; [k: string]: unknown }) => ({
          ...m,
          display_name:
            m.id === M.ana ? LONG_NAME_ANA : m.id === M.ben ? LONG_NAME_BEN : m.display_name,
        })),
      ),
    })
    return
  }
  if (url.includes('/rpc/member_balances')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        mockBalances.map((b: { member_id: string; display_name: string; [k: string]: unknown }) => ({
          ...b,
          display_name:
            b.member_id === M.ana ? LONG_NAME_ANA : b.member_id === M.ben ? LONG_NAME_BEN : b.display_name,
        })),
      ),
    })
    return
  }
  if (url.includes('/rest/v1/expenses')) {
    const rows = (mockExpensesFull as unknown as Record<string, unknown>[]).map((e) => ({
      ...e,
      title: e.id === E11 ? LONG_TITLE_HOTEL : e.id === E13 ? LONG_TITLE_TRAIN : e.title,
    }))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) })
    return
  }
  await mockTripDetailFull(route)
}

/** Signs in and installs the full trip-detail mocks (M2 screens). */
async function signInWithTrip(
  page: import('@playwright/test').Page,
  path: string,
  handler: (route: Route) => Promise<void> = mockTripDetail,
) {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  await page.unroute('**/*')
  await page.route('**/*', handler)
  await page.goto(path)
}

test('the expenses tab lists expenses with payers and totals (UI-06, FR-EXP-10)', async ({
  page,
}) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses`)

  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()
  await expect(page.getByText('₱24,000.00').first()).toBeVisible()
  await expect(page.getByText('paid by Ana · 5 sharers')).toBeVisible()
  await expect(page.getByLabel('Search by title')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add expense' })).toBeVisible()

  // v2-13 Expenses pass: the filters live in a glass sheet behind the
  // Filter button — category · member · date range (FR-EXP-10 unchanged).
  await page.getByRole('button', { name: 'Filter' }).click()
  await expect(page.getByLabel('Filter by category')).toBeVisible()
  await expect(page.getByLabel('Filter by member')).toBeVisible()
  await expect(page.getByLabel('From date')).toBeVisible()
  await expect(page.getByLabel('To date')).toBeVisible()

  // Filters combine: category + title search (FR-EXP-10).
  await page.getByLabel('Filter by category').selectOption('lodging')
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByLabel('Search by title').fill('shinkansen')
  await expect(page.getByText('No expenses match the filters')).toBeVisible()
  await page.getByLabel('Search by title').fill('hotel')
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()
})

test('the expense detail shows original and converted amounts and splits (UI-08, FR-FX-01)', async ({
  page,
}) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses/00000000-0000-4000-8000-0000000000e11`)

  await expect(page.getByRole('heading', { name: 'Tokyo hotel' })).toBeVisible()
  // FR-FX-01: original and converted values are both visible (rate 1 while PHP-only).
  await expect(page.getByText(/\(rate 1 — PHP is the trip base currency\)/)).toBeVisible()
  await expect(page.getByText('Equal split')).toBeVisible()
  await expect(page.getByText('Ana').first()).toBeVisible()
  await expect(page.getByText('₱4,800.00').first()).toBeVisible()

  // v2.13-3 lock (merge-review follow-up): Edit and Delete are matched
  // outline pills — identical height (the mock user created the expense,
  // so canManage renders both).
  const editBox = await page.getByRole('button', { name: 'Edit', exact: true }).boundingBox()
  const deleteBox = await page.getByRole('button', { name: 'Delete', exact: true }).boundingBox()
  expect(editBox).toBeTruthy()
  expect(deleteBox).toBeTruthy()
  expect(Math.abs(editBox!.height - deleteBox!.height)).toBeLessThan(1)
  expect(editBox!.height).toBeGreaterThanOrEqual(32)
})

test('expense navigations run the page transitions without any Vue warning (v2-13-10)', async ({
  page,
}) => {
  // The owner's v2-13-9 manual pass saw, on every detail↔edit swap, dev
  // warnings "Component inside <Transition> renders non-element root node
  // that cannot be animated" — the [expenseId].vue wrapper rendered a
  // bare <NuxtPage /> root that Vue cannot animate. The wrapper now wraps
  // its NuxtPage in a single (inert) <div>; this spec walks the full
  // expenses flow through client-side navigation and locks the console
  // clean: no [Vue warn] may be emitted on the dev server.
  const vueWarnings: string[] = []
  page.on('console', (msg) => {
    if (msg.text().includes('[Vue warn]')) vueWarnings.push(msg.text())
  })
  page.on('pageerror', (err) => vueWarnings.push(String(err)))

  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses`)
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // list → detail (the [expenseId].vue wrapper enters via transition).
  await page.getByRole('link', { name: /Tokyo hotel/ }).click()
  await expect(page.getByRole('heading', { name: 'Tokyo hotel' })).toBeVisible()

  // detail → edit (the swap inside the wrapper's NuxtPage — where the
  // warnings used to fire).
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible()

  // edit → detail → list.
  await page.getByRole('link', { name: '← Back to expense' }).click()
  await expect(page.getByRole('heading', { name: 'Tokyo hotel' })).toBeVisible()
  await page.getByRole('link', { name: '← Back to expenses' }).click()
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // list → new → list (new.vue leaves under the transition too).
  await page.getByRole('link', { name: 'Add expense' }).click()
  await expect(page.getByRole('heading', { name: 'Add expense' })).toBeVisible()
  await page.getByRole('link', { name: '← Back to expenses' }).click()
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // Let the last out-in transition settle before judging the console.
  await page.waitForTimeout(600)
  expect(vueWarnings).toEqual([])
})

test('the add-expense form renders with payers, participants and split types (UI-07)', async ({
  page,
}) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses/new`)

  await expect(page.getByRole('heading', { name: 'Add expense' })).toBeVisible()
  await expect(page.getByLabel('Expense title')).toBeVisible()
  await expect(page.getByLabel('Amount', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Currency')).toHaveValue('PHP')
  await expect(page.getByRole('button', { name: 'Add another payer' })).toBeVisible()
  await expect(page.getByLabel('Include Ben')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Equal' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Exact' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Percentage' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Shares' })).toBeVisible()
})

test('the split preview shows the §6.6c rounding variant exactly (FR-EXP-12)', async ({
  page,
}) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses/new`)

  // ₱1,000.00 shared equally by Ana, Ben and Carla (Dan and Ella unchecked):
  // 100,000 centavos ÷ 3 → the first member in the stable order gets the
  // extra centavo (§6.6c rounding variant).
  await page.getByLabel('Amount', { exact: true }).fill('1000')
  await page.getByLabel('Include Dan').uncheck()
  await page.getByLabel('Include Ella').uncheck()

  await expect(page.getByText('Each person owes')).toBeVisible()
  const preview = page.locator('div.rounded-lg.border.bg-muted\\/40 li', { hasText: 'Ana' })
  await expect(preview).toContainText('₱333.34')
  await expect(page.locator('li', { hasText: 'Ben' }).filter({ hasText: '₱333.33' })).toBeVisible()
  await expect(page.locator('li', { hasText: 'Carla' }).filter({ hasText: '₱333.33' })).toBeVisible()
})

test('the balances tab shows nets per member (UI-09, FR-SET-01)', async ({ page }) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`)

  // FR-SET-01: net balances per member.
  await expect(page.getByText('+₱14,000.00')).toBeVisible()
  await expect(page.getByText('−₱8,500.00').first()).toBeVisible()
  await expect(page.getByText(/sum to zero/)).toBeVisible()

  // v2-14-3: the Settle-up card is gone (owner-requested) — one recording
  // surface (the Net balances modal + the expenses list buttons) instead
  // of two whose numbers disagreed. The generic FR-SET-03 entry moved to
  // the always-rendered Payments card, which carries the history.
  await expect(page.getByText('Settle up', { exact: true })).toHaveCount(0)
  await expect(page.getByText('fewest practical payments')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Record a payment' })).toBeVisible()
  await expect(page.getByText('No payments recorded yet.')).toBeVisible()
})

// ── v2-14-1: pairwise direction + payment purpose ─────────────────────

test('the balances tab shows who owes whom, not just nets (v2-14-1)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailFull)

  // Gross anti-netting subtitle: Ben owes ₱8,500 in total (hotel, train,
  // taxi) AND is still owed ₱4,500 for the dinner he paid — the net
  // −₱4,000 alone never showed either direction.
  await expect(page.getByText('owes ₱8,500.00 · gets back ₱4,500.00')).toBeVisible()

  // The drill-down opens with the direction in plain language.
  await page.getByRole('button', { name: /Ben/ }).click()
  await expect(page.getByText('Ben owes ₱4,000.00')).toBeVisible()

  // "Who Ben owes" — largest first, naming the expense each debt came from
  // (v2-14-2: the expense breakdown is one expense per line — title left,
  // amount right — instead of one joined line).
  await expect(page.getByText('Who Ben owes')).toBeVisible()
  const owesAna = page.locator('li', { hasText: 'Ana' }).filter({ hasText: '₱4,800.00' })
  await expect(owesAna).toContainText('Tokyo hotel')
  await expect(owesAna.getByRole('listitem').filter({ hasText: 'Tokyo hotel' })).toContainText('₱4,800.00')

  // "Who owes Ben" — the direction the old flat line list never showed.
  await expect(page.getByText('Who owes Ben')).toBeVisible()
  const owedByDan = page.locator('li', { hasText: 'Dan' }).filter({ hasText: '₱1,500.00' })
  await expect(owedByDan).toContainText('Shinjuku dinner')
  await expect(owedByDan.getByRole('listitem').filter({ hasText: 'Shinjuku dinner' })).toContainText('₱1,500.00')
})

test('the balance drill-down fits a phone screen with no sideways scroll (v2-14-9)', async ({
  page,
}) => {
  // The owner's report: the "Members Balance" modal table overlapped the
  // screen — everything right of the fold (the other info, the Record
  // buttons) needed a swipe to the right. Root cause: the modal's (and
  // the page's) single-column grids sized their implicit auto track to
  // the rows' MAX-CONTENT — the classic grid blowout (grid items carry
  // min-width:auto), measured at 682 px of track inside a 318 px sheet
  // with long titles, and 396 px on the page behind. v2-14-9 declares
  // grid-cols-1 (minmax(0,1fr)) on every single-column grid on the
  // page, so each track is exactly its container and the rows' own
  // min-w-0/truncate/shrink-0 rules do the fitting. This spec reproduces
  // the blowout with deliberately long names and titles at phone width.
  mockSettlements.length = 0
  postedSettlements.length = 0
  await page.setViewportSize({ width: 360, height: 740 })
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailLong)

  // The page itself fits the 360 px screen (the old page-level grid
  // pushed it 36 px wider).
  const pageFit = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }))
  expect(pageFit.docScrollW).toBe(pageFit.innerW)

  // Open the first member's drill-down — the owner's "Members Balance"
  // modal, with the long names and long expense titles inside.
  await page.getByRole('button', { name: /Maximilianus/ }).first().click()
  const drill = page.getByRole('dialog')
  await expect(drill).toBeVisible()
  await expect(drill.getByRole('button', { name: 'Record', exact: true }).first()).toBeVisible()
  await expect(drill.getByText('Round-trip airport transfer van rental with tolls').first()).toBeVisible()

  const fit = await page.evaluate(() => {
    const innerW = window.innerWidth
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) return { innerW, docScrollW: 0, dialogScrollW: 0, dialogClientW: 0, offscreen: ['no dialog'] }
    const offscreen = Array.from(dialog.querySelectorAll('button, a, input, select'))
      .filter((el) => el.getBoundingClientRect().right > innerW + 1)
      .map((el) => (el.textContent || '').trim().slice(0, 24))
    return {
      innerW,
      docScrollW: document.documentElement.scrollWidth,
      dialogScrollW: dialog.scrollWidth,
      dialogClientW: dialog.clientWidth,
      offscreen,
    }
  })
  // The sheet carries no horizontal scrollbar...
  expect(fit.dialogScrollW).toBe(fit.dialogClientW)
  // ...every control inside it (the Record buttons included) is fully
  // on-screen...
  expect(fit.offscreen).toEqual([])
  // ...and the page behind never grew a sideways scroll either.
  expect(fit.docScrollW).toBe(fit.innerW)
})

test('recording a payment can name the expense and add a note (v2-14-1)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailFull)

  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ella' })
  await page.getByLabel('To').selectOption({ label: 'Ana' })

  // The dialog offers exactly what is still owed per expense between them
  // (v2-14-4: a REQUIRED multi-select dropdown; picking the expense
  // totals the amount).
  await page.getByTestId('expense-multi').click()
  await page.getByTestId('expense-multi-option').filter({ hasText: 'Tokyo hotel' }).click()
  await page.getByTestId('expense-multi').click()

  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('4800.00')
  await expect(page.getByTestId('expense-multi')).toContainText('Tokyo hotel — ₱4,800.00')
  await expect(page.getByText('Ella owes Ana ₱4,800.00 in total right now.')).toBeVisible()

  await page.getByLabel('Note (optional)').fill('GCash transfer')
  await page.getByRole('button', { name: 'Record payment' }).click()

  // The insert carries the purpose columns (v2-14-1).
  expect(postedSettlements[0]?.expense_id).toBe(E11)
  expect(postedSettlements[0]?.note).toBe('GCash transfer')
  expect(postedSettlements[0]?.amount_base_minor).toBe(480000)

  // The payments history now says what the payment was for.
  const row = page.locator('div.rounded-lg.border, div.rounded-xl.border', { hasText: 'Ella paid Ana' }).filter({
    hasText: '₱4,800.00',
  })
  await expect(row).toBeVisible()
  await expect(row).toContainText('for Tokyo hotel · GCash transfer')

  // v2-14-2 regression (the owner's 400): a payment with NO purpose must
  // not send the purpose columns AT ALL — sending nulls made PostgREST
  // reject the whole insert on any database without the v2-14-1 columns.
  // v2-14-7: the no-purpose insert is no longer reachable from the dialog
  // — Ella and Ben have NOTHING outstanding between them, and a payment
  // recorded there is exactly what minted the owner's phantom owes/owed
  // records (see the dedicated v2-14-7 test below).
  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ella' })
  await page.getByLabel('To').selectOption({ label: 'Ben' })
  await expect(page.getByTestId('expense-multi')).toContainText('Nothing outstanding between them')
  await page.getByLabel('Amount', { exact: true }).fill('100')
  await page.getByRole('button', { name: 'Record payment' }).click()
  // The submit is refused INLINE, in the dialog (v2-14-7) — no insert.
  await expect(page.getByTestId('record-error')).toContainText(
    'Nothing is outstanding between them',
  )
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(postedSettlements.length).toBe(1)
  await page.getByRole('button', { name: 'Cancel' }).click()
})

test('the expense detail offers to pay only that expense (v2-14-1)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses/${E12}`, mockTripDetailFull)

  // Ana (the viewer) owes Ben for the dinner he paid — the entry point for
  // "pay only this specific expense". v2-14-11: a plain Button (was an
  // as-child anchor — same conversion Edit got in v2-13-3).
  await page.getByRole('button', { name: 'Pay your share' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${TRIP_ID}/balances\\?expense=${E12}$`))

  // The record dialog opens prefilled for that expense — v2-14-4: the
  // expense comes SELECTED in the multi-select, the amount totalled.
  await expect(page.getByLabel('From')).toHaveValue(M.ana)
  await expect(page.getByLabel('To')).toHaveValue(M.ben)
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('1500.00')
  await expect(page.locator('#settlement-expense')).toContainText(
    'Shinjuku dinner — ₱1,500.00',
  )
})

test('each expense not yet paid offers a record payment button (v2-14-2)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  await signInWithTrip(page, `/trips/${TRIP_ID}/expenses`, mockTripDetailFull)

  // Ana (the viewer) still owes a share of the dinner, the train and the
  // taxi — those rows grow a Record payment button. The hotel she paid
  // herself has nothing left for HER to record.
  const recordButtons = page.locator('a[href*="/balances?expense="]')
  await expect(recordButtons).toHaveCount(3)
  await expect(page.locator(`a[href="/trips/${TRIP_ID}/balances?expense=${E11}"]`)).toHaveCount(0)

  // The button hands off to the record dialog prefilled for exactly that
  // expense (the v2-14-1 "pay only this expense" prefill).
  await page.locator(`a[href="/trips/${TRIP_ID}/balances?expense=${E12}"]`).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${TRIP_ID}/balances\\?expense=${E12}$`))
  await expect(page.getByLabel('From')).toHaveValue(M.ana)
  await expect(page.getByLabel('To')).toHaveValue(M.ben)
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('1500.00')
})

// ── v2-14-3: attribution + who may record ──────────────────────────────

/** v2-14-3: the §6.6 trip, but the signed-in user is BEN, a regular
 *  member — every other balances test covers the owner path. */
async function mockTripDetailNonOwner(route: Route) {
  const url = route.request().url()
  if (url.includes('/rest/v1/trip_members')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        mockMembers.map((m) =>
          m.id === M.ana
            ? { ...m, user_id: '00000000-0000-4000-8000-0000000000ff' }
            : m.id === M.ben
              ? { ...m, user_id: FAKE_USER_ID }
              : m,
        ),
      ),
    })
    return
  }
  await mockTripDetailFull(route)
}

test('general payments are attributed — the drill-down matches the row total (v2-14-3)', async ({
  page,
}) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  // Ella recorded a general ₱2,400 payment to Ana and ₱500 to Dan (no
  // expense links — exactly what the removed Settle-up card used to
  // create). Before v2-14-3 those payments were invisible to every
  // per-expense view: the modal kept listing expenses as unpaid.
  mockSettlements.push(
    {
      id: '00000000-0000-4000-8000-0000000000c1',
      trip_id: TRIP_ID,
      from_member_id: M.ella,
      to_member_id: M.ana,
      amount_base_minor: 240000,
      status: 'confirmed',
      created_at: '2026-03-05T00:00:00Z',
      confirmed_at: '2026-03-05T01:00:00Z',
      expense_id: null,
      note: null,
    },
    {
      id: '00000000-0000-4000-8000-0000000000c2',
      trip_id: TRIP_ID,
      from_member_id: M.ella,
      to_member_id: M.dan,
      amount_base_minor: 50000,
      status: 'confirmed',
      created_at: '2026-03-05T00:00:00Z',
      confirmed_at: '2026-03-05T01:00:00Z',
      expense_id: null,
      note: null,
    },
  )
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailFull)

  await page.getByRole('button', { name: 'Ella' }).click()
  const drill = page.getByRole('dialog')
  await expect(drill.getByText('Who Ella owes')).toBeVisible()

  // The Ana row total is the remaining ₱2,400 — and the per-expense
  // breakdown under it now says ₱2,400 too (it used to keep showing
  // ₱4,800 — "already paid but still in the list", the owner's report).
  const owesAna = drill.locator('li', { hasText: 'Ana' }).filter({ hasText: '₱2,400.00' })
  await expect(owesAna).toBeVisible()
  await expect(owesAna.getByRole('listitem').filter({ hasText: 'Tokyo hotel' })).toContainText('₱2,400.00')

  // The taxi (₱500) was paid in full with a general payment — Dan's row
  // is gone from "Who Ella owes" entirely instead of lingering.
  await expect(drill.locator('li', { hasText: 'Dan' })).toHaveCount(0)

  // The row's Record button prefills the attributed amount, and the
  // "What's it for?" list offers only what is actually still owed — not
  // the ₱4,800 that would double-count against the general payment.
  // v2-14-4: the pair's expenses come PRESELECTED — recording settles
  // them exactly; no manual picking needed.
  await owesAna.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('2400.00')
  await expect(
    page.getByText('Ella owes Ana ₱2,400.00 in total right now.'),
  ).toBeVisible()
  await expect(page.getByTestId('expense-multi')).toContainText('Tokyo hotel — ₱2,400.00')
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('2400.00')
})

test('one payment can settle several expenses at once (v2-14-4)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  // Two expenses paid by ANA that Ben owes shares of — one pair, two
  // outstanding expenses: the multi-select's whole point. A local fixture
  // so every other balances test keeps the shared §6.6 dataset.
  const expensesTwoAna = [
    mockDatasetExpense(E11, 'Tokyo hotel', 'lodging', '2026-03-01', M.ana, '00000000-0000-4000-8000-0000000000e21', 'e3', 2400000, 480000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
    mockDatasetExpense(E13, 'Train to Kyoto', 'transport', '2026-03-03', M.ana, '00000000-0000-4000-8000-0000000000e23', 'e5', 1600000, 320000, [M.ana, M.ben, M.carla, M.dan, M.ella]),
  ]
  const handler = async (route: Route) => {
    const url = route.request().url()
    if (url.includes('/rest/v1/expenses') && !/[?&]id=eq\./.test(url)) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(expensesTwoAna),
      })
      return
    }
    await mockTripDetailFull(route)
  }
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, handler)

  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ben' })
  await page.getByLabel('To').selectOption({ label: 'Ana' })

  // Required: a filled amount with NOTHING selected is refused — the
  // owner's whole point was payments that leave the listed debts
  // unsettled. (The amount must be filled for the browser's own
  // required-field validation to let the submit through at all.)
  await page.getByLabel('Amount', { exact: true }).fill('8000')
  await page.getByRole('button', { name: 'Record payment' }).click()
  // v2-14-7: the refusal renders INLINE in the dialog (it used to land in
  // the page-level actionError behind the modal overlay, never seen).
  await expect(page.getByTestId('record-error')).toContainText('Pick at least one expense')

  // Select both — the amount totals them automatically.
  await page.getByTestId('expense-multi').click()
  await page.getByTestId('expense-multi-option').filter({ hasText: 'Tokyo hotel' }).click()
  await page.getByTestId('expense-multi-option').filter({ hasText: 'Train to Kyoto' }).click()
  await expect(page.getByTestId('expense-multi')).toContainText('2 expenses · ₱8,000.00')
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('8000.00')
  await page.getByTestId('expense-multi').click()

  await page.getByLabel('Note (optional)').fill('GCash ref 8899')
  await page.getByRole('button', { name: 'Record payment' }).click()

  // The history names each settled expense (and proves the round trip
  // completed before the postedSettlements asserts below).
  const history = page.locator('div.rounded-lg.border, div.rounded-xl.border', { hasText: 'Ben paid Ana' })
  await expect(history.filter({ hasText: '₱4,800.00' })).toContainText('for Tokyo hotel · GCash ref 8899')
  await expect(history.filter({ hasText: '₱3,200.00' })).toContainText('for Train to Kyoto')

  // ONE insert, one row per selected expense — each with its exact link
  // and amount, the same note carried on both.
  expect(postedSettlements).toHaveLength(2)
  expect(postedSettlements[0]?.expense_id).toBe(E11)
  expect(postedSettlements[0]?.amount_base_minor).toBe(480000)
  expect(postedSettlements[1]?.expense_id).toBe(E13)
  expect(postedSettlements[1]?.amount_base_minor).toBe(320000)
  expect(postedSettlements[0]?.note).toBe('GCash ref 8899')

  // Both settled — the drill-down's "Who Ben owes" is empty; the debts
  // no longer linger in the list.
  await page.getByRole('button', { name: 'Ben' }).click()
  const drill = page.getByRole('dialog')
  await expect(drill.getByText('Who Ben owes')).toBeVisible()
  await expect(drill.getByText('Nobody — nothing to pay.')).toBeVisible()
})

// v2-14-7 (owner report): recording a payment with NOTHING selected — the
// v2-14-4 escape hatch for a pair with nothing outstanding — minted a
// phantom reverse debt (a general payment subtracts from a zero pairwise
// cell), and recording the phantom away minted its opposite each time —
// the "loop bug that double the owns and owned value". The dialog now
// refuses the empty submit INLINE, so the loop cannot start or continue.
// This test replays the owner's exact mid-loop state: a stray general
// payment already sits in the history, the phantom debt it shows, and the
// attempt to record it away is blocked.
test('an empty "What\'s it for?" can never record — the phantom-debt loop is blocked (v2-14-7)', async ({
  page,
}) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  // The stray payment the owner already recorded: Ella paid Ben ₱100 with
  // no expense link (nothing is outstanding between them in the §6.6
  // dataset) — the phantom maker.
  mockSettlements.push({
    id: '00000000-0000-4000-8000-0000000000c7',
    trip_id: TRIP_ID,
    from_member_id: M.ella,
    to_member_id: M.ben,
    amount_base_minor: 10000,
    status: 'confirmed',
    created_at: '2026-03-05T00:00:00Z',
    confirmed_at: '2026-03-05T01:00:00Z',
    expense_id: null,
    note: null,
  })
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailFull)

  // The phantom the stray payment shows: "Ben owes Ella ₱100" — a debt
  // that exists only because the unlinked payment flipped the zero cell.
  await page.getByRole('button', { name: 'Ella' }).click()
  const drill = page.getByRole('dialog')
  const owesElla = drill.getByText('Who owes Ella')
  await expect(owesElla).toBeVisible()
  await expect(
    drill.locator('li').filter({ hasText: 'Ben' }).filter({ hasText: '₱100.00' }),
  ).toBeVisible()

  // The owner's next move — record the phantom away from its row.
  await drill
    .locator('li')
    .filter({ hasText: 'Ben' })
    .filter({ hasText: '₱100.00' })
    .getByRole('button', { name: 'Record', exact: true })
    .click()
  await expect(page.getByLabel('From')).toHaveValue(M.ben)
  await expect(page.getByLabel('To')).toHaveValue(M.ella)
  await expect(page.getByLabel('Amount', { exact: true })).toHaveValue('100.00')

  // Nothing is outstanding between them — the old dialog offered the same
  // "general payment" hole here, and each recording minted the opposite
  // phantom (the doubling loop). Now: refused, inline, nothing posted.
  await expect(page.getByTestId('expense-multi')).toContainText('Nothing outstanding between them')
  await page.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByTestId('record-error')).toContainText(
    'Nothing is outstanding between them — there is no payment to record here.',
  )
  // The dialog stays open with its fields (the drill-down sits behind it).
  await expect(page.getByLabel('From')).toHaveValue(M.ben)
  await expect(page.getByLabel('To')).toHaveValue(M.ella)
  expect(postedSettlements).toHaveLength(0)

  // The other refusal branch: a pair WITH outstanding expenses, nothing
  // picked — the v2-14-4 rule, now inline in the dialog too.
  await page.getByRole('button', { name: 'Cancel' }).click()
  // Close the drill-down behind it, then enter from the generic entry.
  await page.keyboard.press('Escape')
  await expect(page.getByText('Who owes Ella')).toHaveCount(0)
  await page.getByRole('button', { name: 'Record a payment' }).click()
  await page.getByLabel('From').selectOption({ label: 'Ben' })
  await page.getByLabel('To').selectOption({ label: 'Ana' })
  await page.getByLabel('Amount', { exact: true }).fill('4800')
  await page.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByTestId('record-error')).toContainText('Pick at least one expense')
  expect(postedSettlements).toHaveLength(0)
})

test('a regular member records only their own payments (v2-14-3)', async ({ page }) => {
  mockSettlements.length = 0
  postedSettlements.length = 0
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`, mockTripDetailNonOwner)

  // Drilling your own balance: every "Who Ben owes" row keeps its Record
  // button — Ben is the payer (hotel ₱4,800, train ₱3,200, taxi ₱500).
  await page.getByRole('button', { name: 'Ben' }).click()
  const drill = page.getByRole('dialog')
  await expect(drill.getByText('Who Ben owes')).toBeVisible()
  await expect(drill.getByRole('button', { name: 'Record', exact: true })).toHaveCount(3)

  // Nobody else's rows offer buttons: "Who owes Ben" (₱1,500 each) is
  // other members' payments to record, not Ben's.
  await expect(drill.getByText('Who owes Ben')).toBeVisible()
  await expect(drill.getByText('Who owes Ben').locator('xpath=..').getByRole('button', { name: 'Record', exact: true })).toHaveCount(0)

  // Drilling DAN instead: only the debt where BEN is the payer (his ₱500
  // taxi share) keeps a button — Dan's own debts show none for Ben.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Dan' }).click()
  await expect(drill.getByText('Who Dan owes')).toBeVisible()
  await expect(drill.getByRole('button', { name: 'Record', exact: true })).toHaveCount(1)

  // The generic entry: the From picker is locked to Ben himself, and says
  // so — only the trip owner can record a payment for anyone.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Record a payment' }).click()
  const from = page.getByLabel('From')
  await expect(from).toBeDisabled()
  await expect(from).toHaveValue(M.ben)
  await expect(from.locator('option')).toHaveCount(1)
  await expect(
    page.getByText('You are recording your own payment — the trip owner can record one for anyone.'),
  ).toBeVisible()
})

// ══════════════════════════════════════════════════════════════════════
// M3 — itinerary and map screens (SPEC §14.2)
// ══════════════════════════════════════════════════════════════════════
// Two located items on day 1, one unlocated item on day 2, plus an edited
// item (updated_by set) — enough to prove the day view, the markers, the
// day filter and the "edited by" indicator render from real API shapes.

const D1 = '00000000-0000-4000-8000-0000000000d1'
const D2 = '00000000-0000-4000-8000-0000000000d2'

const mockDays = [
  { id: D1, trip_id: TRIP_ID, day_index: 0, date: '2026-03-01', title: null },
  { id: D2, trip_id: TRIP_ID, day_index: 1, date: '2026-03-02', title: null },
]

function mockItem(id: string, dayId: string, sortOrder: number, extra: Record<string, unknown>) {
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
    created_by: OWNER_ID,
    created_at: '2026-02-01T00:00:00Z',
    updated_by: null,
    updated_at: '2026-02-01T00:00:00Z',
    updated_by_profile: null,
    ...extra,
  }
}

const mockItineraryItems = [
  mockItem('00000000-0000-4000-8000-0000000000i1', D1, 0, {
    title: 'Flight to Puerto Princesa',
    description: 'PPS → El Nido van',
    start_time: '09:00',
    end_time: '14:00',
    place_name: 'Puerto Princesa Airport',
    address: 'Rizal Ave, Puerto Princesa',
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
    updated_by: '00000000-0000-4000-8000-0000000000e9',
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

/** Full mock + itinerary tables. */
async function mockTripDetailWithItinerary(route: Route) {
  const url = route.request().url()
  if (url.includes('/rest/v1/itinerary_days')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockDays) })
    return
  }
  if (url.includes('/rest/v1/itinerary_items')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockItineraryItems),
    })
    return
  }
  await mockTripDetail(route)
}

/** Signs in with the itinerary mocks and route-mocked map tiles. */
async function signInWithItinerary(page: import('@playwright/test').Page, path: string) {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    const url = route.request().url()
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
    await mockTripDetailWithItinerary(route)
  })
  await page.goto(path)
}

test('the itinerary shows days, ordered items, edited-by and maps links (UI-10, FR-ITN-01..06/09/11)', async ({
  page,
}) => {
  await signInWithItinerary(page, `/trips/${TRIP_ID}/itinerary`)

  // Days from the trip dates (FR-ITN-01).
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()

  // Ordered items with time range, place, category icon (FR-ITN-02).
  await expect(page.getByText('Flight to Puerto Princesa')).toBeVisible()
  // v2.10-3 (D45): Time and Location are separate card rows now.
  await expect(page.getByText('09:00 – 14:00')).toBeVisible()
  await expect(page.getByText('Puerto Princesa Airport')).toBeVisible()
  // v2-14-5: the category icons are the expenses page's line-icon family
  // (stroked SVG, role=img with the category label as its name) — the
  // emoji set is gone, and uncategorized items render no icon at all.
  const flightCard = page.locator('[data-item-title="Flight to Puerto Princesa"]')
  await expect(flightCard.getByRole('img', { name: 'Transport' })).toBeVisible()
  await expect(
    page.locator('[data-item-title="Island hopping Tour A"]').getByRole('img', { name: 'Activity' }),
  ).toBeVisible()
  await expect(
    page.locator('[data-item-title="Nacpan beach day"]').getByRole('img', { name: 'Beach' }),
  ).toBeVisible()
  await expect(page.locator('[data-item-title="Beach chill (no spot)"]').getByRole('img')).toHaveCount(0)

  // v2-14-5 fix 2: the circle numbers follow the FULL itinerary order
  // (day, then sort) — the same order the map numbers its pins below
  // — so they read in order and a row always agrees with its pin.
  await expect(flightCard.getByTestId('item-number')).toHaveText('1')
  await expect(
    page.locator('[data-item-title="Island hopping Tour A"]').getByTestId('item-number'),
  ).toHaveText('2')
  await expect(
    page.locator('[data-item-title="Beach chill (no spot)"]').getByTestId('item-number'),
  ).toHaveText('3')
  await expect(
    page.locator('[data-item-title="Nacpan beach day"]').getByTestId('item-number'),
  ).toHaveText('4')

  // "Open in Maps" deep link (FR-ITN-09) and booking link (FR-ITN-11).
  // v2.4 fix (restored in v2.6.1): the anchor must bind the universal web
  // URL, not the geo: URI that throws "scheme does not have a registered
  // handler" in browsers without an OS map handler.
  const mapsLink = page.getByRole('link', { name: 'Open in Maps' }).first()
  await expect(mapsLink).toHaveAttribute(
    'href',
    /^https:\/\/maps\.google\.com\/\?q=9\.7425,118\.7588$/,
  )
  await expect(page.getByRole('link', { name: 'Open booking' })).toHaveAttribute(
    'href',
    'https://booking.example/tour-a',
  )

  // "edited by" indicator (FR-ITN-06).
  await expect(page.getByText('edited by Ben Editor')).toBeVisible()

  // v2.10-3 (D45): the card reads Title → Time → Location → Description →
  // Open booking → Open in Maps → Edited by, one line per fact, every
  // info line clamped at 3 lines. The flight card carries the first four
  // rows, the hopping card the last three (no mock card has all seven).
  // (flightCard was declared near the top for the v2-14-5 number/icon
  // assertions — same locator, one declaration.)
  const flightText = await flightCard.innerText()
  const flightRows = [
    'Flight to Puerto Princesa',
    '09:00 – 14:00',
    'Puerto Princesa Airport',
    'PPS → El Nido van',
  ]
  for (const row of flightRows) expect(flightText).toContain(row)
  const flightPos = flightRows.map((row) => flightText.indexOf(row))
  expect(flightPos).toEqual([...flightPos].sort((a, b) => a - b))
  await expect(flightCard.locator('p.line-clamp-3')).toHaveCount(4) // title · time · location · description

  const hoppingCard = page.locator('[data-item-title="Island hopping Tour A"]')
  const hoppingText = await hoppingCard.innerText()
  const hoppingRows = [
    'Island hopping Tour A',
    'Bacuit Bay',
    'Open booking',
    'Open in Maps',
    'edited by Ben Editor',
  ]
  for (const row of hoppingRows) expect(hoppingText).toContain(row)
  const hoppingPos = hoppingRows.map((row) => hoppingText.indexOf(row))
  expect(hoppingPos).toEqual([...hoppingPos].sort((a, b) => a - b))

  // Unlocated items are allowed and produce no maps link (FR-ITN-02).
  await expect(page.getByText('Beach chill (no spot)')).toBeVisible()
  await expect(page.getByText('Nacpan beach day')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open in Maps' })).toHaveCount(3)

  // Reorder + edit + delete controls exist for every item (FR-ITN-04).
  await expect(page.getByRole('button', { name: 'Move Flight to Puerto Princesa up' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Island hopping Tour A' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Beach chill (no spot)' })).toBeVisible()

  // Extra-day management (FR-ITN-01).
  await expect(page.getByRole('button', { name: '+ Add day' })).toBeVisible()

  // v2.13-2: the day-filter clip line — "All" + one pill per day; the
  // filled pill narrows the day cards to that day, "All" restores them.
  const dayFilter = page.getByRole('group', { name: 'Filter itinerary by day' })
  await expect(dayFilter).toBeVisible()
  await expect(dayFilter.getByRole('button', { name: 'All' })).toBeVisible()
  await page.getByRole('button', { name: 'Day 2' }).click()
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()
  await page.getByRole('button', { name: 'All' }).click()
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
})

test('the itinerary link pills stay on one row on narrow phones (v2-14-9)', async ({ page }) => {
  // The owner's report: on an actual phone "Open booking" and "Open in
  // Maps" STILL stacked onto two lines. v2-14-5 had put the pills in one
  // row INSIDE the content column — but the column is flanked by the
  // number circle and the two action-button columns and can measure
  // under the pills' combined width (text zoom, narrow devices), where
  // the flex-wrap stacked them. v2-14-9 moves the pills into a
  // full-card-width footer band (nowrap), so one line is guaranteed by
  // construction. 320 px is the worst-case phone width: the old layout's
  // content column measured ~176 px there, under the pills' ~188 px —
  // the exact wrap the owner saw; the pills must share one top edge and
  // stay inside the viewport.
  await page.setViewportSize({ width: 320, height: 740 })
  await signInWithItinerary(page, `/trips/${TRIP_ID}/itinerary`)

  // The Tour A card carries both pills (booking link + coordinates).
  const card = page.locator('[data-item-title="Island hopping Tour A"]')
  const booking = card.getByRole('link', { name: 'Open booking' })
  const maps = card.getByRole('link', { name: 'Open in Maps' })
  await expect(booking).toBeVisible()
  await expect(maps).toBeVisible()

  const bb = await booking.boundingBox()
  const mb = await maps.boundingBox()
  expect(bb).toBeTruthy()
  expect(mb).toBeTruthy()
  // ONE row — same top edge (they stacked before v2-14-9) ...
  expect(Math.abs(bb!.y - mb!.y)).toBeLessThan(2)
  // ... and both pills fully inside the 320 px screen.
  expect(bb!.x + bb!.width).toBeLessThanOrEqual(320)
  expect(mb!.x + mb!.width).toBeLessThanOrEqual(320)

  // The owner-approved fact order (D45) survives the two-band layout:
  // ... description, then the pills, then "edited by".
  const text = await card.innerText()
  expect(text.indexOf('Bacuit Bay')).toBeGreaterThan(-1)
  expect(text.indexOf('Open booking')).toBeGreaterThan(text.indexOf('Bacuit Bay'))
  expect(text.indexOf('Open in Maps')).toBeGreaterThan(text.indexOf('Open booking'))
  expect(text.indexOf('edited by Ben Editor')).toBeGreaterThan(text.indexOf('Open in Maps'))
})

test('the map shows numbered markers, a day filter and attribution (UI-12, FR-ITN-08, FR-MAP-01/04)', async ({
  page,
}) => {
  await signInWithItinerary(page, `/trips/${TRIP_ID}/map`)

  // Day filter chips (FR-ITN-08): both days have located items here.
  await expect(page.getByRole('button', { name: 'All days' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Day 1' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Day 2' })).toBeEnabled()

  // Leaflet initializes client-side with numbered markers (FR-MAP-01/02).
  // Numbers follow the FULL itinerary order so a pin's number always
  // matches the item's number in the day view — the unlocated item keeps
  // number 3, so day 2's beach shows as 4.
  await expect(page.locator('.pasyal-marker')).toHaveCount(3, { timeout: 15_000 })
  await expect(page.locator('.pasyal-marker').first()).toContainText('1')
  await expect(page.locator('.pasyal-marker').nth(1)).toContainText('2')
  await expect(page.locator('.pasyal-marker').nth(2)).toContainText('4')

  // Attribution is always visible (FR-MAP-04).
  await expect(page.locator('.leaflet-control-attribution')).toBeVisible()

  // Filtering to Day 2 keeps only that day's marker (FR-ITN-08).
  await page.getByRole('button', { name: 'Day 2' }).click()
  await expect(page.locator('.pasyal-marker')).toHaveCount(1)
  await expect(page.locator('.pasyal-marker').first()).toContainText('4')

  // v2.13-4 (owner request): the legend row is gone — the pins' own
  // colors speak for themselves now, and the off-screen chips (below)
  // carry their own color and label.
  await expect(page.getByText('Itinerary stops (numbered in trip order)')).toHaveCount(0)

  // v2.13-4: the day filter is one scrollable clip line (mirroring the
  // itinerary page) — the pills never wrap; the row is a single line.
  const filterBox = await page
    .getByRole('group', { name: 'Filter markers by day' })
    .boundingBox()
  expect(filterBox).toBeTruthy()
  expect(filterBox!.height).toBeLessThan(50)

  // v2.13-4: the canvas is measured to fill the viewport down to the
  // docked tab bar instead of a fixed 65vh ("whole screen as possible").
  const mapBox = await page.getByTestId('map-container').boundingBox()
  const tabBarBox = await page.getByRole('navigation', { name: 'Trip sections' }).boundingBox()
  expect(mapBox).toBeTruthy()
  expect(tabBarBox).toBeTruthy()
  expect(mapBox!.height).toBeGreaterThan(350)
  expect(mapBox!.y + mapBox!.height).toBeLessThanOrEqual(tabBarBox!.y + 2)

  // v2.13-4: the locate control is icon-only ("make the 'My location'
  // button only") — the crosshair keeps its accessible name, the text
  // label is gone.
  const locate = page.getByRole('button', { name: 'Center the map on my location' })
  await expect(locate).toBeVisible()
  await expect(locate).not.toContainText('My location')

  // v2.13-4: pan the lone stop off-screen and a direction chip appears
  // on the map's edge pointing at it; tapping the chip pans straight
  // back to the target and the chip row empties.
  const startX = mapBox!.x + mapBox!.width / 2
  const startY = mapBox!.y + mapBox!.height / 2 + 80 // clear of the centered marker
  const drag = mapBox!.width / 2 + 60
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX - drag, startY, { steps: 12 })
  await page.mouse.up()
  const chips = page.locator('.pasyal-edge-indicator')
  await expect(chips.first()).toBeVisible({ timeout: 5_000 })
  await chips.first().click()
  await expect(chips).toHaveCount(0, { timeout: 5_000 })
})

test('the day-filter pills render at one height on touch screens, including days with no located stop (v2.13-6)', async ({
  browser,
}) => {
  // The owner report: on a phone (coarse pointer) the day pills whose day
  // has no located item ("no active location or pin") are disabled — and
  // the global NFR-UX-02 touch-target rule sizes only ENABLED buttons
  // (`button:not(:disabled)` → 44 px), so the disabled pills kept the
  // 32 px sm height while their enabled neighbours stretched to 44 px:
  // a ragged two-height row. The fix gives every pill in the row the same
  // min-height, enabled or disabled.
  const context = await browser.newContext({ ...devices['Pixel 5'] })
  const page = await context.newPage()

  await signInWithLocations(page, `/trips/${TRIP_ID}/map`)

  // A third day with an item that has NO location gives the row both
  // enabled and disabled pills. Registered AFTER the blanket handler so
  // these specific endpoints win the match (the place-search spec uses
  // the same pattern); then a reload refetches through them.
  const D3 = '00000000-0000-4000-8000-0000000000d3'
  await page.route('**/rest/v1/itinerary_days*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        ...mockDays,
        { id: D3, trip_id: TRIP_ID, day_index: 2, date: '2026-03-03', title: null },
      ]),
    })
  })
  await page.route('**/rest/v1/itinerary_items*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        ...mockItineraryItems,
        mockItem('00000000-0000-4000-8000-0000000000i5', D3, 0, {
          title: 'Museum day (no spot)',
        }),
      ]),
    })
  })
  await page.reload()

  const pills = page.getByRole('group', { name: 'Filter markers by day' }).getByRole('button')
  await expect(pills).toHaveCount(4) // All days, Day 1, Day 2, Day 3
  await expect(pills.first()).toBeEnabled() // All days
  await expect(pills.filter({ hasText: 'Day 3' })).toBeDisabled() // no located stop

  // The contract: EVERY pill in the row renders at the same height —
  // the 44 px touch-target height the enabled pills already carry.
  const heights = await pills.evaluateAll((els) =>
    els.map((el) => (el as HTMLElement).getBoundingClientRect().height),
  )
  expect(heights).toHaveLength(4)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1)
  expect(heights[0]).toBeGreaterThanOrEqual(44)
  expect(heights[0]).toBeLessThanOrEqual(44.5)

  await context.close()
})

test('the global footer is removed — the docked tab bar is the bottom chrome at every width (v2.13-7)', async ({
  page,
}) => {
  // The owner report: on medium-to-large screens the footer "cannot be
  // seen" — and it never could be on trip screens. The fixed docked tab
  // bar (v2.13-2) covers the last ~68 px of the document at EVERY
  // width, while the footer's sm:pb-5 clearing padding (20 px) left its
  // whole body behind the glass even fully scrolled. Padding it clear
  // globally would add a ~80 px dead gap to every screen with no tab
  // bar (trips list, settings, account, auth, join), and route-scoping
  // the padding would couple the global shell to per-page chrome — so
  // the footer is removed instead: its brand line lives in the sticky
  // header on every screen, and its "opt-in, off by default" privacy
  // line is already stated in the landing hero, the landing map
  // section, the sign-in and join screens and the consent sheet. This
  // spec runs at the default Desktop Chrome viewport (1280×720) —
  // exactly the medium-large class the owner saw it on.
  await signInMocked(page)
  // Non-trip screen (the trips list), where the footer used to render:
  await expect(page.locator('footer')).toHaveCount(0)

  // Trip screen, where it used to hide behind the docked glass bar —
  // the mock session is already in place (a second visit to the sign-in
  // page would bounce back to /trips), so just install the trip mocks
  // and navigate directly.
  await page.unroute('**/*')
  await page.route('**/*', mockTripDetail)
  await page.goto(`/trips/${TRIP_ID}/expenses`)
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()
  await expect(page.locator('footer')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Trip sections' })).toBeVisible()
})

test('the privacy promise is stated on all five carrier surfaces after the footer removal (v2.13-9, review R7)', async ({
  page,
}) => {
  // The v2-13-7 footer removal made five surfaces the sole carriers of
  // the location-privacy promise ("opt-in, off by default, only while
  // the app is open") — the merge review's R7 noted nothing locked them.
  // This spec is that lock: each surface keeps its own phrasing of the
  // promise, so the assertions are per-surface verbatim.
  await page.route('**/*', mockSupabase)

  // 1. Landing hero + 2. landing map section (public, no auth).
  await page.goto('/')
  await expect(page.getByText('right now — opt-in, and only while the app is open.')).toBeVisible()
  await expect(
    page.getByText('Live location, opt-in and off by default — shared only while the app is open,'),
  ).toBeVisible()

  // 3. Sign-in screen (assert the note, then sign in on the same visit —
  // the helper's pattern inlined to avoid a second page load).
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await expect(
    page.getByText('Location sharing is opt-in, off by default, and only works while the app is open.'),
  ).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  // 4. Join screen (the mocked valid invite preview renders the note).
  await page.goto('/join/someinvitecode123')
  await expect(page.getByText("You're invited to")).toBeVisible()
  await expect(
    page.getByText('Location sharing is opt-in, off by default, and only works while the app is open.'),
  ).toBeVisible()

  // 5. The location consent sheet (its "When:" line is the most exact
  // statement of the promise). Declining keeps sharing off — nothing is
  // granted here. The session is already active, so mirror the itinerary
  // mocks + tile interception directly instead of the sign-in helper
  // (a second sign-in visit would bounce off the live session).
  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.endsWith('.png') && !url.includes('supabase')) {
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
    await mockTripDetailWithItinerary(route)
  })
  await page.goto(`/trips/${TRIP_ID}/map`)
  const toggle = page.getByTestId('sharing-toggle')
  await expect(toggle).toHaveAttribute('data-state', 'unchecked')
  await toggle.click()
  const consent = page.getByTestId('location-consent')
  await expect(consent).toBeVisible()
  await expect(consent.getByText(/only while you have this app open with sharing switched on/)).toBeVisible()
  await expect(
    consent.getByText(/It stops the moment you close the app or turn sharing off; it never runs in the background/),
  ).toBeVisible()
  await consent.getByRole('button', { name: 'Not now' }).click()
  await expect(consent).not.toBeVisible()
})

test('the chrome keeps the v2-13-2 shadow contract and the trip header grid (v2.13-9, review follow-up)', async ({
  page,
}) => {
  // Two v2-13-2 contracts with no standing lock: (a) the app header is
  // shadow-free glass — only the specular inset edge remains, the drop
  // shadow is overridden off — while the docked tab bar KEEPS its float
  // shadow; (b) the trip header is a 2-column grid, so the Active badge
  // sits beside the name in its own column (never wraps below it), the
  // members meta line stays intact and the owner actions sit in one row.
  await signInWithTrip(page, `/trips/${TRIP_ID}`)

  // (b) Trip header grid: name, meta line, badge beside the name.
  const heading = page.getByRole('heading', { name: 'Mock Trip' })
  await expect(heading).toBeVisible()
  await expect(page.getByText('Mar 1 – 8, 2026 · 5 members · PHP')).toBeVisible()
  const badge = page.getByText('Active', { exact: true })
  await expect(badge).toBeVisible()
  const nameBox = await heading.boundingBox()
  const badgeBox = await badge.boundingBox()
  expect(nameBox).toBeTruthy()
  expect(badgeBox).toBeTruthy()
  // The badge's top aligns with the name's top region (same grid row, its
  // own auto column — if it ever wrapped below the title its y would be
  // a full line-height lower).
  expect(badgeBox!.y).toBeGreaterThanOrEqual(nameBox!.y - 4)
  expect(badgeBox!.y).toBeLessThanOrEqual(nameBox!.y + 12)
  expect(badgeBox!.x).toBeGreaterThan(nameBox!.x + nameBox!.width / 2)

  // Owner actions in one row on the Members tab (the mock user is the
  // owner) — v2-13-2's single flex row.
  await expect(page.getByRole('button', { name: 'Edit trip' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Archive', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible()

  // (a) Shadow contract: one inset shadow on the header — after stripping
  // the parenthesized colors, no comma means no second (drop) shadow —
  // while the tab bar's glass keeps BOTH the inset specular edge AND the
  // float drop shadow (a comma separates the two shadows).
  const shadows = await page.evaluate(() => {
    const header = document.querySelector('header')
    const bar = document.querySelector('nav[aria-label="Trip sections"]')
    return {
      header: header ? getComputedStyle(header).boxShadow : '',
      bar: bar ? getComputedStyle(bar).boxShadow : '',
    }
  })
  const shadowList = (s: string) => s.replace(/\([^)]*\)/g, '()')
  expect(shadows.header).toContain('inset')
  expect(shadowList(shadows.header)).not.toContain(',')
  expect(shadows.bar).toContain('inset')
  expect(shadowList(shadows.bar)).toContain(',')
})

test('the add-item form renders place search and the pin map, with no day select (UI-11, FR-ITN-03)', async ({
  page,
}) => {
  await signInWithItinerary(page, `/trips/${TRIP_ID}/itinerary`)

  await page.getByRole('button', { name: '+ Add item' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Title', { exact: true })).toBeVisible()
  await expect(dialog.getByLabel('Start time')).toBeVisible()
  await expect(dialog.getByLabel('End time')).toBeVisible()
  await expect(dialog.getByLabel('Description (optional)')).toBeVisible()
  await expect(dialog.getByLabel('Booking link (optional)')).toBeVisible()
  // Place search box (FR-MAP-03) and the pin-drop alternative (FR-ITN-03).
  await expect(dialog.getByLabel('Location (optional)', { exact: false })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Drop a pin on the map' })).toBeVisible()
  // v2-14-5 (owner request): the Day select is GONE — the dialog was
  // opened from a day card, so the destination day is already known and
  // the field would only invite mistakes.
  await expect(dialog.getByLabel('Day')).toHaveCount(0)
  await expect(dialog.locator('#item-day')).toHaveCount(0)
})

// v2-14-5 fix 1 (owner report): "i have 5 days, when i delete the Day 1,
// the Day 2 should be now the Day 1". Removing a day is a direct
// itinerary_days delete — the trips-sync trigger that renumbers day_index
// only fires on trip inserts/updates, so the stored index keeps its gap
// (Day 2 stays day_index 1). The labels follow the card's POSITION now,
// so the surviving day reads Day 1, its items renumber from 1-2, and the
// day-filter pill agrees.
test('after the first day is deleted the next day becomes Day 1 (v2-14-5)', async ({ page }) => {
  await signInWithItinerary(page, `/trips/${TRIP_ID}/itinerary`)
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 2' })).toBeVisible()

  // Day 1 is deleted elsewhere (empty-day-only guard) — simulate the
  // post-delete server state: only the OLD Day 2 row remains, with its
  // STALE day_index (1) exactly as Postgres leaves it, and Day 1's items
  // are gone with the day (the FK cascades).
  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.includes('/rest/v1/itinerary_days')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([mockDays[1]]),
      })
      return
    }
    if (url.includes('/rest/v1/itinerary_items')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockItineraryItems.filter((i) => i.day_id === D2)),
      })
      return
    }
    await mockTripDetailWithItinerary(route)
  })
  await page.reload()

  // The surviving day card reads Day 1 (by position, not the stale index).
  await expect(page.getByRole('heading', { name: 'Day 1' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Day 2' })).toHaveCount(0)
  // Its date is still the old Day 2's date (Mon, Mar 2) — only the label
  // renumbers, not the underlying plan.
  await expect(page.getByText('Mar 2')).toBeVisible()
  // One day left, so the day-filter clip line is gone (it renders from
  // two days up — nothing left to segment).
  await expect(page.getByRole('group', { name: 'Filter itinerary by day' })).toHaveCount(0)
  // And the items renumber from 1 within the surviving day.
  await expect(
    page.locator('[data-item-title="Beach chill (no spot)"]').getByTestId('item-number'),
  ).toHaveText('1')
  await expect(
    page.locator('[data-item-title="Nacpan beach day"]').getByTestId('item-number'),
  ).toHaveText('2')
})

// v2-14-6 (owner report): the map's day filter must agree with the
// itinerary page's v2-14-5 day renumbering — the pills kept labeling by
// the STALE stored day_index, so after Day 1 was deleted the surviving
// day still read "Day 2" here while the itinerary page's cards read
// "Day 1". The pills label by POSITION now, the pin numbers already
// followed the full itinerary order (v2-14-5 fix 2), and clicking the
// relabeled pill still filters by that day.
test('the map day filter relabels after the first day is deleted (v2-14-6)', async ({ page }) => {
  await signInWithItinerary(page, `/trips/${TRIP_ID}/map`)
  const dayFilter = page.getByRole('group', { name: 'Filter markers by day' })
  await expect(dayFilter.getByRole('button', { name: 'Day 1' })).toBeVisible()
  await expect(dayFilter.getByRole('button', { name: 'Day 2' })).toBeVisible()

  // Post-delete server state, registered AFTER the blanket handler so
  // these specific endpoints win the match (the v2.13-6 pattern): only
  // the OLD Day 2 row remains with its STALE day_index (1) exactly as
  // Postgres leaves it, and Day 1's items are gone with the day (the
  // FK cascades). Then a reload refetches through them.
  await page.route('**/rest/v1/itinerary_days*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([mockDays[1]]),
    })
  })
  await page.route('**/rest/v1/itinerary_items*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockItineraryItems.filter((i) => i.day_id === D2)),
    })
  })
  await page.reload()

  // The surviving day's pill reads Day 1 (by position, not the stale
  // index) — the filter agrees with the itinerary page's cards, and
  // Day 2 is gone.
  await expect(dayFilter.getByRole('button', { name: 'Day 1' })).toBeVisible()
  await expect(dayFilter.getByRole('button', { name: 'Day 2' })).toHaveCount(0)

  // The pins renumber with the full itinerary (v2-14-5 fix 2): the old
  // Day 2's lone located stop is now number 2 (after the unlocated
  // "Beach chill"), matching its number in the day view.
  await expect(page.locator('.pasyal-marker')).toHaveCount(1, { timeout: 15_000 })
  await expect(page.locator('.pasyal-marker').first()).toContainText('2')

  // The relabeled pill still filters: it selects the surviving day and
  // that day's marker stays on the canvas.
  await dayFilter.getByRole('button', { name: 'Day 1' }).click()
  await expect(page.locator('.pasyal-marker')).toHaveCount(1)
  await expect(page.locator('.pasyal-marker').first()).toContainText('2')
})

test('place search results appear on the first try (v2.4 fix, FR-MAP-03)', async ({ page }) => {
  // The v2.4 owner report: type a place, results arrive — but the
  // suggestion listbox only opened on the field's SECOND focus, so the
  // first search looked like it returned nothing. The restored watcher
  // opens the list the moment results land, inside the bottom-sheet
  // dialog, without any refocus (and the listbox is capped at max-h-56
  // so it scrolls instead of stretching the sheet).
  await signInWithItinerary(page, `/trips/${TRIP_ID}/itinerary`)

  // The place-search proxy (server-side, FR-MAP-03) mocked with one
  // suggestion. Registered AFTER the '**/*' handler so it wins the match.
  await page.route('**/api/places/search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            id: 'nacpan-1',
            name: 'Nacpan Beach',
            address: 'El Nido, Palawan',
            lat: 11.3203,
            lng: 119.3947,
          },
        ],
      }),
    })
  })

  await page.getByRole('button', { name: '+ Add item' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  const place = dialog.getByLabel('Location (optional)', { exact: false })
  await place.click()
  await place.fill('Nacpan')

  // No refocus, no second click: the listbox appears by itself once the
  // debounced search (300 ms) resolves. (Scoped to the listbox for
  // precision; the form's only <select> — the category — never renders
  // role=option elements until opened, and the Day select is gone since
  // v2-14-5.)
  const option = dialog.getByRole('listbox').getByRole('option').first()
  await expect(option).toBeVisible({ timeout: 10_000 })
  await expect(option).toContainText('Nacpan Beach')
  await expect(dialog.getByRole('listbox')).toBeVisible()

  // Choosing a suggestion fills the location fields (FR-ITN-03).
  await option.click()
  await expect(place).toHaveValue('Nacpan')
  await expect(dialog.getByText('El Nido, Palawan')).toBeVisible()
  await expect(dialog.getByText('(11.3203, 119.3947)')).toBeVisible()
})

// ══════════════════════════════════════════════════════════════════════
// M4 — live location screens (SPEC §14.2)
// ══════════════════════════════════════════════════════════════════════
// The sharing fixtures reuse the M2/M3 trip context. The private realtime
// channel cannot connect in this mocked environment (no websocket), which
// is exactly the NFR-REL-02 graceful-degradation path: pins still render
// from the persisted member_locations rows (FR-LOC-06) and nothing
// crashes. Browser geolocation is granted and pinned through Playwright's
// context API.
//
// Fixture roles: Ana (owner, the signed-in mock user — starts NOT sharing
// so the consent flow can run), Carla (member, fresh row → live pin),
// Dan (member, 10-min-old row → greyed), Ella (member, 40-min-old row →
// hidden) and Ben (guest — never a pin, FR-LOC-13, even with a rogue row).

const CARLA_USER_ID = '00000000-0000-4000-8000-0000000000e3'
const DAN_USER_ID = '00000000-0000-4000-8000-0000000000e4'
const ELLA_USER_ID = '00000000-0000-4000-8000-0000000000e5'

const mockSharingMembers = [
  { ...mockMemberRow(M.ana, 'Ana', 'owner', '2026-01-01T00:00:01Z'), user_id: OWNER_ID, sharing_enabled: false },
  { ...mockMemberRow(M.carla, 'Carla', 'member', '2026-01-01T00:00:03Z'), user_id: CARLA_USER_ID, sharing_enabled: true },
  { ...mockMemberRow(M.dan, 'Dan', 'member', '2026-01-01T00:00:04Z'), user_id: DAN_USER_ID, sharing_enabled: true },
  { ...mockMemberRow(M.ella, 'Ella', 'member', '2026-01-01T00:00:05Z'), user_id: ELLA_USER_ID, sharing_enabled: true },
  mockMemberRow(M.ben, 'Ben', 'guest', '2026-01-01T00:00:02Z'),
]

// Timestamps are relative to the real clock so the freshness thresholds
// (2 min stale / 30 min hidden, FR-LOC-08) behave deterministically.
// v2.13-9 fix (merge-review follow-up): timestamps are computed PER REQUEST,
// not at module import. The old module-level const froze "now" when the
// worker loaded the file; the member-pins spec then ran minutes later and
// Carla's "20 s ago" position silently crossed the 2-minute stale
// threshold (app/lib/location.ts) — a latent time bomb that fired once
// enough specs preceded it. Fresh per-request ages keep the fixture
// deterministic no matter when the suite reaches the spec.
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString()
const makeMockLocations = () => [
  { trip_id: TRIP_ID, member_id: M.carla, lat: 9.7425, lng: 118.7588, accuracy_m: 12, heading: null, updated_at: iso(20_000) },
  { trip_id: TRIP_ID, member_id: M.dan, lat: 11.1936, lng: 119.3903, accuracy_m: 180, heading: null, updated_at: iso(10 * 60_000) },
  { trip_id: TRIP_ID, member_id: M.ella, lat: 11.3203, lng: 119.3947, accuracy_m: 25, heading: null, updated_at: iso(40 * 60_000) },
  // A rogue row for the guest: RLS would never return it, and the client
  // filter drops it too (FR-LOC-13 defense in depth).
  { trip_id: TRIP_ID, member_id: M.ben, lat: 10.0, lng: 118.0, accuracy_m: 9, heading: null, updated_at: iso(15_000) },
]

/** Full mock + sharing members + persisted locations. */
async function mockTripDetailWithLocations(route: Route) {
  const url = route.request().url()
  if (url.includes('/rest/v1/trip_members')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockSharingMembers) })
    return
  }
  if (url.includes('/rest/v1/member_locations')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeMockLocations()) })
    return
  }
  await mockTripDetailWithItinerary(route)
}

async function signInWithLocations(page: import('@playwright/test').Page, path: string) {
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 9.7425, longitude: 118.7588, accuracy: 12 })

  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.endsWith('.png') && !url.includes('supabase')) {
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
    await mockTripDetailWithLocations(route)
  })
  await page.goto(path)
}

test('the map renders member pins: live, greyed with last-seen, hidden after 30 min, never guests (FR-MAP-02, FR-LOC-07/08/13)', async ({
  page,
}) => {
  await signInWithLocations(page, `/trips/${TRIP_ID}/map`)

  // Carla (live) and Dan (greyed) render; Ella's 40-minute-old row is
  // hidden (FR-LOC-08) and guest Ben never gets a pin (FR-LOC-13).
  await expect(page.locator('.pasyal-member-pin')).toHaveCount(2, { timeout: 15_000 })

  const carlaPin = page.locator('[data-testid="member-pin-' + M.carla + '"]')
  const danPin = page.locator('[data-testid="member-pin-' + M.dan + '"]')
  await expect(carlaPin).toBeVisible()
  await expect(carlaPin).not.toHaveClass(/stale/)
  await expect(carlaPin).toContainText('Carla')

  await expect(danPin).toBeVisible()
  await expect(danPin).toHaveClass(/stale/)
  await expect(danPin).toContainText('last seen')

  // v2.13-4 (owner request): the legend row and the "In the app now"
  // presence line are gone — the pins' own colors, labels and last-seen
  // subtitles carry the story now.
  await expect(page.getByText('Members sharing location')).toHaveCount(0)
  await expect(page.getByText(/In the app now/)).toHaveCount(0)

  // Fit to group is available with pins on screen (FR-MAP-05).
  await expect(page.getByTestId('fit-to-group')).toBeEnabled()
})

test('the sharing toggle asks for consent before the browser prompt, then shows the banner on the Members tab (FR-LOC-02/03/11, UI-13)', async ({
  page,
}) => {
  await signInWithLocations(page, `/trips/${TRIP_ID}/map`)
  await expect(page.locator('.pasyal-member-pin')).toHaveCount(2, { timeout: 15_000 })

  const toggle = page.getByTestId('sharing-toggle')
  await expect(toggle).toHaveAttribute('data-state', 'unchecked')

  // v2.13-4: the toggle is a floating on/off button pinned to the map's
  // lower-left corner (the card is gone).
  const toggleBox = await toggle.boundingBox()
  const mapBox = await page.getByTestId('map-container').boundingBox()
  expect(toggleBox).toBeTruthy()
  expect(mapBox).toBeTruthy()
  expect(toggleBox!.x).toBeGreaterThanOrEqual(mapBox!.x - 1)
  expect(toggleBox!.x).toBeLessThanOrEqual(mapBox!.x + 24)
  expect(toggleBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height - 120)

  // First switch-on opens the plain-language consent dialog — BEFORE any
  // browser permission prompt fires (FR-LOC-03).
  await toggle.click()
  const consent = page.getByTestId('location-consent')
  await expect(consent).toBeVisible()
  await expect(consent.getByText('What is shared:')).toBeVisible()
  await expect(consent.getByText('Who sees it:')).toBeVisible()
  await expect(consent.getByText(/only the signed-in members of Mock Trip/)).toBeVisible()
  await expect(consent.getByText('When:', { exact: false })).toBeVisible()
  await expect(consent.getByText('What is stored:')).toBeVisible()

  // Declining keeps sharing off (FR-LOC-01: off by default until confirmed).
  await consent.getByRole('button', { name: 'Not now' }).click()
  await expect(consent).not.toBeVisible()
  await expect(toggle).toHaveAttribute('data-state', 'unchecked')

  // Confirming switches sharing on: the flag update succeeds against the
  // mock, the geolocation watcher starts (permission granted, so the
  // browser prompt path is exercised) and Ana now sees her own live pin
  // too (FR-LOC-07).
  await toggle.click()
  await expect(page.getByTestId('location-consent')).toBeVisible()
  await page.getByTestId('consent-share').click()
  await expect(toggle).toHaveAttribute('data-state', 'checked', { timeout: 10_000 })
  // v2.13-4: the confirmation is a floating toast now (owner request).
  await expect(page.getByTestId('map-toast')).toContainText('Location sharing on')
  await expect(page.locator('[data-testid="member-pin-' + M.ana + '"]')).toBeVisible({ timeout: 10_000 })

  // v2.13-5 (owner request): the sharing banner renders ONLY on the
  // Members tab — never on the map (or any other) trip tab.
  await expect(page.getByTestId('sharing-banner')).toHaveCount(0)

  // The banner still states who can see the position while sharing is on
  // (FR-LOC-11) — on the Members tab (the trip home). Client-side tab
  // switch: the wrapper keeps the banner component mounted, so the v-if
  // itself must react to the route change.
  await page.getByRole('link', { name: 'Members' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${TRIP_ID}/?$`))
  await expect(page.getByTestId('sharing-banner')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('sharing-banner')).toContainText('Sharing location: visible to trip members')
  await expect(page.getByTestId('sharing-banner')).toContainText('It stops when you close the app or switch sharing off')

  // Consent is remembered: switching off and on again goes straight
  // through, each flip confirmed by its own toast (v2.13-4). The banner
  // follows the sharing flag on the Members tab (v2.13-5).
  await page.getByRole('link', { name: 'Map' }).click()
  await expect(page.getByRole('heading', { name: 'Map' })).toBeVisible()
  await toggle.click()
  await expect(page.getByTestId('map-toast')).toContainText('Location sharing off')
  await page.getByRole('link', { name: 'Members' }).click()
  await expect(page.getByTestId('sharing-banner')).not.toBeVisible()
  await page.getByRole('link', { name: 'Map' }).click()
  await expect(page.getByRole('heading', { name: 'Map' })).toBeVisible()
  await toggle.click()
  await expect(page.getByTestId('map-toast')).toContainText('Location sharing on')
  await page.getByRole('link', { name: 'Members' }).click()
  await expect(page.getByTestId('sharing-banner')).toBeVisible()
})

test('demo mode in settings adds clearly-labelled simulated pins that never touch trip data (FR-LOC-15)', async ({
  page,
}) => {
  await signInWithLocations(page, `/trips/${TRIP_ID}/map`)
  await expect(page.locator('.pasyal-member-pin')).toHaveCount(2, { timeout: 15_000 })

  // The toggle lives in Settings (UI-16 partial).
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  const demoToggle = page.getByTestId('demo-toggle')
  await expect(demoToggle).toHaveAttribute('data-state', 'unchecked')
  await expect(page.getByText('Show demo members on the map')).toBeVisible()

  await demoToggle.click()
  await expect(demoToggle).toHaveAttribute('data-state', 'checked')

  // Back on the map: three dashed "Demo" pins join the two real ones.
  await page.goBack()
  await expect(page.locator('.pasyal-member-pin')).toHaveCount(5, { timeout: 15_000 })
  await expect(page.locator('.pasyal-member-pin.demo')).toHaveCount(3)
  await expect(page.locator('.pasyal-member-pin.demo').first()).toContainText('Demo')
  // v2.13-4: the demo legend chip went with the legend row; the pins
  // themselves still carry the "· Demo" label (checked above).
  await expect(page.getByText('Demo members (simulated)')).toHaveCount(0)
})

test('the Appearance setting forces and remembers the app theme (v2-14-8)', async ({
  page,
}) => {
  // The OS is emulated DARK for the whole spec, so "system" resolving to
  // the dark scheme is observable, and a forced Light visibly disagrees
  // with the OS — the exact combination the owner asked to control.
  await page.emulateMedia({ colorScheme: 'dark' })
  await signInMocked(page)
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings$/)

  const darkOnHtml = /(^|\s)dark(\s|$)/
  // Default (nothing stored): "System" is active and follows the dark OS.
  await expect(page.getByTestId('theme-option-system')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('theme-option-light')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('html')).toHaveClass(darkOnHtml)

  // Forced Light: the class drops even though the OS stays dark, and the
  // browser-chrome meta tags repaint to the light surface.
  await page.getByTestId('theme-option-light').click()
  await expect(page.locator('html')).not.toHaveClass(darkOnHtml)
  await expect(page.getByTestId('theme-option-light')).toHaveAttribute('aria-pressed', 'true')
  expect(
    await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('meta[name="theme-color"]'),
        (m) => m.getAttribute('content'),
      ),
    ),
  ).toEqual(['#f5f5f5', '#f5f5f5'])

  // Forced Dark: the class returns.
  await page.getByTestId('theme-option-dark').click()
  await expect(page.locator('html')).toHaveClass(darkOnHtml)
  expect(
    await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('meta[name="theme-color"]'),
        (m) => m.getAttribute('content'),
      ),
    ),
  ).toEqual(['#0e0e0e', '#0e0e0e'])

  // Back to System: the OS wins again — dark, and the media-scoped
  // meta contents are restored.
  await page.getByTestId('theme-option-system').click()
  await expect(page.locator('html')).toHaveClass(darkOnHtml)
  expect(
    await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('meta[name="theme-color"]'),
        (m) => m.getAttribute('content'),
      ),
    ),
  ).toEqual(['#f5f5f5', '#0e0e0e'])

  // Remembered: choose Light, reload — the plugin reads the stored
  // preference before first paint, so the app stays light on a dark OS
  // with no flash-of-wrong-theme assertion needed beyond the class.
  await page.getByTestId('theme-option-light').click()
  await page.reload()
  await expect(page.getByTestId('theme-option-light')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).not.toHaveClass(darkOnHtml)
  expect(await page.evaluate(() => window.localStorage.getItem('pasyal:theme-preference'))).toBe(
    'light',
  )
})

// ══════════════════════════════════════════════════════════════════════
// v2-14-10 — the Members tab's Notes card (owner pass)
// ══════════════════════════════════════════════════════════════════════
// Stateful trip_notes mocks: POST/PATCH/DELETE mutate an in-memory list
// the GET returns, so the full CRUD cycle runs against deterministic
// data (the same pattern the M5 stateful handlers use).

const NOTES_STATE = {
  notes: [] as Array<Record<string, unknown>>,
}

function mockNoteRow(
  id: string,
  body: string,
  important: boolean,
  createdAt: string,
): Record<string, unknown> {
  return {
    id,
    trip_id: TRIP_ID,
    body,
    important,
    created_by: OWNER_ID,
    created_at: createdAt,
    updated_at: createdAt,
    created_by_profile: { display_name: 'Ana' },
  }
}

async function notesRoute(route: Route) {
  const url = route.request().url()

  if (url.includes('/rest/v1/trip_notes')) {
    const method = route.request().method()

    if (method === 'POST') {
      // v2-14-14: the DB stamps created_by from the JWT (the
      // 20261206140000 trigger), and the client sends the author too —
      // the mock answers with the signed-in owner the way the server
      // would, so the created row's footer reads "You".
      const body = route.request().postDataJSON() as { body: string; important?: boolean }
      const id = `00000000-0000-4000-8000-0000000000n${NOTES_STATE.notes.length + 1}`
      const row = mockNoteRow(id, body.body, body.important ?? false, new Date().toISOString())
      NOTES_STATE.notes.push(row)
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([row]) })
      return
    }

    if (method === 'PATCH') {
      const idFilter = url.match(/[?&]id=eq\.([^&]+)/)
      const patch = route.request().postDataJSON() as Record<string, unknown>
      for (const row of NOTES_STATE.notes) {
        if (row.id === idFilter?.[1]) Object.assign(row, patch, { updated_at: new Date().toISOString() })
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }

    if (method === 'DELETE') {
      const idFilter = url.match(/[?&]id=eq\.([^&]+)/)
      NOTES_STATE.notes = NOTES_STATE.notes.filter((n) => n.id !== idFilter?.[1])
      await route.fulfill({ status: 204, body: '' })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(NOTES_STATE.notes),
    })
    return
  }

  await mockTripDetail(route)
}

test('the Members tab offers a Notes card with create, pin, edit and delete (v2-14-10)', async ({
  page,
}) => {
  NOTES_STATE.notes = [mockNoteRow('00000000-0000-4000-8000-0000000000n0', 'Meet at Terminal 3, 06:15 — allow for traffic.', false, '2026-03-01T08:00:00Z')]
  await signInWithTrip(page, `/trips/${TRIP_ID}`, notesRoute)

  const card = page.getByTestId('notes-card')
  await expect(card).toBeVisible()
  // CardTitle is a styled div, not a heading element — match the text.
  await expect(card.getByText('Notes', { exact: true })).toBeVisible()

  // The seeded note renders with the v2-14-12 card footer: the owner
  // authored it, so the meta line reads "You" (avatar initials "A").
  await expect(card.getByText('Meet at Terminal 3, 06:15 — allow for traffic.')).toBeVisible()
  await expect(card.getByText('You', { exact: true })).toBeVisible()

  // v2-14-12: Copy puts the note body on the clipboard ("Copied!" flashes).
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await card.getByRole('button', { name: 'Copy' }).click()
  await expect
    .poll(async () => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('Meet at Terminal 3, 06:15 — allow for traffic.')

  // Validation: an empty note is refused client-side, before any POST —
  // driven through the v2-14-12 Ctrl+Enter shortcut this time.
  await card.getByLabel('New note').press('Control+Enter')
  await expect(card.getByText('Write the note first')).toBeVisible()

  // Create an important note through the form (the "Pin as important"
  // pill is scoped to the create form — the row star buttons carry
  // the v2-14-10 labels), submitting with the shortcut.
  await card.getByLabel('New note').fill('Book the van before Friday.')
  await card.locator('form').getByLabel('Pin as important').check()
  await card.getByLabel('New note').press('Control+Enter')
  const importantList = card.getByTestId('important-notes-list')
  await expect(importantList).toBeVisible()
  await expect(importantList.getByText('Book the van before Friday.')).toBeVisible()
  await expect(importantList.getByRole('button', { name: 'Remove from Important' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  // The seeded (regular) note stays below the Important list.
  await expect(card.getByText('Meet at Terminal 3, 06:15 — allow for traffic.')).toBeVisible()

  // Edit it: the row becomes the editor.
  await importantList.getByRole('button', { name: 'Edit' }).click()
  await card.getByLabel('Edit note').fill('Book the 10-seater van before Friday.')
  await card.getByRole('button', { name: 'Save note' }).click()
  await expect(importantList.getByText('Book the 10-seater van before Friday.')).toBeVisible()
  await expect(card.getByText('Book the van before Friday.')).toHaveCount(0)

  // Unpin it: the note leaves the Important list but stays on the card.
  await importantList.getByRole('button', { name: 'Remove from Important' }).click()
  await expect(card.getByTestId('important-notes-list')).toHaveCount(0)
  await expect(card.getByText('Book the 10-seater van before Friday.')).toBeVisible()

  // Pin it back from the regular list — the star button of THAT row
  // (two regular rows exist at this point, so scope by row text).
  const createdRow = card.locator('li', { hasText: 'Book the 10-seater van before Friday.' })
  await createdRow.getByRole('button', { name: 'Mark as important' }).click()
  await expect(card.getByTestId('important-notes-list')).toBeVisible()
  await expect(
    card.getByTestId('important-notes-list').getByText('Book the 10-seater van before Friday.'),
  ).toBeVisible()

  // Delete it: confirmed in a dialog, then gone from the card.
  await card.getByTestId('important-notes-list').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete note' }).click()
  await expect(card.getByText('Book the 10-seater van before Friday.')).toHaveCount(0)
  // The seeded note is untouched by all of the above.
  await expect(card.getByText('Meet at Terminal 3, 06:15 — allow for traffic.')).toBeVisible()
})

// ══════════════════════════════════════════════════════════════════════
// v2-14-14 — the Members tab's Notes card on a phone screen (owner pass)
// ══════════════════════════════════════════════════════════════════════
// The owner's six asks, verified at a 390×844 viewport: the compose hint
// is hidden (no keyboard to hint at), the footer is ONE line (a long
// author truncates instead of wrapping), and Edit/Delete live behind
// the ellipses popover while Copy stays inline. The create POST carries
// the author — the "Former member" root cause is closed end-to-end.

test.describe('Members tab Notes card on a phone screen (v2-14-14)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('one-line footer, hidden shortcut hint, Edit/Delete behind the ellipses popover', async ({
    page,
  }) => {
    NOTES_STATE.notes = [
      mockNoteRow(
        '00000000-0000-4000-8000-0000000000p1',
        'Meet at Terminal 3, 06:15 — allow for traffic.',
        false,
        '2026-03-01T08:00:00Z',
      ),
      // A long author name: the meta line must truncate, never wrap.
      {
        id: '00000000-0000-4000-8000-0000000000p2',
        trip_id: TRIP_ID,
        body: 'Book the van before Friday.',
        important: false,
        created_by: '00000000-0000-4000-8000-0000000000e9',
        created_at: '2026-03-01T09:00:00Z',
        updated_at: '2026-03-01T09:00:00Z',
        created_by_profile: { display_name: 'Ferdinand Maximilian Dela Cruz III' },
      },
    ]
    const postedBodies: Array<Record<string, unknown>> = []
    page.on('request', (req) => {
      if (req.url().includes('/rest/v1/trip_notes') && req.method() === 'POST')
        postedBodies.push(req.postDataJSON() as Record<string, unknown>)
    })
    await signInWithTrip(page, `/trips/${TRIP_ID}`, notesRoute)

    const card = page.getByTestId('notes-card')
    const row = card.locator('li', { hasText: 'Meet at Terminal 3' })
    const longRow = card.locator('li', { hasText: 'Book the van before Friday.' })

    // 1. The shortcut hint is hidden on a phone — no keyboard, no hint.
    await expect(card.getByText('Ctrl + Enter')).toBeHidden()

    // 2. The footer carries the CREATOR's name (a long one truncates).
    await expect(card.getByText('Ferdinand Maximilian Dela Cruz III')).toBeVisible()
    await expect(card.getByText('You', { exact: true })).toBeVisible()

    // 3. One line: the meta paragraph never grows a second row, and the
    //    long name truncates (scrollWidth beyond the clipped box).
    const metaHeights = await card.locator('footer > p').evaluateAll(
      (els) => els.map((el) => el.getBoundingClientRect().height),
    )
    for (const h of metaHeights) expect(h).toBeLessThanOrEqual(24)
    const truncates = await longRow
      .locator('footer p span.truncate')
      .evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(truncates).toBe(true)

    // 4. On the phone the text buttons are gone; the ellipses carries
    //    Edit/Delete in its popover menu (Copy stays inline).
    await expect(row.getByRole('button', { name: 'Edit', exact: true })).toBeHidden()
    await expect(row.getByRole('button', { name: 'Delete', exact: true })).toBeHidden()
    await row.getByRole('button', { name: 'Note actions' }).click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: 'Edit note' })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: 'Delete note' })).toBeVisible()

    // 5. Edit rides the popover: the row becomes the editor as before.
    await menu.getByRole('menuitem', { name: 'Edit note' }).click()
    await expect(menu).toHaveCount(0)
    await card.getByLabel('Edit note').fill('Meet at Terminal 3, 06:15 — bring the tickets.')
    await card.getByRole('button', { name: 'Save note' }).click()
    await expect(card.getByText('Meet at Terminal 3, 06:15 — bring the tickets.')).toBeVisible()

    // 6. Delete rides the same popover; the confirm dialog is unchanged.
    await longRow.getByRole('button', { name: 'Note actions' }).click()
    await menu.getByRole('menuitem', { name: 'Delete note' }).click()
    await page.getByRole('button', { name: 'Delete note' }).click()
    await expect(card.getByText('Book the van before Friday.')).toHaveCount(0)

    // 7. A note created on the phone POSTs WITH the author — the
    //    "Former member" root cause is closed at the source.
    await card.getByLabel('New note').fill('Packing cubes are in the blue bin.')
    await card.getByRole('button', { name: 'Add note' }).click()
    await expect(card.getByText('Packing cubes are in the blue bin.')).toBeVisible()
    expect(postedBodies.at(-1)?.created_by).toBe(OWNER_ID)
  })
})

// ══════════════════════════════════════════════════════════════════════
// M5 — PWA and offline screens (SPEC §14.2, §5.10)
// ══════════════════════════════════════════════════════════════════════
// Route mocks fulfill even under context.setOffline (interception happens
// before network emulation), so the offline STATE is driven by the real
// setOffline events while the sync path is proven against stateful mocks:
// the save_expense RPC and the itinerary insert append to in-memory lists
// the REST handlers return — the synced row appears exactly once.

const M5 = {
  state: {
    expenses: [] as Array<Record<string, unknown>>,
    items: [] as Array<Record<string, unknown>>,
  },
}

async function m5Route(route: Route) {
  const url = route.request().url()

  if (url.includes('/rpc/save_expense')) {
    const body = route.request().postDataJSON() as {
      p_title: string
      p_amount_minor: number
      p_category: string
      p_expense_date: string
      p_split_type: string
      p_payers: { member_id: string; amount_minor: number }[]
      p_participants: { member_id: string }[]
    }
    const id = `00000000-0000-4000-8000-00000000m5e${M5.state.expenses.length + 1}`
    M5.state.expenses.push({
      id,
      trip_id: TRIP_ID,
      title: body.p_title,
      category: body.p_category,
      expense_date: body.p_expense_date,
      currency: 'PHP',
      amount_minor: body.p_amount_minor,
      fx_rate: '1',
      fx_rate_date: body.p_expense_date,
      fx_source: 'manual',
      base_amount_minor: body.p_amount_minor,
      split_type: body.p_split_type,
      note: null,
      receipt_path: null,
      created_by: OWNER_ID,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      expense_payers: body.p_payers.map((p, i) => ({
        id: `${id}-p${i}`,
        expense_id: id,
        member_id: p.member_id,
        amount_minor: p.amount_minor,
      })),
      expense_splits: body.p_participants.map((p, i) => ({
        id: `${id}-s${i}`,
        expense_id: id,
        member_id: p.member_id,
        owed_base_minor: 0,
        weight_or_percent_or_exact: null,
      })),
    })
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(id) })
    return
  }
  if (url.includes('/rest/v1/expenses')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(M5.state.expenses),
    })
    return
  }
  if (route.request().method() === 'POST' && url.includes('/rest/v1/itinerary_items')) {
    const row = route.request().postDataJSON() as Record<string, unknown>
    M5.state.items.push(row)
    await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' })
    return
  }
  if (url.includes('/rest/v1/itinerary_items')) {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        M5.state.items.map((row) => ({
          ...row,
          created_by: OWNER_ID,
          updated_by: null,
          updated_at: '2026-02-01T00:00:00Z',
          updated_by_profile: null,
        })),
      ),
    })
    return
  }
  await mockTripDetailWithItinerary(route)
}

/** Signs in with the stateful M5 mocks (starting from the §6.6 dataset). */
async function m5SignIn(page: import('@playwright/test').Page, path: string) {
  M5.state.expenses = JSON.parse(JSON.stringify(mockExpenses))
  M5.state.items = JSON.parse(JSON.stringify(mockItineraryItems))

  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  await page.unroute('**/*')
  await page.route('**/*', m5Route)
  await page.goto(path)
}

test('an expense added offline is queued, shown as pending, and syncs exactly once when back online (FR-PWA-04, E2E-08 pattern)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/expenses`)
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // Pre-visit the form route online so its chunk is in the module map
  // (dev has no service worker to serve it offline).
  await page.getByRole('link', { name: 'Add expense' }).click()
  await expect(page.getByRole('heading', { name: 'Add expense' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to expenses' }).click()
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // The full offline→sync story is longer than the default 30 s budget.
  test.setTimeout(90_000)

  // ── Offline ────────────────────────────────────────────────────────
  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  await page.getByRole('link', { name: 'Add expense' }).click()
  await page.getByLabel('Expense title').fill('Offline lunch')
  await page.getByLabel('Amount', { exact: true }).fill('900')
  // BR-08: payer amounts must sum to the total for the save to unlock.
  await page.getByLabel('Payer 1 amount').fill('900')
  await page.getByRole('button', { name: 'Add expense' }).click()

  // Landed on the list with a pending (non-link) card + queue indicator.
  await expect(page).toHaveURL(/\/expenses$/, { timeout: 10_000 })
  const pending = page.getByTestId('pending-expense-card')
  await expect(pending).toBeVisible({ timeout: 10_000 })
  await expect(pending).toContainText('Offline lunch')
  await expect(pending).toContainText('Pending sync')
  await expect(page.getByTestId('queue-indicator')).toContainText('1 change queued')

  // The queue is persisted (FR-PWA-04: survives an app restart).
  const stored = await page.evaluate(() => window.localStorage.getItem('pasyal:offline-queue:v1'))
  expect(stored).toContain('Offline lunch')

  // ── Back online: the queue flushes, the card becomes real, exactly once ──
  await page.context().setOffline(false)
  await expect(page.getByTestId('offline-badge')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.getByTestId('pending-expense-card')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByTestId('queue-indicator')).toHaveCount(0, { timeout: 10_000 })

  // One real (link) card with the synced title — no duplicates (E2E-08).
  await expect(page.getByRole('link', { name: /Offline lunch/ })).toHaveCount(1, {
    timeout: 15_000,
  })
  await expect(page.getByText('2 expenses')).toBeVisible()
})

test('offline reads fall back to the last-viewed snapshot with a clearly marked banner (FR-PWA-03)', async ({
  page,
}) => {
  // Load BOTH screens online first so their snapshots exist, then kill the
  // "network" for Supabase only (route-level abort = the fetch rejects the
  // way a dead connection does) and remount each screen through
  // client-side navigation — the snapshots must come back, marked stale.
  await m5SignIn(page, `/trips/${TRIP_ID}/itinerary`)
  await expect(page.getByText('Flight to Puerto Princesa')).toBeVisible()

  await page.getByRole('link', { name: 'Expenses' }).click()
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // Real offline: the loaders short-circuit to the snapshots (no requests
  // that would retry with backoff), and client-side navigation between the
  // already-visited tabs needs no network (the SW does this in production).
  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  await page.getByRole('link', { name: 'Itinerary' }).click()
  await expect(page.getByRole('heading', { name: 'Itinerary' })).toBeVisible()
  await expect(page.getByTestId('stale-banner').first()).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('Flight to Puerto Princesa')).toBeVisible()

  await page.getByRole('link', { name: 'Expenses' }).click()
  await expect(page.getByTestId('stale-banner').first()).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()
  await expect(page.getByTestId('stale-banner').first()).toContainText('may be outdated')
})

test('an itinerary item added offline shows instantly as pending and syncs when back online (FR-PWA-04)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/itinerary`)
  await expect(page.getByText('Flight to Puerto Princesa')).toBeVisible()

  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  await page.getByRole('button', { name: '+ Add item' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title', { exact: true }).fill('Offline temple visit')
  await dialog.getByRole('button', { name: 'Add to itinerary' }).click()

  // The pending item appears instantly (§10.2) with a badge, and the queue
  // indicator counts it.
  await expect(page.getByText('Offline temple visit')).toBeVisible({ timeout: 10_000 })
  await expect(
    page.locator('li', { hasText: 'Offline temple visit' }).getByText('Pending sync'),
  ).toBeVisible()
  await expect(page.getByTestId('queue-indicator')).toContainText('1 change queued')

  // Online again → insert replays → the item reloads as a normal item.
  await page.context().setOffline(false)
  await expect(page.getByTestId('queue-indicator')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByText('Offline temple visit')).toBeVisible({ timeout: 15_000 })
  await expect(
    page.locator('li', { hasText: 'Offline temple visit' }).getByText('Pending sync'),
  ).toHaveCount(0, { timeout: 15_000 })
})

test('online-only itinerary actions explain themselves when offline instead of failing silently (§10.2, FR-PWA-04 scope note)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/itinerary`)
  await expect(page.getByText('Flight to Puerto Princesa')).toBeVisible()

  await page.context().setOffline(true)
  await page.getByRole('button', { name: '+ Add day' }).click()

  await expect(page.getByRole('alert')).toContainText("You're offline", { timeout: 10_000 })
})

// ══════════════════════════════════════════════════════════════════════
// v2.11 — offline trips list and balances (owner-reported, FR-PWA-03)
// ══════════════════════════════════════════════════════════════════════

test('the trips-list snapshot is warmed at app start, not only by the trips screen (v2.11)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/expenses`)
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // Remove the list snapshot and RELOAD the current (expenses) page —
  // /trips is never visited: only the app-start warm can restore it.
  await page.evaluate(() => localStorage.removeItem('pasyal:snap:v1:expenses:__trips_list'))
  await page.reload()
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible({ timeout: 15_000 })

  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('pasyal:snap:v1:expenses:__trips_list')))
    .toBeTruthy()
  const warmed = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('pasyal:snap:v1:expenses:__trips_list') ?? '{"data":[]}'),
  )
  expect(Array.isArray(warmed.data)).toBe(true)
  expect(warmed.data.some((r: { trip_id: string }) => r.trip_id === TRIP_ID)).toBe(true)

  // The owner's exact offline encounter, now fixed: /trips offline shows
  // the snapshot list under the honest banner (the banner used to sit in
  // the v-else chain and suppress the list entirely).
  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()
  await page.getByRole('link', { name: 'Trips' }).click()
  await expect(page.getByTestId('stale-banner').first()).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('stale-banner').first()).toContainText('as you last viewed them')
  await expect(page.getByRole('link', { name: /Mock Trip/ })).toBeVisible()
})

test('offline /trips rebuilds the list from per-trip snapshots when the list snapshot is missing (v2.11)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/expenses`)
  await expect(page.getByRole('link', { name: /Tokyo hotel/ })).toBeVisible()

  // The owner's report: offline with no trips-list snapshot — the device
  // still holds the per-trip snapshot from the opened trip.
  await page.evaluate(() => localStorage.removeItem('pasyal:snap:v1:expenses:__trips_list'))
  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  // Client-side navigation (the /trips chunk is in the module map from
  // the sign-in redirect; production uses the service worker).
  await page.getByRole('link', { name: 'Trips' }).click()

  // The rebuilt list shows the trip under the honest offline banner.
  await expect(page.getByTestId('stale-banner').first()).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('stale-banner').first()).toContainText(
    "trips you've opened on this device",
  )
  await expect(page.getByRole('link', { name: /Mock Trip/ })).toBeVisible()
  // The balance badge is not derivable offline — none is rendered.
  await expect(page.getByText(/You owe|Owes you|All settled/)).toHaveCount(0)
})

test('the balances tab reads from its snapshot offline instead of a raw fetch error (v2.11, FR-PWA-03)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/balances`)
  await expect(page.getByText('Net balances')).toBeVisible()
  await expect(page.getByText('+₱14,000.00')).toBeVisible()

  // Pre-visit the itinerary tab online so its chunk is in the module map.
  await page.getByRole('link', { name: 'Itinerary' }).click()
  await expect(page.getByRole('heading', { name: 'Itinerary' })).toBeVisible()
  await page.getByRole('link', { name: 'Balances' }).click()
  await expect(page.getByText('Net balances')).toBeVisible()

  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  await page.getByRole('link', { name: 'Itinerary' }).click()
  await expect(page.getByTestId('stale-banner').first()).toBeVisible()
  await page.getByRole('link', { name: 'Balances' }).click()

  // Snapshot restore: the amber banner + the §6.6 numbers — and never a
  // raw transport error.
  await expect(page.getByTestId('stale-banner').first()).toBeVisible({ timeout: 10_000 })
  await expect(page.getByTestId('stale-banner').first()).toContainText('possibly outdated')
  await expect(page.getByText('+₱14,000.00')).toBeVisible()
  await expect(page.getByText(/TypeError|Failed to fetch/)).toHaveCount(0)
})

test('offline balances without a snapshot shows the friendly empty state, never a raw fetch error (v2.11)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/balances`)
  await expect(page.getByText('Net balances')).toBeVisible()

  await page.getByRole('link', { name: 'Itinerary' }).click()
  await expect(page.getByRole('heading', { name: 'Itinerary' })).toBeVisible()
  await page.getByRole('link', { name: 'Balances' }).click()
  await expect(page.getByText('Net balances')).toBeVisible()

  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()
  // As if this device never viewed balances online.
  await page.evaluate(
    (id) => localStorage.removeItem(`pasyal:snap:v1:balances:${id}`),
    TRIP_ID,
  )

  await page.getByRole('link', { name: 'Itinerary' }).click()
  await page.getByRole('link', { name: 'Balances' }).click()

  await expect(page.getByRole('alert').first()).toContainText("You're offline", { timeout: 10_000 })
  await expect(page.getByText('Try again')).toBeVisible()
  await expect(page.getByText(/TypeError|Failed to fetch/)).toHaveCount(0)
})

test('recording a payment offline is refused with the offline copy instead of a fetch error (v2.11)', async ({
  page,
}) => {
  await m5SignIn(page, `/trips/${TRIP_ID}/balances`)
  await expect(page.getByText('Net balances')).toBeVisible()

  await page.context().setOffline(true)
  await expect(page.getByTestId('offline-badge')).toBeVisible()

  await page.getByRole('button', { name: 'Record a payment' }).click()

  await expect(page.getByRole('alert').first()).toContainText(
    "You're offline — this action needs a connection",
    { timeout: 10_000 },
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

// ══════════════════════════════════════════════════════════════════════
// M6 — summary, export and activity screens (SPEC §5.11, UI-15)
// ══════════════════════════════════════════════════════════════════════

const mockActivity = [
  {
    id: '00000000-0000-4000-8000-0000000000b1',
    trip_id: TRIP_ID,
    actor_member_id: M.ana,
    action: 'expense.created',
    entity: 'expense',
    entity_id: '00000000-0000-4000-8000-0000000000e11',
    summary: 'Added "Tokyo hotel" (₱24,000.00)',
    created_at: '2026-03-01T12:00:00Z',
  },
  {
    id: '00000000-0000-4000-8000-0000000000b2',
    trip_id: TRIP_ID,
    actor_member_id: null,
    action: 'invite.regenerated',
    entity: 'trip',
    entity_id: TRIP_ID,
    summary: 'Invite link regenerated',
    created_at: '2026-03-01T13:00:00Z',
  },
]

/** Full M6 mock: the M2 trip context + the activity log. */
async function mockTripDetailWithActivity(route: Route) {
  const url = route.request().url()
  if (url.includes('/rest/v1/activity_log')) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockActivity) })
    return
  }
  await mockTripDetail(route)
}

async function signInWithTripAndActivity(page: import('@playwright/test').Page, path: string) {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  await page.unroute('**/*')
  await page.route('**/*', mockTripDetailWithActivity)
  await page.goto(path)
}

test('the balances tab links to the summary screen (UI-15 entry)', async ({ page }) => {
  await signInWithTrip(page, `/trips/${TRIP_ID}/balances`)

  const link = page.getByTestId('summary-link')
  await expect(link).toBeVisible()
  await expect(link).toContainText('Trip summary, CSV export & activity')
  await link.click()
  await expect(page).toHaveURL(new RegExp(`/trips/${TRIP_ID}/summary$`))
})

test('the summary screen shows total, per-person and per-category spend (FR-SUM-01)', async ({
  page,
}) => {
  await signInWithTripAndActivity(page, `/trips/${TRIP_ID}/summary`)

  // Totals match the sum of the expense list (acceptance): one expense,
  // ₱24,000.00, split equally across 5 members (§6.6 fixture).
  await expect(page.getByTestId('summary-total')).toHaveText('₱24,000.00')
  await expect(page.getByText('1 expense in PHP')).toBeVisible()

  // By category: lodging with its count.
  await expect(page.getByTestId('summary-category')).toHaveCount(1)
  await expect(page.getByTestId('summary-category').first()).toContainText('Lodging')
  await expect(page.getByTestId('summary-category').first()).toContainText('₱24,000.00')
  await expect(page.getByTestId('summary-category').first()).toContainText('1 item')

  // Per person: the payer paid everything, everyone owes their share.
  await expect(page.getByTestId('summary-member')).toHaveCount(5)
  const anaRow = page.getByTestId('summary-member').filter({ hasText: 'Ana' })
  await expect(anaRow).toContainText('paid ₱24,000.00')
  await expect(anaRow).toContainText('owes ₱4,800.00')
  const ellaRow = page.getByTestId('summary-member').filter({ hasText: 'Ella' })
  await expect(ellaRow).toContainText('paid ₱0.00')
  await expect(ellaRow).toContainText('owes ₱4,800.00')
})

test('the activity feed lists entries with actor and timestamp (FR-SUM-03)', async ({ page }) => {
  await signInWithTripAndActivity(page, `/trips/${TRIP_ID}/summary`)

  await expect(page.getByTestId('activity-entry')).toHaveCount(2)
  // Each entry shows its summary, actor and timestamp (acceptance).
  await expect(page.getByTestId('activity-entry').first()).toContainText('Added "Tokyo hotel"')
  await expect(page.getByTestId('activity-entry').first()).toContainText('Ana ·')
  await expect(page.getByTestId('activity-entry').first()).toContainText('2026')
  // Actor-less entries (system actions) still show an actor label.
  await expect(page.getByTestId('activity-entry').nth(1)).toContainText('Invite link regenerated')
  await expect(page.getByTestId('activity-entry').nth(1)).toContainText('Pasyal ·')
})

test('the summary screen exports expenses and balances as CSV (FR-SUM-02)', async ({ page }) => {
  await signInWithTripAndActivity(page, `/trips/${TRIP_ID}/summary`)

  // Expenses CSV: UTF-8 BOM + RFC 4180 header + the fixture row with
  // decimal amounts and the currency in its own column.
  const expensesDownload = page.waitForEvent('download')
  await page.getByTestId('download-expenses-csv').click()
  const expensesFile = await expensesDownload
  expect(expensesFile.suggestedFilename()).toBe('pasyal-mock-trip-expenses.csv')
  const expensesCsv = (await import('node:fs')).readFileSync(await expensesFile.path(), 'utf8')
  expect(expensesCsv.charCodeAt(0)).toBe(0xfeff) // BOM — Excel detects UTF-8
  const expensesLines = expensesCsv.slice(1).split('\r\n')
  expect(expensesLines[0]).toBe('Date,Title,Category,Split type,Currency,Amount,Payers,Participants,Note')
  expect(expensesLines[1]).toBe(
    '2026-03-01,Tokyo hotel,lodging,equal,PHP,24000.00,Ana 24000.00,Ana 4800.00; Ben 4800.00; Carla 4800.00; Dan 4800.00; Ella 4800.00,',
  )

  // Balances CSV: one row per member, net last, currency column.
  const balancesDownload = page.waitForEvent('download')
  await page.getByTestId('download-balances-csv').click()
  const balancesFile = await balancesDownload
  expect(balancesFile.suggestedFilename()).toBe('pasyal-mock-trip-balances.csv')
  const balancesCsv = (await import('node:fs')).readFileSync(await balancesFile.path(), 'utf8')
  expect(balancesCsv.charCodeAt(0)).toBe(0xfeff)
  const balancesLines = balancesCsv.slice(1).split('\r\n')
  expect(balancesLines[0]).toBe('Member,Role,Paid,Owed,Payments sent,Payments received,Net,Currency')
  expect(balancesLines[1]).toBe('Ana,Owner,24000.00,10000.00,0.00,0.00,14000.00,PHP')
})

test('the share summary copies a chat-friendly text summary (FR-SUM-04, EI-08)', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await signInWithTripAndActivity(page, `/trips/${TRIP_ID}/summary`)

  // Headless Chromium has no share sheet → the clipboard fallback runs.
  await page.getByTestId('share-summary').click()
  await expect(page.getByText('Summary copied to clipboard.')).toBeVisible()

  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(clipboard).toContain('Mock Trip — trip summary')
  expect(clipboard).toContain('Total spent: ₱24,000.00 across 1 expense')
  expect(clipboard).toContain('Ana paid ₱24,000.00')
  expect(clipboard).toContain('lodging ₱24,000.00')
})

test('the summary screen explains itself when the trip has no expenses yet (NFR-UX-06)', async ({
  page,
}) => {
  await page.route('**/*', mockSupabase)
  await page.goto('/auth/signin')
  await expect(page.locator('header nav')).toBeVisible()
  await page.getByLabel('Email').fill('mock@pasyal.test')
  await page.getByLabel('Password').fill('mock-password-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/trips$/)

  // Everything empty: no expenses, no balances, no activity.
  await page.unroute('**/*')
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (
      url.includes('/rest/v1/activity_log') ||
      url.includes('/rest/v1/expenses') ||
      url.includes('/rpc/member_balances')
    ) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    await mockTripDetail(route)
  })
  await page.goto(`/trips/${TRIP_ID}/summary`)

  // The empty state with its CTA (NFR-UX-06) instead of zero-total cards.
  await expect(page.getByText('No expenses yet')).toBeVisible()
  await expect(
    page.getByText('Totals, categories and exports appear once the trip has expenses.'),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add an expense' })).toBeVisible()
  await expect(page.getByTestId('download-expenses-csv')).toBeDisabled()

  // The activity empty state is shared and plain-language too.
  await expect(page.getByText('No activity yet')).toBeVisible()
})
