<script setup lang="ts">
/**
 * Explore public trips (v2-14-17, plan §1.2): the discovery surface —
 * every public active trip, search by name, sort (Newest / Most joined),
 * page size 12 with "Load more".
 *
 * The card carries trip name, dates, owner name, joiner/member counts,
 * capacity, the join-mode badge and the viewer's own state button
 * (Join / Request / Pending — cancel / Following — leave / Member /
 * Your trip / Full). Writes refuse offline with a toast (D-PT-07).
 *
 * Design (D-PT-08): the current system, not a bespoke identity — the
 * liquid-glass slab list of /trips, the app's badge vocabulary, the
 * SF-Symbols-style line icons. Poll-on-visit only: non-members get no
 * realtime for public trips (plan §2.3).
 */
import { formatDateRange, initialOf } from '~/lib/trips'
import {
  EXPLORE_SORTS,
  EXPLORE_SORT_LABELS,
  JOIN_ACTION_LABELS,
  joinAction,
  joinerCountLabel,
  joinModeLabel,
  publicTripErrorMessage,
  type ExploreSort,
} from '~/lib/publicTrips'
import {
  browserOffline,
  OFFLINE_BLOCKED_MESSAGE,
} from '~/lib/offline'
import type { ExploreTripRow } from '~/types/database.types'

definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Explore trips' })

const supabase = useSupabase()

const {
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
} = useExplore()

const joinError = ref('')
const joinNotice = ref('')
const acting = ref('')

let searchTimer: ReturnType<typeof setTimeout> | undefined

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    applySearch(search.value)
  }, 300)
}

onMounted(() => {
  load()
})

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

// ── Join state actions (all RPC-only; refuse offline with a toast) ────
async function onJoin(trip: ExploreTripRow) {
  if (browserOffline()) {
    joinError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  acting.value = trip.trip_id
  joinError.value = ''
  joinNotice.value = ''
  const rpc = trip.join_mode === 'approval' ? 'request_join_public_trip' : 'join_public_trip'
  const { error } = await supabase.rpc(rpc, { p_trip_id: trip.trip_id })
  acting.value = ''
  if (error) {
    joinError.value = publicTripErrorMessage(error.message)
    return
  }
  joinNotice.value =
    trip.join_mode === 'approval'
      ? 'Request sent — the owner approves it next.'
      : 'Joined — you follow this trip now.'
  await load()
}

async function onCancel(trip: ExploreTripRow) {
  if (browserOffline()) {
    joinError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  acting.value = trip.trip_id
  const { error } = await supabase.rpc('cancel_join_request', { p_trip_id: trip.trip_id })
  acting.value = ''
  if (error) {
    joinError.value = publicTripErrorMessage(error.message)
    return
  }
  joinNotice.value = 'Request cancelled.'
  await load()
}

async function onLeave(trip: ExploreTripRow) {
  if (browserOffline()) {
    joinError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  acting.value = trip.trip_id
  const { error } = await supabase.rpc('leave_public_trip', { p_trip_id: trip.trip_id })
  acting.value = ''
  if (error) {
    joinError.value = publicTripErrorMessage(error.message)
    return
  }
  joinNotice.value = 'You stopped following this trip.'
  await load()
}

function cardAction(trip: ExploreTripRow) {
  return joinAction(trip.my_state, trip.join_mode, trip.is_full)
}

/** The viewer's own trip/member/follower rows link straight into the trip. */
function cardHref(trip: ExploreTripRow): string | null {
  const action = cardAction(trip)
  return action === 'member' || action === 'owner' || action === 'leave'
    ? `/trips/${trip.trip_id}`
    : null
}
</script>

<template>
  <div class="mx-auto w-full max-w-3xl px-4 py-10">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">Explore trips</h1>
        <p class="text-muted-foreground mt-1 text-sm">
          Public trips shared by other pasyal users. Follow along, or ask to join.
        </p>
      </div>
    </div>

    <p v-if="joinError" class="text-destructive mb-4 text-sm" role="alert">{{ joinError }}</p>
    <p v-if="joinNotice" class="text-primary mb-4 text-sm" role="status">{{ joinNotice }}</p>

    <!-- Search + sort (plan §1.2; D-PT-02: name-only) -->
    <div class="mb-4 flex flex-wrap gap-2">
      <div class="relative min-w-0 flex-1">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          class="text-muted-foreground/60 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M21 21l-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
          />
        </svg>
        <Input
          v-model="search"
          class="pl-9"
          placeholder="Search by trip name"
          aria-label="Search trips by name"
          data-testid="explore-search"
          @input="onSearchInput"
        />
      </div>
      <select
        :value="sort"
        class="h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-[inset_0_1px_2px_rgb(3_18_12/0.05)] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label="Sort trips"
        data-testid="explore-sort"
        @change="applySort(($event.target as HTMLSelectElement).value as ExploreSort)"
      >
        <option v-for="s in EXPLORE_SORTS" :key="s" :value="s">{{ EXPLORE_SORT_LABELS[s] }}</option>
      </select>
    </div>

    <p
      v-if="stale"
      class="mb-4 rounded-xl border border-amber-300/80 bg-amber-50/85 px-4 py-3 text-sm text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-200"
      role="status"
      data-testid="stale-banner"
    >
      You're offline — showing public trips as you last viewed them (possibly outdated). Joining
      needs a connection.
    </p>

    <div v-if="loading" class="text-muted-foreground py-16 text-center text-sm">
      Finding public trips…
    </div>

    <div v-else-if="loadError" class="grid gap-3 py-16 text-center">
      <p class="text-destructive text-sm" role="alert">{{ loadError }}</p>
      <div><Button variant="outline" @click="load">Try again</Button></div>
    </div>

    <template v-else>
      <EmptyState
        v-if="rows.length === 0"
        title="No public trips yet"
        description="When a trip owner publishes a trip, it shows up here for everyone to discover."
      />

      <!-- The public card list (the glass-slab language of /trips, richer
           rows for the discovery context — one line of name, one line of
           meta, actions trailing). -->
      <div
        v-else
        class="glass divide-y divide-border/60 overflow-hidden rounded-2xl"
        data-testid="explore-list"
      >
        <div v-for="trip in rows" :key="trip.trip_id" class="px-4 py-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <component
                :is="cardHref(trip) ? 'NuxtLink' : 'div'"
                :to="cardHref(trip) ?? undefined"
                class="block truncate font-semibold"
                :class="cardHref(trip) ? 'hover:underline' : ''"
              >
                {{ trip.name }}
              </component>
              <p class="text-muted-foreground mt-1 text-sm">
                {{ formatDateRange(trip.start_date, trip.end_date) }} · by
                {{ trip.owner_name }} · {{ joinerCountLabel(trip.joiner_count, trip.capacity) }}
              </p>
            </div>
            <span
              class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
              aria-hidden="true"
            >
              {{ initialOf(trip.owner_name) }}
            </span>
          </div>

          <div class="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline">{{ joinModeLabel(trip.join_mode) }}</Badge>
            <Badge v-if="trip.joiner_count > 0 || trip.capacity !== null" variant="secondary">
              {{ trip.member_count }} {{ trip.member_count === 1 ? 'member' : 'members' }}
            </Badge>

            <span class="ms-auto flex items-center gap-2">
              <!-- The viewer's own-state button (join-state machine, §lib). -->
              <Button
                v-if="cardAction(trip) === 'join' || cardAction(trip) === 'request'"
                size="sm"
                :disabled="acting === trip.trip_id"
                :data-testid="`join-${trip.trip_id}`"
                @click="onJoin(trip)"
              >
                {{ acting === trip.trip_id ? '…' : JOIN_ACTION_LABELS[cardAction(trip)] }}
              </Button>
              <Button
                v-else-if="cardAction(trip) === 'cancel'"
                size="sm"
                variant="outline"
                :disabled="acting === trip.trip_id"
                @click="onCancel(trip)"
              >
                {{ JOIN_ACTION_LABELS.cancel }}
              </Button>
              <Button
                v-else-if="cardAction(trip) === 'leave'"
                size="sm"
                variant="outline"
                :disabled="acting === trip.trip_id"
                @click="onLeave(trip)"
              >
                {{ JOIN_ACTION_LABELS.leave }}
              </Button>
              <Badge v-else-if="cardAction(trip) === 'full'" variant="secondary">
                {{ JOIN_ACTION_LABELS.full }}
              </Badge>
              <Badge v-else variant="outline">{{ JOIN_ACTION_LABELS[cardAction(trip)] }}</Badge>
            </span>
          </div>
        </div>
      </div>

      <div v-if="!exhausted && rows.length" class="mt-4 text-center">
        <Button variant="outline" :disabled="loadingMore" data-testid="explore-load-more" @click="loadMore">
          {{ loadingMore ? 'Loading…' : 'Load more' }}
        </Button>
      </div>
    </template>
  </div>
</template>
