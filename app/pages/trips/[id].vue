<script setup lang="ts">
/**
 * Trip wrapper (UI-05): shared header with owner actions and the tab bar —
 * Expenses, Itinerary, Balances, Map, Members. M1 put the members content
 * on [id]/index.vue; M2 added Expenses and Balances; M3 added the Itinerary
 * and Map tabs; M4 mounts the live-location engine + sharing banner here
 * so transmission continues on every trip screen while sharing is on
 * (FR-LOC-04/11).
 *
 * Trip/member data is shared with the tabs through useTripData (useState),
 * and trips + trip_members changes stream in over Supabase Realtime
 * (FR-TRIP-04).
 *
 * v2-14-17 (Public Trips, plan §1.1/§1.3): a signed-in non-member gets
 * the VISITOR view — the curated header, tabs only for sections the
 * owner switched ON (the read-only render mode hides write affordances
 * in every tab), and the Join/Request button. The owner's Edit-trip
 * dialog gains the publish panel (switch + settings + confirmation),
 * and the Members tab shows the followers pending badge (D-PT-03).
 */
import { formatDateRange, validateTripInput } from '~/lib/trips'
import {
  JOIN_ACTION_LABELS,
  joinAction,
  joinerCountLabel,
  joinModeLabel,
  parseCapacityInput,
  publicTripErrorMessage,
  validateCapacityInput,
  visitorTabs,
  type JoinAction,
} from '~/lib/publicTrips'
import { browserOffline, OFFLINE_BLOCKED_MESSAGE } from '~/lib/offline'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const supabase = useSupabase()
const tripId = route.params.id as string

const { trip, members, loading, stale: tripStale, load, isOwner, isArchived, publicTrip, isViewer } = useTripData(tripId)

useSeoMeta({ title: 'Trip' })

// ── Owner: edit trip dialog (FR-TRIP-04) ──────────────────────────────
const editOpen = ref(false)
const editName = ref('')
const editStart = ref('')
const editEnd = ref('')
const savingEdit = ref(false)

// ── Owner: archive / delete confirmation (FR-TRIP-05/06) ──────────────
const archiveOpen = ref(false)
const deleteOpen = ref(false)
const archiving = ref(false)
const deleting = ref(false)

const actionError = ref('')
const actionNotice = ref('')

type TripTab = { label: string; to: string; disabled: boolean; note?: string; icon: string[] }

// iOS pass (2026-11-12, style-guide.md → Tab bar): SF-Symbols-style line
// icons (stroke inherits the active tint) over 11 px labels — the iOS
// UITabBar anatomy. Separate constants per tab so the array types stay
// exact (noUncheckedIndexedAccess would widen a Record lookup to
// `string[] | undefined`).
const ICON_EXPENSES = [
  'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z',
  'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  'M6 12h.01M18 12h.01',
]
const ICON_ITINERARY = ['M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01']
const ICON_MAP = [
  'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z',
  'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
]
const ICON_BALANCES = ['M8 3 4 7l4 4', 'M4 7h16', 'M16 21l4-4-4-4', 'M20 17H4']
const ICON_MEMBERS = [
  'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
  'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  'M22 21v-2a4 4 0 0 0-3-3.87',
  'M16 3.13a4 4 0 0 1 0 7.75',
]

// v2-14-17: label → visitorTabs key (the plan's §1.3 gating).
const VISITOR_TAB_KEYS = {
  Expenses: 'expenses',
  Itinerary: 'itinerary',
  Map: 'map',
  Balances: 'balances',
  Members: 'members',
} as const

const tabs = computed<TripTab[]>(() => {
  const all: TripTab[] = [
    { label: 'Expenses', to: `/trips/${tripId}/expenses`, disabled: false, icon: ICON_EXPENSES },
    { label: 'Itinerary', to: `/trips/${tripId}/itinerary`, disabled: false, icon: ICON_ITINERARY },
    { label: 'Map', to: `/trips/${tripId}/map`, disabled: false, icon: ICON_MAP },
    { label: 'Balances', to: `/trips/${tripId}/balances`, disabled: false, icon: ICON_BALANCES },
    { label: 'Members', to: `/trips/${tripId}`, disabled: false, icon: ICON_MEMBERS },
  ]
  // v2-14-17: the visitor sees ONLY the sections the owner exposed —
  // with every toggle OFF the visitor gets no tabs at all (header +
  // join button only, the plan's §1.3 default).
  if (isViewer.value && publicTrip.value) {
    const allowed = new Set(visitorTabs(publicTrip.value))
    return all.filter((tab) => allowed.has(VISITOR_TAB_KEYS[tab.label as keyof typeof VISITOR_TAB_KEYS]))
  }
  return all
})

function isActive(path: string) {
  if (path === `/trips/${tripId}`) return route.path === path
  return route.path.startsWith(path)
}

/** v2.13-2 (owner request): the edit / archive / delete row is a
 *  Members-tab control — it renders only on the trip's first tab
 *  (`/trips/{id}`), so every other tab stays decluttered. The dialogs
 *  stay mounted here (harmless) — only the triggers are gated. */
const isMembersPage = computed(() => route.path === `/trips/${tripId}`)

// ── v2-14-17: visitor join actions (RPC-only; refuse offline, D-PT-07) ──
const joinBusy = ref(false)
const joinError = ref('')
const joinNotice = ref('')

const visitorAction = computed<JoinAction>(() => {
  const p = publicTrip.value
  if (!p) return 'full'
  return joinAction(p.my_state, p.join_mode, p.is_full)
})

async function visitorJoin(kind: 'join' | 'request' | 'cancel' | 'leave') {
  if (browserOffline()) {
    joinError.value = OFFLINE_BLOCKED_MESSAGE
    joinNotice.value = ''
    return
  }
  joinBusy.value = true
  joinError.value = ''
  joinNotice.value = ''
  const rpc =
    kind === 'join'
      ? 'join_public_trip'
      : kind === 'request'
        ? 'request_join_public_trip'
        : kind === 'cancel'
          ? 'cancel_join_request'
          : 'leave_public_trip'
  const { error } = await supabase.rpc(rpc, { p_trip_id: tripId })
  joinBusy.value = false
  if (error) {
    joinError.value = publicTripErrorMessage(error.message)
    return
  }
  joinNotice.value =
    kind === 'join'
      ? 'You follow this trip now.'
      : kind === 'request'
        ? 'Request sent — the owner approves it next.'
        : kind === 'cancel'
          ? 'Request cancelled.'
          : 'You stopped following this trip.'
  await load()
}

// ── v2-14-17: publish panel (owner, plan §1.1) ─────────────────────
const publishOpen = ref(false)
const publishing = ref(false)
/** True while an unpublished trip's switch is armed (the panel shows the settings before the confirm). */
const publishArmed = ref(false)
const pubJoinMode = ref<'open' | 'approval'>('open')
const pubJoinerRole = ref<'follower' | 'editor'>('follower')
const pubCapacity = ref('')
const pubShowItinerary = ref(false)
const pubShowMembers = ref(false)
const pubShowExpenses = ref(false)
const pubShowLocation = ref(false)

function openEdit() {
  if (!trip.value) return
  editName.value = trip.value.name
  editStart.value = trip.value.start_date
  editEnd.value = trip.value.end_date
  pubJoinMode.value = trip.value.public_join_mode
  pubJoinerRole.value = trip.value.public_joiner_role
  pubCapacity.value =
    trip.value.public_max_joiners === null ? '' : String(trip.value.public_max_joiners)
  pubShowItinerary.value = trip.value.public_show_itinerary
  pubShowMembers.value = trip.value.public_show_members
  pubShowExpenses.value = trip.value.public_show_expenses
  pubShowLocation.value = trip.value.public_show_location
  editOpen.value = true
}

async function saveEdit() {
  const invalid = validateTripInput(editName.value, editStart.value, editEnd.value)
  if (invalid) {
    actionError.value = invalid
    return
  }
  if (trip.value?.is_public) {
    const capacityInvalid = validateCapacityInput(pubCapacity.value)
    if (capacityInvalid) {
      actionError.value = capacityInvalid
      return
    }
  }
  savingEdit.value = true
  const { error } = await supabase
    .from('trips')
    .update({
      name: editName.value.trim(),
      start_date: editStart.value,
      end_date: editEnd.value,
      ...(trip.value?.is_public
        ? {
            public_join_mode: pubJoinMode.value,
            public_joiner_role: pubJoinerRole.value,
            public_max_joiners: parseCapacityInput(pubCapacity.value),
            public_show_itinerary: pubShowItinerary.value,
            public_show_members: pubShowMembers.value,
            public_show_expenses: pubShowExpenses.value,
            public_show_location: pubShowLocation.value,
          }
        : {}),
    })
    .eq('id', tripId)
  savingEdit.value = false

  if (error) {
    actionError.value = error.message
    return
  }
  actionError.value = ''
  editOpen.value = false
  publishOpen.value = false
  await load()
  await refreshPendingCount()
}

async function publishTrip() {
  if (browserOffline()) {
    actionError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  const capacityInvalid = validateCapacityInput(pubCapacity.value)
  if (capacityInvalid) {
    actionError.value = capacityInvalid
    return
  }
  publishing.value = true
  const { error } = await supabase
    .from('trips')
    .update({
      is_public: true,
      public_join_mode: pubJoinMode.value,
      public_joiner_role: pubJoinerRole.value,
      public_max_joiners: parseCapacityInput(pubCapacity.value),
      public_show_itinerary: pubShowItinerary.value,
      public_show_members: pubShowMembers.value,
      public_show_expenses: pubShowExpenses.value,
      public_show_location: pubShowLocation.value,
    })
    .eq('id', tripId)
  publishing.value = false
  publishOpen.value = false
  if (error) {
    actionError.value = error.message
    return
  }
  actionNotice.value = 'Trip published — it now appears on Explore.'
  await load()
}

async function unpublishTrip() {
  if (browserOffline()) {
    actionError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  publishing.value = true
  const { error } = await supabase.from('trips').update({ is_public: false }).eq('id', tripId)
  publishing.value = false
  if (error) {
    actionError.value = error.message
    return
  }
  actionNotice.value =
    'Trip unpublished — it left Explore. People already following keep their access.'
  await load()
}

// ── v2-14-17: followers pending badge (D-PT-03, owner view) ────────
const pendingCount = ref(0)

async function refreshPendingCount() {
  if (!isOwner.value) {
    pendingCount.value = 0
    return
  }
  const { count } = await supabase
    .from('trip_followers')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .eq('status', 'pending')
  pendingCount.value = count ?? 0
}

onMounted(async () => {
  await load()
  if (trip.value) {
    useSeoMeta({ title: trip.value.name })
  }
  await refreshPendingCount()
})

// Edits by anyone stream back to every member (FR-TRIP-04).
// v2-14-17: trip_followers streams the queue to the owner's badge too
// (D-PT-03 — realtime on the new table, the migration's §10).
useRealtimeTables(
  [
    { table: 'trips', filter: `id=eq.${tripId}` },
    { table: 'trip_members', filter: `trip_id=eq.${tripId}` },
    { table: 'trip_followers', filter: `trip_id=eq.${tripId}` },
  ],
  () => {
    load()
    refreshPendingCount()
  },
)


// ── Owner: archive (FR-TRIP-05, locations deleted per FR-LOC-12) ──────
async function archiveTrip() {
  archiving.value = true
  const { error } = await supabase.from('trips').update({ status: 'archived' }).eq('id', tripId)
  archiving.value = false
  archiveOpen.value = false
  if (error) {
    actionError.value = error.message
    return
  }
  actionNotice.value = 'Trip archived. It is now read-only.'
  await load()
}

// ── Owner: delete (FR-TRIP-06, cascades all trip data) ────────────────
async function deleteTrip() {
  deleting.value = true
  const { error } = await supabase.from('trips').delete().eq('id', tripId)
  deleting.value = false
  if (error) {
    actionError.value = error.message
    return
  }
  await navigateTo('/trips', { replace: true })
}
</script>

<template>
  <div class="mx-auto w-full max-w-3xl px-4 pt-8 pb-28">
    <!-- Loading / not found (v2-14-17: a public trip keeps publicTrip
         set for a non-member, so "not found" means neither landed). -->
    <div v-if="loading" class="text-muted-foreground py-16 text-center text-sm">Loading trip…</div>
    <div v-else-if="!trip && !publicTrip" class="glass rounded-2xl border-dashed py-16 text-center">
      <p class="font-medium">Trip not found</p>
      <p class="text-muted-foreground mt-1 text-sm">
        You may not be a member, or the trip was deleted.
      </p>
      <Button class="mt-4" variant="outline" as-child>
        <NuxtLink to="/trips">Back to your trips</NuxtLink>
      </Button>
    </div>

    <template v-else>
      <!-- ── v2-14-17: VISITOR header (plan §1.3) ────────────────────
           A signed-in non-member gets the curated header + the join
           button + the exposed tabs only. The wall itself lives in the
           RLS; this header hides every owner affordance. -->
      <template v-if="isViewer && publicTrip">
        <div class="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
          <div class="min-w-0">
            <h1 class="truncate text-2xl font-bold tracking-tight">{{ publicTrip.name }}</h1>
            <p class="text-muted-foreground mt-1 text-sm">
              {{ formatDateRange(publicTrip.start_date, publicTrip.end_date) }} · by
              {{ publicTrip.owner_name }} ·
              {{ publicTrip.member_count }} {{ publicTrip.member_count === 1 ? 'member' : 'members' }}
              · {{ joinerCountLabel(publicTrip.joiner_count, publicTrip.capacity) }}
            </p>
          </div>
          <Badge class="justify-self-end" variant="outline">
            {{ joinModeLabel(publicTrip.join_mode) }}
          </Badge>
        </div>

        <p v-if="publicTrip.ended" class="text-muted-foreground mb-4 text-sm">
          This trip's dates have passed — it stays readable, but it can no longer be joined.
        </p>

        <!-- The viewer's own-state row: join / request / cancel / leave
             (RPC-only; refuses offline with a toast, D-PT-07). -->
        <div class="mb-4 flex flex-wrap items-center gap-2" data-testid="visitor-join-row">
          <Button
            v-if="visitorAction === 'join' || visitorAction === 'request'"
            size="sm"
            :disabled="joinBusy"
            data-testid="visitor-join-button"
            @click="visitorJoin(visitorAction === 'request' ? 'request' : 'join')"
          >
            {{ joinBusy ? '…' : JOIN_ACTION_LABELS[visitorAction] }}
          </Button>
          <Button
            v-else-if="visitorAction === 'cancel'"
            size="sm"
            variant="outline"
            :disabled="joinBusy"
            @click="visitorJoin('cancel')"
          >
            {{ JOIN_ACTION_LABELS.cancel }}
          </Button>
          <Button
            v-else-if="visitorAction === 'leave'"
            size="sm"
            variant="outline"
            :disabled="joinBusy"
            @click="visitorJoin('leave')"
          >
            {{ JOIN_ACTION_LABELS.leave }}
          </Button>
          <Badge v-else-if="visitorAction === 'full'" variant="secondary">
            {{ JOIN_ACTION_LABELS.full }}
          </Badge>
          <Badge v-else variant="outline">{{ JOIN_ACTION_LABELS[visitorAction] }}</Badge>

          <Badge v-if="publicTrip.my_state === 'follower'" variant="secondary">
            Following — view only
          </Badge>
        </div>

        <p v-if="joinError" class="text-destructive mb-4 text-sm" role="alert">{{ joinError }}</p>
        <p v-if="joinNotice" class="text-primary mb-4 text-sm" role="status">{{ joinNotice }}</p>

        <p
          v-if="tabs.length === 0"
          class="text-muted-foreground glass rounded-2xl border-dashed px-4 py-10 text-center text-sm"
          data-testid="visitor-all-private"
        >
          The owner keeps every section private — only the trip's name and dates are public here.
        </p>
      </template>

      <!-- ── Header (FR-TRIP-04/05) ───────────────────────────────────
           v2.13-2 (owner): a true 2-column grid — Trip information |
           status — so a long name truncates inside its own column and
           the Active/Archived badge can never wrap below the title
           (the old flex-wrap line let it drop when the name was long). -->
      <div v-if="!isViewer && trip" class="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
        <div class="min-w-0">
          <h1 class="truncate text-2xl font-bold tracking-tight">{{ trip.name }}</h1>
          <p class="text-muted-foreground mt-1 text-sm">
            {{ formatDateRange(trip.start_date, trip.end_date) }} ·
            {{ members.length }} {{ members.length === 1 ? 'member' : 'members' }} ·
            {{ trip.base_currency }}
          </p>
        </div>
        <Badge class="justify-self-end" :variant="isArchived ? 'outline' : 'default'">
          {{ isArchived ? 'Archived' : 'Active' }}
        </Badge>
      </div>

      <div v-if="isOwner && !isArchived && isMembersPage" class="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" @click="openEdit">Edit trip</Button>
        <Button size="sm" variant="outline" @click="archiveOpen = true">Archive</Button>
        <Button size="sm" variant="outline" class="text-destructive" @click="deleteOpen = true">
          Delete
        </Button>
      </div>

      <p v-if="isArchived" class="text-muted-foreground mb-4 rounded-xl border bg-muted/40 px-4 py-3 text-sm">
        This trip is archived and read-only. Location data was deleted when it was archived.
      </p>

      <!-- M5 FR-PWA-03: trip data loaded from the offline snapshot. -->
      <p
        v-if="tripStale"
        class="mb-4 rounded-xl border border-amber-300/80 bg-amber-50/85 px-4 py-3 text-sm text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-200"
        role="status"
        data-testid="stale-banner"
      >
        You're offline — showing this trip as you last viewed it (possibly outdated).
      </p>

      <!-- M4: live-location engine (channel + watcher) and the persistent
           sharing banner (FR-LOC-11) — client-only. v2-14-17: members only —
           a visitor/follower has no sharing consent UI (the wall's write
           side stays member-only). -->
      <LiveLocationStatus v-if="!isViewer" :trip-id="tripId" />

      <p v-if="actionError" class="text-destructive mb-4 text-sm" role="alert">{{ actionError }}</p>
      <p v-if="actionNotice" class="text-primary mb-4 text-sm" role="status">{{ actionNotice }}</p>

      <!-- ── Tab content ────────────────────────────────────────────── -->
      <NuxtPage />

      <!-- ── Bottom tab bar (UI-05, §10.2 mobile-first) ───────────────
           v2.13-2 (owner): no longer floating — the bar sticks to the
           bottom edge, edge-to-edge on phones and capped to the content
           column (max-w-3xl) on wider screens. Still the liquid-glass
           chrome (.ios-material): trip content scrolls beneath it and
           melts through the blur; the emerald tint marks the active tab
           (no underline — tint is the iOS signal); the glass and its
           padding extend under the home-indicator safe area.
           v2-14-17: visitors see only the owner-exposed sections (the
           tabs computed) — with everything OFF the bar hides itself;
           the owner's Members tab carries the followers pending badge
           (D-PT-03). -->
      <div v-if="tabs.length" class="fixed inset-x-0 bottom-0 z-40">
        <nav
          aria-label="Trip sections"
          class="ios-material mx-auto flex w-full max-w-3xl items-stretch justify-between rounded-t-[1.25rem] border-x border-t border-border/60 px-1.5 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))]"
        >
          <template v-for="tab in tabs" :key="tab.label">
            <NuxtLink
              v-if="!tab.disabled"
              :to="tab.to"
              class="flex flex-1 flex-col items-center gap-1 px-1 pt-2 pb-1.5 text-[11px] font-medium transition-colors duration-200"
              :class="
                isActive(tab.to)
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              "
              :aria-current="isActive(tab.to) ? 'page' : undefined"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                :stroke-width="isActive(tab.to) ? 2 : 1.75"
                class="size-6"
                aria-hidden="true"
              >
                <path
                  v-for="(d, i) in tab.icon"
                  :key="i"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  :d="d"
                />
              </svg>
              <span class="relative">
                {{ tab.label }}
                <!-- v2-14-17: the followers pending badge (D-PT-03). -->
                <span
                  v-if="tab.label === 'Members' && isOwner && pendingCount > 0"
                  class="absolute -top-2 -right-3 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground tabular-nums"
                  data-testid="followers-pending-badge"
                >
                  {{ pendingCount }}
                </span>
              </span>
            </NuxtLink>
            <span
              v-else
              class="text-muted-foreground/50 flex flex-1 cursor-not-allowed flex-col items-center gap-1 px-1 pt-2 pb-1.5 text-[11px] font-medium"
              :title="`${tab.label} arrives in Milestone ${tab.note}`"
              :aria-disabled="true"
            >
              <span>{{ tab.label }}</span>
              <span class="text-[10px]">{{ tab.note }}</span>
            </span>
          </template>
        </nav>
      </div>
    </template>

    <!-- ── Edit trip dialog (FR-TRIP-04) ──────────────────────────────
         v2-14-17: gains the publish panel (plan §1.1) — the Public trip
         switch, the settings (join mode, joiner rights, capacity, the
         four section toggles — all OFF by default) and the first-publish
         confirmation; an already-published trip edits its settings with
         Save and can unpublish right from the switch. -->
    <Dialog v-model:open="editOpen">
      <DialogContent class="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit trip</DialogTitle>
          <DialogDescription>Name and dates. Everyone sees the change.</DialogDescription>
        </DialogHeader>
        <form class="grid gap-4" @submit.prevent="saveEdit">
          <div class="grid gap-2">
            <Label for="edit-name">Trip name</Label>
            <Input id="edit-name" v-model="editName" maxlength="120" required />
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div class="grid gap-2">
              <Label for="edit-start">Start date</Label>
              <Input id="edit-start" v-model="editStart" type="date" required />
            </div>
            <div class="grid gap-2">
              <Label for="edit-end">End date</Label>
              <Input id="edit-end" v-model="editEnd" type="date" required />
            </div>
          </div>

          <!-- ── Publish panel (v2-14-17, plan §1.1) ───────────────── -->
          <div class="rounded-xl border border-border/60 p-4" data-testid="publish-panel">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-sm font-medium">Public trip</p>
                <p class="text-muted-foreground text-xs">
                  Listed on Explore — any signed-in pasyal user can follow or join it.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="trip?.is_public || publishArmed"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border/70 transition-colors"
                :class="(trip?.is_public || publishArmed) ? 'bg-primary' : 'bg-muted'"
                :data-state="trip?.is_public || publishArmed ? 'checked' : 'unchecked'"
                data-testid="publish-switch"
                @click="trip?.is_public ? unpublishTrip() : (publishArmed = !publishArmed)"
              >
                <span
                  class="block size-5 rounded-full bg-white shadow transition-transform"
                  :class="(trip?.is_public || publishArmed) ? 'translate-x-[1.375rem]' : 'translate-x-0.5'"
                />
              </button>
            </div>

            <p v-if="trip?.is_public" class="text-primary mt-3 text-xs" role="status">
              Published — visible on Explore. Followers keep their access if you switch it off.
            </p>

            <!-- The settings: visible while published, or while the
                 unpublished switch is armed (all toggles OFF by default —
                 the fail-safe privacy position, plan §1.1). -->
            <div v-if="trip?.is_public || publishArmed" class="mt-4 grid gap-3">
              <div class="grid gap-2">
                <Label for="pub-join-mode">Join mode</Label>
                <select
                  id="pub-join-mode"
                  v-model="pubJoinMode"
                  class="h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-[inset_0_1px_2px_rgb(3_18_12/0.05)] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  data-testid="publish-join-mode"
                >
                  <option value="open">Open join — instant follow</option>
                  <option value="approval">Requires approval</option>
                </select>
              </div>
              <div class="grid gap-2">
                <Label for="pub-joiner-role">Joiner rights</Label>
                <select
                  id="pub-joiner-role"
                  v-model="pubJoinerRole"
                  class="h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-[inset_0_1px_2px_rgb(3_18_12/0.05)] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  data-testid="publish-joiner-role"
                >
                  <option value="follower">Follower — view only</option>
                  <option value="editor">Full edit — a real member</option>
                </select>
              </div>
              <div class="grid gap-2">
                <Label for="pub-capacity">Capacity (blank = unlimited)</Label>
                <Input
                  id="pub-capacity"
                  v-model="pubCapacity"
                  inputmode="numeric"
                  placeholder="e.g. 50"
                  data-testid="publish-capacity"
                />
              </div>

              <fieldset class="grid gap-2">
                <legend class="text-sm font-medium">Visible sections</legend>
                <p class="text-muted-foreground text-xs">
                  Everything starts private. Expenses show members' names even with Members off.
                </p>
                <label class="flex items-center gap-2 text-sm">
                  <input id="pub-show-itinerary" v-model="pubShowItinerary" type="checkbox" class="size-4" />
                  Itinerary
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <input id="pub-show-members" v-model="pubShowMembers" type="checkbox" class="size-4" />
                  Members
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <input id="pub-show-expenses" v-model="pubShowExpenses" type="checkbox" class="size-4" />
                  Expenses &amp; Balances
                </label>
                <label class="flex items-center gap-2 text-sm">
                  <input id="pub-show-location" v-model="pubShowLocation" type="checkbox" class="size-4" />
                  Live location
                </label>
              </fieldset>

              <Button
                v-if="publishArmed && !trip?.is_public"
                type="button"
                size="sm"
                :disabled="publishing"
                data-testid="publish-open-confirm"
                @click="publishOpen = true"
              >
                Review &amp; publish trip
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" @click="editOpen = false">Cancel</Button>
            <Button type="submit" :disabled="savingEdit">
              {{ savingEdit ? 'Saving…' : 'Save changes' }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <!-- ── v2-14-17: publish confirmation (plan §1.1) ──────────────── -->
    <Dialog v-model:open="publishOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publish this trip?</DialogTitle>
          <DialogDescription>
            The trip's name and dates, and every section you leave ON, become visible to all
            signed-in pasyal users.{{ pubShowExpenses ? " Expenses show members' names even with Members off." : '' }}
            Settings can change anytime — people already following keep their access when you
            switch the trip back to private.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="publishOpen = false">Not yet</Button>
          <Button :disabled="publishing" data-testid="publish-confirm" @click="publishTrip">
            {{ publishing ? 'Publishing…' : 'Publish trip' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Archive confirmation (FR-TRIP-05) ────────────────────────── -->
    <Dialog v-model:open="archiveOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive this trip?</DialogTitle>
          <DialogDescription>
            The trip becomes read-only for everyone: no new expenses, members or itinerary
            changes. Persisted location data is deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="archiveOpen = false">Cancel</Button>
          <Button :disabled="archiving" @click="archiveTrip">
            {{ archiving ? 'Archiving…' : 'Archive trip' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Delete confirmation (FR-TRIP-06) ─────────────────────────── -->
    <Dialog v-model:open="deleteOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this trip?</DialogTitle>
          <DialogDescription>
            This permanently deletes the trip with all expenses, splits, settlements, itinerary
            and history. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="deleteOpen = false">Cancel</Button>
          <Button variant="destructive" :disabled="deleting" @click="deleteTrip">
            {{ deleting ? 'Deleting…' : 'Delete permanently' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
