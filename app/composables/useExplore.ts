import type { ExploreTripRow } from '~/types/database.types'
import { mergeExploreRows, EXPLORE_SORTS, type ExploreSort } from '~/lib/publicTrips'
import {
  browserOffline,
  isNetworkError,
  OFFLINE_NO_SNAPSHOT,
  readSnapshot,
  saveSnapshot,
  snapshotKey,
} from '~/lib/offline'

/**
 * The Explore page's list state (v2-14-17, plan §1.2): search by name,
 * sort (Newest / Most joined), page size 12 with "Load more".
 *
 * Poll-on-visit, deliberately: non-members get no realtime for public
 * trips (plan §2.3) — the list refreshes whenever the page is opened.
 *
 * Offline: renders the last snapshot with the stale banner (the /trips
 * convention, FR-PWA-03); Join/Request refuse at the call site (D-PT-07).
 */
export function useExplore() {
  const supabase = useSupabase()

  const rows = ref<ExploreTripRow[]>([])
  const loading = ref(true)
  const loadError = ref('')
  const stale = ref(false)
  const search = ref('')
  const sort = ref<ExploreSort>('newest')
  /** True when the last page was returned short — no more to load. */
  const exhausted = ref(false)
  const loadingMore = ref(false)
  const offset = ref(0)

  async function fetchPage(nextOffset: number): Promise<ExploreTripRow[]> {
    const { data, error } = await supabase.rpc('explore_trips', {
      p_limit: 12,
      p_offset: nextOffset,
      p_search: search.value.trim() || null,
      p_sort: sort.value,
    })
    if (error) throw error
    return (data as ExploreTripRow[]) ?? []
  }

  function snapshotKeyNow(): string {
    // Snapshot per sort+search so a re-visit with the same filters
    // restores what the user last saw; the default view is '__default'.
    const key = search.value.trim() ? `${sort.value}:${search.value.trim()}` : '__default'
    return snapshotKey('explore', key)
  }

  async function load() {
    if (browserOffline()) {
      const snap = readSnapshot<ExploreTripRow[]>(window.localStorage, snapshotKeyNow())
      if (snap) {
        rows.value = snap.data
        stale.value = true
        loading.value = false
        return
      }
      loadError.value = OFFLINE_NO_SNAPSHOT
      loading.value = false
      return
    }

    loading.value = loadingMore.value ? loading.value : true
    loadError.value = ''
    try {
      const page = await fetchPage(0)
      rows.value = page
      offset.value = page.length
      exhausted.value = page.length < 12
      stale.value = false
      if (import.meta.client) {
        saveSnapshot(window.localStorage, snapshotKeyNow(), page, Date.now())
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load trips.'
      if (import.meta.client && isNetworkError(message)) {
        const snap = readSnapshot<ExploreTripRow[]>(window.localStorage, snapshotKeyNow())
        if (snap) {
          rows.value = snap.data
          stale.value = true
          loading.value = false
          return
        }
      }
      loadError.value = message
    } finally {
      loading.value = false
    }
  }

  async function loadMore() {
    if (loadingMore.value || exhausted.value || stale.value) return
    loadingMore.value = true
    try {
      const page = await fetchPage(offset.value)
      rows.value = mergeExploreRows(rows.value, page)
      offset.value += page.length
      exhausted.value = page.length < 12
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : 'Could not load more trips.'
    } finally {
      loadingMore.value = false
    }
  }

  /** Applies the search box (client-side debounce lives at the page). */
  function applySearch(term: string) {
    search.value = term
    exhausted.value = false
    offset.value = 0
    return load()
  }

  /** Applies the sort select. */
  function applySort(next: ExploreSort) {
    if (!EXPLORE_SORTS.includes(next)) return
    sort.value = next
    exhausted.value = false
    offset.value = 0
    return load()
  }

  return {
    rows,
    loading,
    loadingMore,
    loadError,
    stale,
    search,
    sort,
    exhausted,
    load,
    loadMore,
    applySearch,
    applySort,
  }
}
