/**
 * Public Trips pure helpers — v2-14-17 (Public-Trips-Implementation-Plan
 * Revision 3).
 *
 * Pure, framework-independent TypeScript: no Nuxt, Vue or Supabase
 * imports (NFR-MNT-01), fully unit-testable in plain Node. The API
 * wrappers live in the composables (useExplore / usePublicTrip /
 * useFollowers), mirroring the notes/itinerary split.
 *
 * Scope:
 *   * the Explore card's join-state machine (which button the viewer
 *     sees for a trip, from the RPC's my_state + join mode + capacity);
 *   * capacity + count labels ("12/50 joined");
 *   * the visitor tab bar (which sections the owner's toggles expose);
 *   * publish-settings validation (the Edit-trip panel's guardrails);
 *   * typed RPC error surfaces (friendly one-liners for the guards the
 *     migration raises).
 */
import type {
  ExploreTripRow,
  PublicTripData,
  PublicTripViewerState,
} from '~/types/database.types'

/** The publisher panel's capacity range (mirrors the DB check). */
export const PUBLIC_CAPACITY_MIN = 1
export const PUBLIC_CAPACITY_MAX = 10000

// ── Join-state machine (plan §1.2) ───────────────────────────────────

export type JoinAction = 'join' | 'request' | 'cancel' | 'leave' | 'member' | 'owner' | 'full'

/**
 * The single state the card's own-state button reflects for the viewer.
 * Full trips degrade to a view-only chip whatever the viewer's state
 * would have been (a joined follower still leaves — capacity only gates
 * entering, never leaving; the plan's edge case list).
 */
export function joinAction(
  myState: PublicTripViewerState,
  joinMode: 'open' | 'approval',
  isFull: boolean,
): JoinAction {
  switch (myState) {
    case 'owner':
      return 'owner'
    case 'member':
      return 'member'
    case 'follower':
      // A follower can always leave — capacity never gates leaving.
      return 'leave'
    default:
      break
  }
  if (myState === 'pending') return 'cancel'
  if (isFull) return 'full'
  return joinMode === 'approval' ? 'request' : 'join'
}

/** The button copy for each join action (EI-08: one clear sentence). */
export const JOIN_ACTION_LABELS: Record<JoinAction, string> = {
  join: 'Join trip',
  request: 'Request to join',
  cancel: 'Pending — cancel request',
  leave: 'Following — leave',
  member: 'Member',
  owner: 'Your trip',
  full: 'Full',
}

// ── Capacity + count labels ──────────────────────────────────────────

/** "12/50 joined" with capacity, "12 joined" without (null = unlimited). */
export function joinerCountLabel(joinerCount: number, capacity: number | null): string {
  return capacity === null
    ? `${joinerCount} ${joinerCount === 1 ? 'joiner' : 'joiners'}`
    : `${joinerCount}/${capacity} joined`
}

/** The card's mode badge: "Open" or "Approval". */
export function joinModeLabel(joinMode: 'open' | 'approval'): string {
  return joinMode === 'approval' ? 'Approval' : 'Open'
}

// ── The visitor tab bar (plan §1.3 / §4) ────────────────────────────

export type VisitorTabKey = 'expenses' | 'itinerary' | 'map' | 'balances' | 'members'

/**
 * The sections a visitor/follower may render, from the owner's toggles.
 * Map visibility = itinerary OR location (the map renders itinerary
 * stops + shared locations — plan §3).
 */
export function visitorTabs(
  trip: Pick<
    PublicTripData,
    'show_itinerary' | 'show_members' | 'show_expenses' | 'show_location'
  >,
): VisitorTabKey[] {
  const tabs: VisitorTabKey[] = []
  if (trip.show_expenses) tabs.push('expenses')
  if (trip.show_itinerary) tabs.push('itinerary')
  if (trip.show_itinerary || trip.show_location) tabs.push('map')
  if (trip.show_expenses) tabs.push('balances')
  if (trip.show_members) tabs.push('members')
  return tabs
}

// ── Publish-settings validation (plan §1.1) ─────────────────────────

/**
 * Validates the publish panel's capacity field. Returns null when the
 * value is good (empty = unlimited), or the user-facing error.
 */
export function validateCapacityInput(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  if (!/^\d+$/.test(trimmed)) return 'Capacity must be a whole number (or empty for unlimited).'
  const value = Number(trimmed)
  if (value < PUBLIC_CAPACITY_MIN || value > PUBLIC_CAPACITY_MAX)
    return `Capacity must be between ${PUBLIC_CAPACITY_MIN} and ${PUBLIC_CAPACITY_MAX}.`
  return null
}

/** Parses the capacity field into the RPC column value (null = unlimited). */
export function parseCapacityInput(input: string): number | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? Math.trunc(value) : null
}

// ── Typed RPC error surfaces (plan §5) ──────────────────────────────

/**
 * One clear sentence per guard the migration raises, keyed by a stable
 * fragment of the server message. Unknown errors pass through as-is.
 */
const RPC_ERROR_HINTS: readonly [RegExp, string][] = [
  [/not public anymore/i, 'This trip is no longer public.'],
  [/requires the owner'?s approval/i, 'This trip needs the owner’s approval to join.'],
  [/already own this trip/i, 'You already own this trip.'],
  [/already on this trip/i, 'You are already on this trip.'],
  [/already follow this trip/i, 'You already follow this trip.'],
  [/already pending/i, 'Your request is already pending — cancel it first.'],
  [/public trip is full/i, 'This trip is full.'],
  [/20 members is the maximum/i, 'This trip is full: 20 members is the maximum.'],
  [/trip already ended/i, 'This trip already ended.'],
  [/archived and cannot be joined/i, 'This trip is archived and read-only.'],
  [/confirm your email/i, 'Please confirm your email address before joining a trip.'],
  [/no pending request/i, 'You have no pending request for this trip.'],
  [/not following this trip/i, 'You are not following this trip.'],
  [/not public\.$/i, 'This trip is not public.'],
  [/not available\.$/i, 'This trip is not available.'],
  [/Only the trip owner/i, 'Only the trip owner can do that.'],
  [/only a joined follower can be promoted/i, 'Only a joined follower can be promoted.'],
  [/joined through Explore can be demoted/i, 'Only members who joined through Explore can be demoted.'],
]

/** The friendly surface for a public-trips RPC error (pass-through for the rest). */
export function publicTripErrorMessage(serverMessage: string): string {
  for (const [pattern, hint] of RPC_ERROR_HINTS) {
    if (pattern.test(serverMessage)) return hint
  }
  return serverMessage
}

// ── Explore list helpers ────────────────────────────────────────────

export const EXPLORE_SORTS = ['newest', 'most_joined'] as const
export type ExploreSort = (typeof EXPLORE_SORTS)[number]

export const EXPLORE_SORT_LABELS: Record<ExploreSort, string> = {
  newest: 'Newest',
  most_joined: 'Most joined',
}

/** The Explore page's page size (plan §1.2). */
export const EXPLORE_PAGE_SIZE = 12

/** The home strip's fixed size + sort (plan §1.2). */
export const EXPLORE_STRIP_SIZE = 5

/** Dedupes appended pages by trip_id (Load more keeps stable order). */
export function mergeExploreRows(
  current: ExploreTripRow[],
  incoming: ExploreTripRow[],
): ExploreTripRow[] {
  const seen = new Set(current.map((row) => row.trip_id))
  return [...current, ...incoming.filter((row) => !seen.has(row.trip_id))]
}
