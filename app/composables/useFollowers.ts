import type { TripFollowerRow } from '~/types/database.types'
import { publicTripErrorMessage } from '~/lib/publicTrips'
import {
  browserOffline,
  isNetworkError,
  OFFLINE_BLOCKED_MESSAGE,
  OFFLINE_NO_SNAPSHOT,
  readSnapshot,
  saveSnapshot,
  snapshotKey,
} from '~/lib/offline'

/**
 * The owner's Followers card on the Members tab (v2-14-17, plan §1.4):
 * the pending approval queue + the joined-follower list, live-updating
 * over the trip_followers realtime publication (D-PT-03), plus every
 * queue action (approve / decline / remove / promote / demote) — all
 * RPC-only, the client holds no direct write path.
 *
 * Writes refuse offline with a clear message (D-PT-07): membership
 * changes are atomic decisions the server must guard.
 */
export function useFollowers(tripId: string) {
  const supabase = useSupabase()

  const pending = ref<TripFollowerRow[]>([])
  const joined = ref<TripFollowerRow[]>([])
  const loading = ref(true)
  const loadError = ref('')
  const stale = ref(false)

  type RowWithProfile = TripFollowerRow & {
    profile?: { display_name: string } | null
  }

  function applyRows(raw: RowWithProfile[]): TripFollowerRow[] {
    return raw.map((row) => ({
      id: row.id,
      trip_id: row.trip_id,
      user_id: row.user_id,
      status: row.status,
      requested_at: row.requested_at,
      joined_at: row.joined_at,
      // RLS: the owner may read a follower's profile (the v2-14-17
      // profiles policy extension); the fallback covers a deleted account.
      display_name: row.profile?.display_name || 'A pasyal user',
    }))
  }

  async function load() {
    if (browserOffline()) {
      const snap = readSnapshot<{ pending: TripFollowerRow[]; joined: TripFollowerRow[] }>(
        window.localStorage,
        snapshotKey('followers', tripId),
      )
      if (snap) {
        pending.value = snap.data.pending
        joined.value = snap.data.joined
        stale.value = true
        loading.value = false
        return
      }
      loadError.value = OFFLINE_NO_SNAPSHOT
      loading.value = false
      return
    }

    const { data, error } = await supabase
      .from('trip_followers')
      .select('*, profile:profiles!trip_followers_user_id_fkey(display_name)')
      .eq('trip_id', tripId)
      .order('requested_at', { ascending: true })

    if (error) {
      if (import.meta.client && isNetworkError(error.message)) {
        const snap = readSnapshot<{ pending: TripFollowerRow[]; joined: TripFollowerRow[] }>(
          window.localStorage,
          snapshotKey('followers', tripId),
        )
        if (snap) {
          pending.value = snap.data.pending
          joined.value = snap.data.joined
          stale.value = true
          loading.value = false
          return
        }
      }
      loadError.value = error.message
      loading.value = false
      return
    }

    const all = applyRows((data ?? []) as RowWithProfile[])
    pending.value = all.filter((row) => row.status === 'pending')
    joined.value = all.filter((row) => row.status === 'joined')
    loadError.value = ''
    stale.value = false
    loading.value = false

    if (import.meta.client) {
      saveSnapshot(
        window.localStorage,
        snapshotKey('followers', tripId),
        { pending: pending.value, joined: joined.value },
        Date.now(),
      )
    }
  }

  // Every queue action is RPC-only; each returns null on success or the
  // friendly error (publicTripErrorMessage maps the guards, D-PT-07
  // refuses offline).
  async function run(call: () => PromiseLike<{ error: { message: string } | null }>): Promise<string | null> {
    if (browserOffline()) return OFFLINE_BLOCKED_MESSAGE
    const { error } = await call()
    if (error) return publicTripErrorMessage(error.message)
    await load()
    return null
  }

  const approve = (followerId: string) =>
    run(() => supabase.rpc('approve_join_request', { p_follower_id: followerId }))
  const decline = (followerId: string) =>
    run(() => supabase.rpc('decline_join_request', { p_follower_id: followerId }))
  const remove = (followerId: string) =>
    run(() => supabase.rpc('remove_follower', { p_follower_id: followerId }))
  const promote = (followerId: string) =>
    run(() => supabase.rpc('promote_follower', { p_follower_id: followerId }))
  const demote = (memberId: string) =>
    run(() => supabase.rpc('demote_member', { p_member_id: memberId }))

  return {
    pending,
    joined,
    loading,
    loadError,
    stale,
    load,
    approve,
    decline,
    remove,
    promote,
    demote,
  }
}
