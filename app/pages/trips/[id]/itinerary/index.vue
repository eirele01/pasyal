<script setup lang="ts">
/**
 * Itinerary day view (UI-10): ordered items per day (FR-ITN-01/02),
 * real-time for every member (FR-ITN-05), reorder + move between days
 * (FR-ITN-04), the "edited by" indicator (FR-ITN-06), "Open in maps app"
 * deep links (FR-ITN-09), the optional booking link and category icon
 * (FR-ITN-11), and extra-day management (FR-ITN-01).
 *
 * Writes are disabled on archived trips (BR-03) — the UI hides the
 * controls and the database refuses them anyway.
 *
 * v2.10-3 (D45): the item card shows one line per fact, in the owner's
 * order — Title, Time, Location, Description, Open booking, Open in
 * Maps, Edited by — and every info line clamps at 3 lines
 * (`break-words line-clamp-3`), so a pasted essay or long place name
 * can no longer stretch a card into a wall of text.
 *
 * v2-13-3 (owner-requested): the day cards clip their contents to the
 * rounded silhouette (overflow-hidden — the square-cornered day header
 * band used to bleed past the rounded corners), and no glass surface on
 * this page carries backdrop-filter: the day-filter pills sit inside an
 * overflow-x-auto scroller and Chromium composites backdrop-filter
 * children of a scroll clip against an unpainted (black) region — the
 * sharp-cornered black plate the owner saw under the glass. The pills
 * and the in-card link pills take the resting material (tint, hairline,
 * highlight, ambient shadow — no blur), which is the design system's
 * own rule for surfaces nothing scrolls beneath.
 *
 * M5 (FR-PWA-03/04): offline loads fall back to the last snapshot (marked
 * "possibly outdated"); add/edit item while offline is queued and shows
 * instantly as a pending item (§10.2). Destructive and atomic actions
 * (delete, reorder, add/remove day) need a connection and say so.
 *
 * v2-14-5 (owner request, five fixes):
 *   1. Day labels follow the card's POSITION, not the stored day_index —
 *      removing a day leaves a gap in day_index (the sync trigger only
 *      renumbers on trip-date edits), and the owner expects the old Day 2
 *      to become Day 1.
 *   2. Item numbers follow the full itinerary order (day, then sort), the
 *      same order the map numbers its pins — the old source (index in the
 *      globally (sort_order, id)-sorted list) interleaved days and made
 *      the numbers jump around whenever an item was added.
 *   3. Every icon on this page is a stroked line icon now (24×24 viewBox,
 *      lucide-style), the same family the expenses page uses — the emoji
 *      set (category, clock, pin, pencil, trash) is gone; shared
 *      categories reuse the expenses paths exactly, and the two link
 *      pills are text-only chips (the expenses row action is text-only
 *      too — see the pills' template note).
 *   4. "Open booking" and "Open in Maps" sit side by side in ONE row.
 *   5. The add-item dialog has no Day select — the day is the card you
 *      opened it from (the edit dialog keeps the item's day, also fixed).
 *
 * v2-14-9 (owner report): the two link pills STILL wrapped on real
 * phones — squeezed between the number circle and the two action-button
 * columns, the content column can measure under the pills' combined
 * width (text zoom / narrow devices), and the v2-14-5 flex-wrap then
 * stacked them. The item card is a two-band layout now: the facts row
 * (number · title/time/place/description · action buttons) is followed
 * by a FULL-CARD-WIDTH footer band holding the pills and the "edited
 * by" line (both indented to the content column, pl-10), so the two
 * pills share one line by construction — nowrap, with the labels'
 * truncation as an ultra-narrow last resort. The owner-approved fact
 * ORDER (D45) is unchanged: Title, Time, Location, Description, Open
 * booking, Open in Maps, Edited by.
 */
import { buildGeoLinks, categoryIconPaths, categoryLabel, dayLabel, formatDateShort, formatTimeRange } from '~/lib/itinerary'
import { TOUR_EVENT } from '~/lib/tour'
import type { ItineraryDay, ItemWithEditor } from '~/types/database.types'
import type { MergedItem } from '~/lib/offline'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const tripId = route.params.id as string

const { trip, load: loadTrip, isArchived, isViewer } = useTripData(tripId)
const {
  days,
  items,
  loading,
  loadError,
  stale,
  load: loadItinerary,
  addItem,
  updateItem,
  deleteItem,
  moveWithinDay,
  addDay,
  removeDay,
} = useItinerary(tripId)

useSeoMeta({ title: 'Itinerary' })

const actionError = ref('')
const notice = ref('')

// ── Add / edit dialog state ────────────────────────────────────────────
const formOpen = ref(false)
const editing = ref<ItemWithEditor | null>(null)
const formDayId = ref('')

function openAdd(day: ItineraryDay) {
  editing.value = null
  formDayId.value = day.id
  actionError.value = ''
  formOpen.value = true
}

function openEdit(item: ItemWithEditor) {
  editing.value = item
  formDayId.value = item.day_id
  actionError.value = ''
  formOpen.value = true
}

async function onSave(payload: Parameters<typeof addItem>[0]) {
  try {
    if (editing.value) {
      await updateItem(editing.value.id, payload)
      notice.value = 'Item updated.'
    } else {
      await addItem(payload)
      notice.value = 'Item added.'
    }
    formOpen.value = false
    // Offline queue: the write is pending, not saved (FR-PWA-04).
    if (!navigator.onLine) notice.value = 'Saved offline — it will sync when you\u2019re back online.'
  } catch (err) {
    actionError.value = (err as Error).message
  }
}

// ── Delete confirmation ────────────────────────────────────────────────
const deleteTarget = ref<ItemWithEditor | null>(null)
const deleting = ref(false)

// v-model needs a settable expression; closing the dialog clears the target.
const deleteOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (open: boolean) => {
    if (!open) deleteTarget.value = null
  },
})

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await deleteItem(deleteTarget.value.id)
    notice.value = 'Item deleted.'
    deleteTarget.value = null
  } catch (err) {
    actionError.value = (err as Error).message
  } finally {
    deleting.value = false
  }
}

// ── Day management ─────────────────────────────────────────────────────
async function onAddDay() {
  actionError.value = ''
  try {
    await addDay()
    notice.value = 'Day added at the end of the itinerary.'
  } catch (err) {
    actionError.value = (err as Error).message
  }
}

/** Extra days sit beyond the trip's end date (FR-ITN-01). */
function isExtraDay(day: ItineraryDay): boolean {
  return !!trip.value && day.date > trip.value.end_date
}

// ── v2-14-5 fix 1: day labels by position, not stored day_index ──────
// removeDay is a direct itinerary_days delete; the trips-sync trigger
// that renumbers day_index only fires on trip inserts/updates, so the
// stored index keeps a gap after a delete. Days load ordered by
// day_index, so the position is always the contiguous rank the owner
// sees: deleting Day 1 really does turn the old Day 2 into Day 1.
function dayPosition(day: ItineraryDay): number {
  return days.value.findIndex((d) => d.id === day.id)
}

function dayItems(dayId: string): MergedItem[] {
  return items.value.filter((i) => i.day_id === dayId)
}

// ── v2-14-5 fix 2: item numbers in full itinerary order ──────────────
// The old circle number was `items.indexOf(item) + 1`, and `items` loads
// globally ordered by (sort_order, id) — sort_order is per-day, so the
// list interleaves days and the numbers rumbled whenever anything was
// added. Numbers now follow (day_index, sort_order, id) — the exact
// order the map numbers its pins, so a row and its pin always agree.
const itemNumbers = computed<Map<string, number>>(() => {
  const dayOrder = new Map(days.value.map((d) => [d.id, d.day_index]))
  const ordered = [...items.value].sort((a, b) => {
    const da = dayOrder.get(a.day_id) ?? 0
    const db = dayOrder.get(b.day_id) ?? 0
    if (da !== db) return da - db
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
    // Same tie-break as the map page (§8: no created_at column on
    // itinerary_items — sorting by it would crash on real rows).
    return a.id.localeCompare(b.id)
  })
  return new Map(ordered.map((item, i) => [item.id, i + 1]))
})

function itemNumber(item: MergedItem): number {
  return itemNumbers.value.get(item.id) ?? 0
}

// ── v2-14-5 fix 3: the page's line icons (lucide-style, 24×24 viewBox,
// stroked — the expenses page's icon family). The category paths come
// from ~/lib/itinerary so they stay unit-tested; these row/controls
// glyphs are page-local, like the expenses page's search/filter icons. ─
const ICON_CLOCK = ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20', 'M12 6v6l4 2']
const ICON_PIN = ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z']
const ICON_PENCIL = ['M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3Z']
const ICON_TRASH = [
  'M3 6h18',
  'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
  'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  'M10 11v6',
  'M14 11v6',
]

// ── Day filter (v2.13-2, owner request) ──────────────────────────
// One scrollable clip line of pills — "All" + one per itinerary day
// (extra days included) — above the day cards. 'all' shows every day;
// a day id narrows the list to that day's card. The row renders once
// there is more than one day to filter (a one-day itinerary has
// nothing to segment); the pills mirror the map tab's day filter
// (Button sm, filled = active) so the two screens read as one family.
const activeDayFilter = ref<'all' | string>('all')

const visibleDays = computed<ItineraryDay[]>(() =>
  activeDayFilter.value === 'all'
    ? days.value
    : days.value.filter((d) => d.id === activeDayFilter.value),
)

// Offline-queued writes sync in the background: reload when they land
// (FR-PWA-04 / E2E-08 pattern).
useQueueSynced(() => {
  if (navigator.onLine) loadItinerary()
})

async function onRemoveDay(day: ItineraryDay) {
  actionError.value = ''
  try {
    await removeDay(day.id)
    notice.value = 'Empty day removed.'
    // v2.13-2: removing the day the list is filtered to falls back to All.
    if (activeDayFilter.value === day.id) activeDayFilter.value = 'all'
  } catch (err) {
    actionError.value = (err as Error).message
  }
}

// ── Item actions ───────────────────────────────────────────────────────
async function onMove(dayId: string, item: ItemWithEditor, direction: -1 | 1) {
  actionError.value = ''
  try {
    await moveWithinDay(dayId, item.id, direction)
  } catch (err) {
    actionError.value = (err as Error).message
  }
}

/** Maps deep link for an item with coordinates (FR-ITN-09).
 *
 * v2.4 fix (restored in v2.6.1): the "Open in maps" anchor uses the
 * UNIVERSAL web URL (maps.google.com/?q=…) — the geo: URI it previously
 * bound throws "scheme does not have a registered handler" in browsers
 * without an OS map handler (desktop Chrome/Edge, Firefox). The now-unused
 * mapsGeo() helper is gone. */
function mapsLink(item: ItemWithEditor): string {
  return item.lat !== null && item.lng !== null ? buildGeoLinks(item.lat, item.lng).webUrl : ''
}

onMounted(async () => {
  if (!trip.value) await loadTrip()
  await loadItinerary()
})

// ── Onboarding tour cue (app/lib/tour.ts): the tour asks this page to ─
// open / close its real add-item dialog so the walkthrough can point at
// the actual form. Harmless when the tour is not running.
function onTourCue(event: Event) {
  const type = (event as CustomEvent<{ type?: string }>).detail?.type
  if (type === 'open-itinerary-form' && !isArchived.value && !isViewer.value) {
    const firstDay = days.value[0]
    if (firstDay) openAdd(firstDay)
  } else if (type === 'close-itinerary-form') {
    formOpen.value = false
  }
}

onMounted(() => window.addEventListener(TOUR_EVENT, onTourCue))
onBeforeUnmount(() => window.removeEventListener(TOUR_EVENT, onTourCue))

// FR-ITN-05: everyone sees adds/edits/reorders live (Supabase Realtime,
// RLS-filtered so only this trip's members receive events, NFR-SEC-04).
useRealtimeTables(
  [
    { table: 'itinerary_days', filter: `trip_id=eq.${tripId}` },
    { table: 'itinerary_items', filter: `trip_id=eq.${tripId}` },
  ],
  () => {
    loadItinerary()
  },
)
</script>

<template>
  <section aria-label="Itinerary">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold">Itinerary</h2>
      <Button v-if="!isArchived && !isViewer" size="sm" variant="outline" @click="onAddDay">
        + Add day
      </Button>
    </div>

    <p v-if="isArchived" class="text-muted-foreground mb-4 rounded-xl border border-border/60 bg-muted/40 px-4 py-3 text-sm">
      This trip is archived. The itinerary is read-only.
    </p>

    <p v-if="actionError" class="text-destructive mb-4 text-sm" role="alert">{{ actionError }}</p>

    <!-- Offline snapshot banner (FR-PWA-03: cached data is marked) ── -->
    <p
      v-if="stale && !loadError"
      class="mb-4 rounded-xl border border-amber-300/80 bg-amber-50/85 px-4 py-3 text-sm text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-200"
      role="status"
      data-testid="stale-banner"
    >
      You're offline — showing the itinerary you last viewed. It may be outdated: changes other
      members made since then aren't here yet.
    </p>
    <p v-if="notice" class="text-primary mb-4 text-sm" role="status">{{ notice }}</p>

    <!-- Day filter (v2.13-2): one scrollable clip line — "All" + every
         itinerary day. It never wraps; on narrow screens the row scrolls
         horizontally with the scrollbar hidden (touch/trackpad still
         scroll it). The filled pill is the active filter; the day cards
         below narrow to it. -->
    <div
      v-if="!loading && !loadError && days.length > 1"
      class="day-filter -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label="Filter itinerary by day"
      data-testid="itinerary-day-filter"
    >
      <Button
        size="sm"
        :variant="activeDayFilter === 'all' ? 'default' : 'outline'"
        class="shrink-0"
        :aria-pressed="activeDayFilter === 'all'"
        @click="activeDayFilter = 'all'"
      >
        All
      </Button>
      <Button
        v-for="day in days"
        :key="day.id"
        size="sm"
        :variant="activeDayFilter === day.id ? 'default' : 'outline'"
        class="shrink-0"
        :aria-pressed="activeDayFilter === day.id"
        @click="activeDayFilter = day.id"
      >
        {{ dayLabel(dayPosition(day)) }}
      </Button>
    </div>

    <div v-if="loading" class="text-muted-foreground py-10 text-center text-sm">Loading itinerary…</div>
    <div v-else-if="loadError" class="text-destructive py-10 text-center text-sm">{{ loadError }}</div>

    <!-- Empty state (NFR-UX-06, shared component since M6) -->
    <EmptyState
      v-else-if="days.length === 0"
      title="No itinerary yet"
      description="Days normally come from the trip dates. Add a day to start planning."
    >
      <template v-if="!isArchived && !isViewer" #action>
        <Button size="sm" data-tour="add-itinerary" @click="onAddDay">+ Add the first day</Button>
      </template>
    </EmptyState>

    <div v-else class="grid gap-6">
      <article
        v-for="day in visibleDays"
        :key="day.id"
        class="glass overflow-hidden rounded-2xl"
        :data-day-index="day.day_index"
        :data-date="day.date"
      >
        <header class="bg-foreground/[0.03] dark:bg-foreground/[0.06] flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
          <div>
            <h3 class="font-semibold">{{ dayLabel(dayPosition(day)) }}</h3>
            <p class="text-muted-foreground text-xs">
              {{ formatDateShort(day.date) }}
              <span v-if="isExtraDay(day)" class="ml-1">· extra day</span>
            </p>
          </div>
          <div v-if="!isArchived && !isViewer" class="flex gap-2">
            <Button size="sm" variant="outline" data-tour="add-itinerary" @click="openAdd(day)">+ Add item</Button>
            <Button
              v-if="dayItems(day.id).length === 0"
              size="sm"
              variant="outline"
              class="text-destructive"
              :aria-label="`Remove empty ${dayLabel(dayPosition(day))}`"
              @click="onRemoveDay(day)"
            >
              Remove day
            </Button>
          </div>
        </header>

        <ol v-if="dayItems(day.id).length" class="divide-y">
          <li
            v-for="item in dayItems(day.id)"
            :key="item.id"
            class="px-4 py-3"
            :data-item-title="item.title"
          >
            <!-- v2-14-9: two-band item card — this first band is the facts
                 row (number circle · content column · action buttons);
                 the link pills and "edited by" moved to a full-width footer
                 band below so the pills can never wrap. -->
            <div class="flex gap-3">
            <span
              class="bg-primary/10 text-primary ring-primary/15 shadow-[inset_0_1px_0_0_var(--glass-highlight)] mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ring-1"
              aria-hidden="true"
              data-testid="item-number"
            >
              {{ itemNumber(item) }}
            </span>
            <div class="min-w-0 flex-1">
              <!-- v2.10-3 (D45): one line per fact, owner's order. -->
              <!-- 1 · Title (v2-14-5: the category icon is the expenses
                   page's line-icon family; uncategorized items show none —
                   FR-ITN-11 keeps the icon optional). -->
              <p class="font-medium leading-snug break-words line-clamp-3">
                <span
                  v-if="item.category"
                  class="text-primary mr-1 inline-flex shrink-0 items-center align-[-2px]"
                  role="img"
                  :aria-label="categoryLabel(item.category)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    class="size-4"
                  >
                    <path v-for="(d, i) in categoryIconPaths(item.category)" :key="i" :d="d" />
                  </svg>
                </span>
                {{ item.title }}
                <Badge
                  v-if="item.pendingSync"
                  variant="outline"
                  class="border-amber-500 text-amber-700 ml-1"
                >
                  Pending sync
                </Badge>
              </p>
              <!-- 2 · Time -->
              <p
                v-if="formatTimeRange(item.start_time, item.end_time)"
                class="text-muted-foreground mt-1 break-words text-xs line-clamp-3"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  class="mr-1 inline size-3.5 shrink-0 align-[-2px]"
                >
                  <path v-for="(d, i) in ICON_CLOCK" :key="i" :d="d" />
                </svg>
                {{ formatTimeRange(item.start_time, item.end_time) }}
              </p>
              <!-- 3 · Location -->
              <p
                v-if="item.place_name"
                class="text-muted-foreground mt-0.5 break-words text-xs line-clamp-3"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  class="mr-1 inline size-3.5 shrink-0 align-[-2px]"
                >
                  <path v-for="(d, i) in ICON_PIN" :key="i" :d="d" />
                </svg>
                {{ item.place_name }}
              </p>
              <!-- 4 · Description -->
              <p
                v-if="item.description"
                class="text-muted-foreground mt-1 break-words text-sm leading-snug line-clamp-3"
              >
                {{ item.description }}
              </p>
            </div>
            <div v-if="!isArchived && !isViewer" class="flex flex-col gap-1">
              <div class="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  class="h-7 w-7 p-0"
                  :aria-label="`Move ${item.title} up`"
                  @click="onMove(day.id, item, -1)"
                >
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  class="h-7 w-7 p-0"
                  :aria-label="`Move ${item.title} down`"
                  @click="onMove(day.id, item, 1)"
                >
                  ↓
                </Button>
              </div>
              <div class="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  class="h-7 w-7 p-0"
                  :aria-label="`Edit ${item.title}`"
                  @click="openEdit(item)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    class="size-3.5"
                  >
                    <path v-for="(d, i) in ICON_PENCIL" :key="i" :d="d" />
                  </svg>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  class="text-destructive h-7 w-7 p-0"
                  :aria-label="`Delete ${item.title}`"
                  @click="deleteTarget = item"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    class="size-3.5"
                  >
                    <path v-for="(d, i) in ICON_TRASH" :key="i" :d="d" />
                  </svg>
                </Button>
              </div>
            </div>
            </div>
            <!-- 5 + 6 · Open booking / Open in Maps — v2-14-5 put the two
                 pills in one row; v2-14-9 moves that row OUT of the
                 flanked content column into a full-card-width footer band
                 (the column measured under the pills' combined width on
                 real phones, so the v2-14-5 flex-wrap stacked them again).
                 nowrap + the full width guarantee ONE line; the labels'
                 own truncation only fires on ultra-narrow screens. The
                 pills stay text-only compact chips (the line icons live
                 in the facts and the category glyph). Resting glass (no
                 backdrop-filter): see the v2-13-3 header note. -->
            <div
              v-if="item.external_url || mapsLink(item)"
              class="mt-1.5 flex flex-nowrap items-center gap-1.5 pl-10"
            >
              <a
                v-if="item.external_url"
                :href="item.external_url"
                target="_blank"
                rel="noopener"
                class="text-primary border-primary/30 bg-primary/10 hover:bg-primary/15 shadow-[inset_0_1px_0_0_var(--glass-highlight)] flex w-fit max-w-full min-w-0 items-center rounded-full border px-2 py-1 text-[11px] font-medium"
              >
                <span class="truncate">Open booking</span>
              </a>
              <a
                v-if="mapsLink(item)"
                :href="mapsLink(item)"
                target="_blank"
                rel="noopener"
                class="text-primary border-primary/30 bg-primary/10 hover:bg-primary/15 shadow-[inset_0_1px_0_0_var(--glass-highlight)] flex w-fit max-w-full min-w-0 items-center rounded-full border px-2 py-1 text-[11px] font-medium"
              >
                <span class="truncate">Open in Maps</span>
              </a>
            </div>
            <!-- 7 · Edited by (FR-ITN-06) — same footer band, same indent. -->
            <p
              v-if="item.updated_by_name"
              class="text-muted-foreground/80 mt-2 break-words pl-10 text-[11px] line-clamp-3"
              title="FR-ITN-06"
            >
              edited by {{ item.updated_by_name }}
            </p>
          </li>
        </ol>

        <p v-else class="text-muted-foreground px-4 py-6 text-center text-sm">
          Nothing planned for this day yet.
        </p>
      </article>
    </div>

    <!-- Add / edit item (UI-11) -->
    <Dialog v-model:open="formOpen">
      <DialogContent class="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader data-tour="itinerary-form">
          <DialogTitle>{{ editing ? 'Edit itinerary item' : 'Add itinerary item' }}</DialogTitle>
          <DialogDescription>
            Everyone in the trip sees changes immediately. If two people edit the same item, the
            last save wins.
          </DialogDescription>
        </DialogHeader>
        <!-- v2-14-5: no :days prop — the form has no Day select; the day
             comes from the card that opened it (or the item's own day
             when editing). -->
        <ItineraryItemForm
          :key="editing?.id ?? formDayId"
          :item="editing"
          :initial-day-id="formDayId"
          @save="onSave"
          @cancel="formOpen = false"
        />
      </DialogContent>
    </Dialog>

    <!-- Delete confirmation (§10.2 destructive actions) -->
    <Dialog v-model:open="deleteOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this item?</DialogTitle>
          <DialogDescription>
            “{{ deleteTarget?.title }}” will be removed for every member. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="deleteTarget = null">Cancel</Button>
          <Button variant="destructive" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? 'Deleting…' : 'Delete item' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>

<style scoped>
/* v2-13-3 (owner-requested): the day-filter pills live inside the
   overflow-x-auto scroller above the day cards. Chromium composites a
   backdrop-filter child of a scroll clip against the scroller's
   UNPAINTED overflow region — black in the backdrop texture — so on
   GPU-rasterized browsers each pill wore a sharp-cornered black plate
   behind its glass. The pills scroll with the page (nothing passes
   beneath them), so they take the resting material: same tint,
   hairline, specular top edge and ambient shadow — no blur, no plate.
   The active pill is solid (no .glass-btn) and is untouched. */
.day-filter :deep(.glass-btn) {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
</style>
