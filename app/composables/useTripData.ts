import type { ClientTrip } from '~/lib/trips'
import { TRIP_COLUMNS } from '~/lib/trips'
import type { PublicTripData, PublicMemberDirEntry, Trip, TripMember } from '~/types/database.types'
import {
  browserOffline,
  isNetworkError,
  readSnapshot,
  saveSnapshot,
  snapshotKey,
} from '~/lib/offline'

/**
 * Shared trip + members state for the trip screens (M2).
 *
 * The trip wrapper page (app/pages/trips/[id].vue) loads the data once and
 * every tab child reads the same reactive state through useState — direct
 * navigation to a child still works because the wrapper always mounts.
 *
 * `membersCanonical` orders members by (joined_at, id) — the §6.2/§6.5
 * "stable member ordering" used by the split engine and settle-up list,
 * mirroring the SQL RPC (see the M2 migration).
 *
 * M5 (FR-PWA-03): every successful load is snapshotted to localStorage;
 * when a load fails because the device is offline, the snapshot is
 * restored and `stale` goes true so screens can say "possibly outdated".
 *
 * v2-14-17 (Public Trips, plan §3.1/§4):
 *   * trips reads go through the explicit TRIP_COLUMNS list — the
 *     invite_code column is revoked from authenticated, so star-selects
 *     fail with 42501 (the app never selects it; the owner reads the
 *     code through get_trip_invite_code);
 *   * a non-member (visitor or joined follower) gets the curated
 *     get_public_trip header instead: `viewer` names the relationship,
 *     `publicTrip` carries the owner's section toggles + counts, and
 *     `memberDirectory` keeps expense/balance rows readable when the
 *     Members toggle is OFF (D-PT-10). Tab pages hide every write
 *     affordance while `isViewer` is true (the read-only render mode,
 *     plan §4.1).
 */
export function useTripData(tripId: string) {
  const supabase = useSupabase()
  const user = useSupabaseUser()

  const trip = useState<Trip | null>(`trip:${tripId}`, () => null)
  const members = useState<TripMember[]>(`trip:${tripId}:members`, () => [])
  const loading = useState(`trip:${tripId}:loading`, () => true)
  const stale = useState(`trip:${tripId}:stale`, () => false)
  const currencyExponent = useState(`trip:${tripId}:exponent`, () => 2)

  // ── v2-14-17: the viewer relationship + the curated public header ──
  type Viewer = 'member' | 'follower' | 'visitor' | null
  const viewer = useState<Viewer>(`trip:${tripId}:viewer`, () => null)
  const publicTrip = useState<PublicTripData | null>(`trip:${tripId}:public`, () => null)

  async function load() {
    // FR-PWA-03 fast path: when the browser says there is no connection,
    // skip the request entirely (supabase-js would retry with backoff for
    // a long time) and restore the snapshot, if one exists.
    if (browserOffline()) {
      const snap = readSnapshot<{ trip: Trip; members: TripMember[] }>(
        window.localStorage,
        snapshotKey('trip', tripId),
      )
      if (snap) {
        trip.value = snap.data.trip
        members.value = snap.data.members
        viewer.value = 'member'
        publicTrip.value = readSnapshot<PublicTripData>(
          window.localStorage,
          snapshotKey('public-trip', tripId),
        )?.data ?? null
        stale.value = true
        loading.value = false
        return
      }
      trip.value = null
      publicTrip.value =
        readSnapshot<PublicTripData>(window.localStorage, snapshotKey('public-trip', tripId))
          ?.data ?? null
      viewer.value = publicTrip.value
        ? publicTrip.value.my_state === 'follower'
          ? 'follower'
          : 'visitor'
        : null
      members.value = []
      stale.value = true
      loading.value = false
      return
    }

    const [{ data: tripRow, error: tripError }, { data: memberRows }] = await Promise.all([
      // v2-14-17: explicit columns — star-selects on trips fail after the
      // invite_code column revoke (§3.1 TRIP_COLUMNS audit).
      // The cast keeps supabase-js's Query-string typing satisfied while the
      // explicit column list above stays the source of truth.
      supabase.from('trips').select(TRIP_COLUMNS as '*').eq('id', tripId).maybeSingle(),
      supabase
        .from('trip_members')
        .select('*')
        .eq('trip_id', tripId)
        .order('joined_at', { ascending: true }),
    ])

    if (tripError || !tripRow) {
      // FR-PWA-03: offline → restore the last saved snapshot (clearly
      // marked as possibly outdated by the screens through `stale`).
      if (import.meta.client && isNetworkError(tripError?.message)) {
        const snap = readSnapshot<{ trip: Trip; members: TripMember[] }>(
          window.localStorage,
          snapshotKey('trip', tripId),
        )
        if (snap) {
          trip.value = snap.data.trip
          members.value = snap.data.members
          viewer.value = 'member'
          publicTrip.value = readSnapshot<PublicTripData>(
            window.localStorage,
            snapshotKey('public-trip', tripId),
          )?.data ?? null
          stale.value = true
          loading.value = false
          return
        }
      }

      // v2-14-17: not a member → maybe a public trip (or a joined
      // follower). The curated RPC carries the header + toggles + the
      // member directory; unknown/private trips land as "not found".
      const { data: publicRow, error: publicError } = await supabase.rpc('get_public_trip', {
        p_trip_id: tripId,
      })
      if (!publicError && publicRow) {
        trip.value = null
        members.value = []
        publicTrip.value = publicRow
        viewer.value =
          publicRow.my_state === 'follower' ? 'follower' : publicRow.my_state === 'member' || publicRow.my_state === 'owner' ? 'member' : 'visitor'
        stale.value = false
        loading.value = false
        if (import.meta.client) {
          saveSnapshot(
            window.localStorage,
            snapshotKey('public-trip', tripId),
            publicRow,
            Date.now(),
          )
        }
        return
      }
      if (import.meta.client && isNetworkError(publicError?.message)) {
        const snap = readSnapshot<PublicTripData>(
          window.localStorage,
          snapshotKey('public-trip', tripId),
        )
        if (snap) {
          publicTrip.value = snap.data
          viewer.value = snap.data.my_state === 'follower' ? 'follower' : 'visitor'
          stale.value = true
          loading.value = false
          return
        }
      }

      trip.value = null
      members.value = []
      publicTrip.value = null
      viewer.value = null
      loading.value = false
      return
    }

    trip.value = tripRow as Trip
    members.value = memberRows ?? []
    viewer.value = 'member'
    // A member never needs the visitor header; drop any stale copy.
    publicTrip.value = null
    stale.value = false

    if (import.meta.client) {
      saveSnapshot(
        window.localStorage,
        snapshotKey('trip', tripId),
        { trip: tripRow as ClientTrip, members: memberRows ?? [] },
        Date.now(),
      )
    }

    // Minor-unit exponent of the trip currency comes from the lookup table
    // (FR-EXP-02); PHP (2) is the current default, so no extra query for it.
    if (tripRow.base_currency !== 'PHP' && currencyExponent.value === 2) {
      const { data: c } = await supabase
        .from('currencies')
        .select('minor_unit_exponent')
        .eq('code', tripRow.base_currency)
        .maybeSingle()
      currencyExponent.value = c?.minor_unit_exponent ?? 2
    }

    loading.value = false
  }

  const myMembership = computed(
    () => members.value.find((m) => m.user_id === user.value?.id) ?? null,
  )
  const isOwner = computed(() => myMembership.value?.role === 'owner')
  const isArchived = computed(
    () => trip.value?.status === 'archived' || publicTrip.value?.status === 'archived',
  )

  /**
   * v2-14-17: true for visitors and joined followers — the tab pages'
   * read-only render mode hides every write affordance (plan §4.1).
   */
  const isViewer = computed(() => viewer.value === 'follower' || viewer.value === 'visitor')

  /** §6.2 stable member ordering: joined_at, then id. */
  const membersCanonical = computed(() =>
    [...members.value].sort(
      (a, b) =>
        a.joined_at.localeCompare(b.joined_at) || a.id.localeCompare(b.id),
    ),
  )

  /** The curated directory for non-members (D-PT-10), empty for members. */
  const memberDirectory = computed<PublicMemberDirEntry[]>(() =>
    viewer.value === 'member' ? [] : (publicTrip.value?.members ?? []),
  )

  /** Display name by member id — members first, then the directory. */
  const memberName = computed(
    () => (memberId: string) =>
      members.value.find((m) => m.id === memberId)?.display_name ??
      memberDirectory.value.find((m) => m.id === memberId)?.display_name ??
      'Unknown',
  )

  return {
    trip,
    members,
    membersCanonical,
    memberDirectory,
    memberName,
    loading,
    stale,
    load,
    myMembership,
    isOwner,
    isArchived,
    viewer,
    publicTrip,
    isViewer,
    currencyExponent,
  }
}
