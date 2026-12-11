<script setup lang="ts">
/**
 * Members tab (UI-14) — the M1 trip overview content, now a tab of the
 * trip home (UI-05). Invite link (FR-MEM-01/02), guest add (FR-MEM-03),
 * owner removal and member leave with balance confirmations
 * (FR-MEM-05/06), roles and sharing status (FR-MEM-09).
 *
 * v2-14-10 (owner pass): a Notes card — shared trip notes with full
 * CRUD and an "Important" pin list. Every member writes (RLS §9.3,
 * the v2-14-10 migration); edits stream in over Realtime; archived
 * trips keep the card read-only (BR-03).
 *
 * v2-14-12 (owner pass): the Notes card's reference-design restyle —
 * a compose card (textarea over its own action row: "Pin as important"
 * pill, Ctrl + Enter hint, Add note — the shortcut actually works),
 * Important / Other-notes section headers with count badges, and every
 * note rendered as its own card (the member/TripNoteRow restyle).
 *
 * v2-14-14 (owner pass, phone screen): the compose card's "Ctrl +
 * Enter" hint hides below sm — a phone has no keyboard, so the hint
 * was noise there (it stays for sm+ where the shortcut makes sense).
 */
import { buildInviteUrl, initialOf, roleLabel } from '~/lib/trips'
import { MAX_NOTE_BODY_LENGTH, importantNotes, orderNotes } from '~/lib/notes'


definePageMeta({ middleware: 'auth' })

const route = useRoute()
const supabase = useSupabase()
const user = useSupabaseUser()
const tripId = route.params.id as string

const { trip, members, load, isOwner, isArchived, myMembership, memberDirectory, isViewer } = useTripData(tripId)

// ── v2-14-17: the followers queue (owner) + the invite code RPC ──
const {
  pending: pendingFollowers,
  joined: joinedFollowers,
  load: loadFollowers,
  approve: approveFollower,
  decline: declineFollower,
  remove: removeFollower,
  promote: promoteFollower,
  demote: demoteMemberRow,
} = useFollowers(tripId)

useSeoMeta({ title: 'Members' })

const actionError = ref('')
const actionNotice = ref('')

// ── Invite link (FR-MEM-01/02) ────────────────────────────────────────
// v2-14-17 §3.1: the invite_code column is owner-only now — the link is
// fetched through the get_trip_invite_code RPC, and the card itself is
// the owner's private channel (members lose it; the code can no longer
// be lifted by a follower to self-upgrade).
const copied = ref(false)
const regenOpen = ref(false)
const regenerating = ref(false)
const inviteCode = ref('')

// ── Guest add (FR-MEM-03) ─────────────────────────────────────────────
const guestName = ref('')
const addingGuest = ref(false)

// ── Remove member / leave with balance confirmation (FR-MEM-05/06) ────
type MemberRow = (typeof members.value)[number]
const removeTarget = ref<MemberRow | null>(null)
const removeForceTarget = ref<MemberRow | null>(null)
const removing = ref(false)
const leaveForceOpen = ref(false)
const leaving = ref(false)

const inviteUrl = computed(() =>
  inviteCode.value ? buildInviteUrl(inviteCode.value, window.location.origin) : '',
)

async function loadInviteCode() {
  if (!isOwner.value) return
  const { data, error } = await supabase.rpc('get_trip_invite_code', { p_trip_id: tripId })
  if (error || !data) {
    inviteCode.value = ''
    return
  }
  inviteCode.value = data
}

onMounted(() => {
  if (!trip.value && !isViewer.value) load()
  if (isOwner.value && trip.value) {
    loadInviteCode()
    loadFollowers()
  }
  if (notesLoading.value) loadNotes()
})

// Member and note changes stream in through the wrapper's subscription;
// refresh locally too so direct navigation stays live (trip_notes joins the
// supabase_realtime publication in the v2-14-10 migration).
useRealtimeTables(
  [
    { table: 'trip_members', filter: `trip_id=eq.${tripId}` },
    { table: 'trip_notes', filter: `trip_id=eq.${tripId}` },
    { table: 'trip_followers', filter: `trip_id=eq.${tripId}` },
  ],
  () => {
    load()
    loadNotes()
    if (isOwner.value) loadFollowers()
  },
)

// ── Invite link (FR-MEM-01, EI-08 pattern: feature-detect clipboard) ──
async function copyInviteLink() {
  try {
    await navigator.clipboard.writeText(inviteUrl.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    actionNotice.value = 'Copy the link from the field below.'
  }
}

// ── Owner: regenerate invite code (FR-MEM-02) ─────────────────────────
async function regenerateInvite() {
  regenerating.value = true
  const { data: newCode, error } = await supabase.rpc('regenerate_invite_code', {
    p_trip_id: tripId,
  })
  regenerating.value = false
  regenOpen.value = false
  if (error) {
    actionError.value = error.message
    return
  }
  inviteCode.value = newCode ?? ''
  actionNotice.value = 'New invite link created. The old one no longer works.'
  copied.value = false
  await load()
}

// ── Owner: add guest by name (FR-MEM-03) ──────────────────────────────
async function addGuest() {
  const name = guestName.value.trim()
  if (!name) {
    actionError.value = 'Please enter a name for the guest.'
    return
  }
  if (name.length > 120) {
    actionError.value = 'Names are limited to 120 characters.'
    return
  }

  addingGuest.value = true
  const { error } = await supabase
    .from('trip_members')
    .insert({ trip_id: tripId, display_name: name, role: 'guest' })
  addingGuest.value = false

  if (error) {
    // The 20-member cap trigger message surfaces here (FR-MEM-08).
    actionError.value = error.message
    return
  }
  actionError.value = ''
  guestName.value = ''
  await load()
}

// ── Owner: remove member (FR-MEM-05, BR-06) ───────────────────────────
async function removeMember(member: MemberRow, force: boolean) {
  removing.value = true
  const { error } = await supabase.rpc('remove_trip_member', {
    p_member_id: member.id,
    p_force: force,
  })
  removing.value = false
  removeTarget.value = null
  removeForceTarget.value = null

  if (error) {
    if (!force && error.message.includes('non-zero balance')) {
      removeForceTarget.value = member
      return
    }
    actionError.value = error.message
    return
  }
  actionError.value = ''
  await load()
}

// ── Member: leave (FR-MEM-06) ─────────────────────────────────────────
async function leave(force: boolean) {
  leaving.value = true
  const { error } = await supabase.rpc('leave_trip', { p_trip_id: tripId, p_force: force })
  leaving.value = false
  leaveForceOpen.value = false

  if (error) {
    if (!force && error.message.includes('non-zero balance')) {
      leaveForceOpen.value = true
      return
    }
    actionError.value = error.message
    return
  }
  await navigateTo('/trips', { replace: true })
}

// ── v2-14-17: followers queue actions (errors surface as toasts) ──────
const followerActionError = ref('')

async function runFollowerAction(
  fn: (id: string) => Promise<string | null>,
  id: string,
): Promise<void> {
  const error = await fn(id)
  followerActionError.value = error ?? ''
  await load()
}

// ── Notes (v2-14-10) ──────────────────────────────────────────────────
const {
  notes,
  notesLoading,
  notesError,
  notesStale,
  load: loadNotes,
  addNote,
  updateNote,
  deleteNote,
} = useTripNotes(tripId)

// Create form
const newNoteBody = ref('')
const newNoteImportant = ref(false)
const addingNote = ref(false)
const noteError = ref('')

// Inline edit of one note at a time
const editingNoteId = ref<string | null>(null)
const editNoteBody = ref('')
const savingNoteEdit = ref(false)

// Delete confirmation
type NoteRow = (typeof notes.value)[number]
const deleteNoteTarget = ref<NoteRow | null>(null)
const deletingNote = ref(false)

/** The card order: pinned "Important" first, then the rest (§lib/notes). */
const orderedNotes = computed(() => orderNotes(notes.value))
const pinnedNotes = computed(() => importantNotes(notes.value))
const regularNotes = computed(() => orderedNotes.value.filter((n) => !n.important))

async function submitNewNote() {
  noteError.value = ''
  addingNote.value = true
  const error = await addNote({ body: newNoteBody.value, important: newNoteImportant.value })
  addingNote.value = false
  if (error) {
    noteError.value = error
    return
  }
  newNoteBody.value = ''
  newNoteImportant.value = false
}

function startNoteEdit(note: NoteRow) {
  editingNoteId.value = note.id
  editNoteBody.value = note.body
  noteError.value = ''
}

function cancelNoteEdit() {
  editingNoteId.value = null
  editNoteBody.value = ''
}

async function saveNoteEdit(note: NoteRow) {
  savingNoteEdit.value = true
  const error = await updateNote(note.id, { body: editNoteBody.value })
  savingNoteEdit.value = false
  if (error) {
    noteError.value = error
    return
  }
  editingNoteId.value = null
  editNoteBody.value = ''
}

async function toggleNoteImportant(note: NoteRow) {
  const error = await updateNote(note.id, { important: !note.important })
  if (error) noteError.value = error
}

async function confirmDeleteNote() {
  if (!deleteNoteTarget.value) return
  deletingNote.value = true
  const error = await deleteNote(deleteNoteTarget.value.id)
  deletingNote.value = false
  deleteNoteTarget.value = null
  if (error) noteError.value = error
}
</script>

<template>
  <div class="grid grid-cols-1 gap-6">
    <!-- v2-14-10: every single-column grid on this page declares grid-cols-1
         (minmax(0,1fr)) — the v2-14-9 grid-blowout lesson — so the new Notes
         card's long unbreakable bodies (URLs) wrap instead of pushing the
         page sideways. -->
    <p v-if="actionError" class="text-destructive text-sm" role="alert">{{ actionError }}</p>
    <p v-if="actionNotice" class="text-primary text-sm" role="status">{{ actionNotice }}</p>

    <!-- ── Invite link (FR-MEM-01/02) ────────────────────────────────────
         v2-14-17: the owner's private channel — the invite code is
         RPC-only for the owner (§3.1) and members no longer see it (the
         wall's side effect, D-PT-04). -->
    <Card v-if="isOwner && !isArchived" data-tour="invite-card">
      <CardHeader>
        <CardTitle class="text-base">Invite link</CardTitle>
        <CardDescription>
          Anyone who opens this link and signs in can join the trip (up to 20 members).
        </CardDescription>
      </CardHeader>
      <CardContent class="grid grid-cols-1 gap-3">
        <div v-if="inviteUrl" class="flex gap-2">
          <Input :model-value="inviteUrl" readonly aria-label="Invite link" class="font-mono text-xs" />
          <Button variant="outline" class="shrink-0" @click="copyInviteLink">
            {{ copied ? 'Copied!' : 'Copy' }}
          </Button>
        </div>
        <div v-else class="text-muted-foreground flex h-9 items-center text-sm">
          Loading the invite link…
        </div>
        <Button
          v-if="isOwner"
          variant="ghost"
          size="sm"
          class="justify-start px-0 text-left text-muted-foreground whitespace-normal"
          @click="regenOpen = true"
        >
          Regenerate link (invalidates the current one)
        </Button>
      </CardContent>
    </Card>

    <!-- ── Members (UI-14, FR-MEM-09) ────────────────────────────────────
         v2-14-17: a viewer (visitor/follower) gets the curated read-only
         directory (D-PT-10) instead — the owner's Members toggle gates the
         real list; writes never appear. -->
    <Card>
      <CardHeader>
        <CardTitle class="text-base">Members</CardTitle>
        <CardDescription>
          <template v-if="isViewer">People on this trip (view only).</template>
          <template v-else>
            Roles and location sharing status. Guests join expenses but never share location.
          </template>
        </CardDescription>
      </CardHeader>

      <CardContent class="grid grid-cols-1 gap-3">
        <!-- Viewer: the curated directory, read-only. -->
        <ul v-if="isViewer" class="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/45">
          <li
            v-for="person in memberDirectory"
            :key="person.id"
            class="flex items-center gap-3 px-4 py-3.5"
          >
            <span
              class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
              aria-hidden="true"
            >
              {{ initialOf(person.display_name) }}
            </span>
            <p class="truncate text-sm font-medium">{{ person.display_name }}</p>
          </li>
          <li v-if="memberDirectory.length === 0" class="text-muted-foreground px-4 py-3.5 text-sm">
            The owner keeps the member list private.
          </li>
        </ul>

        <template v-else>
        <!-- Owner: add guest (FR-MEM-03) -->
        <form v-if="isOwner && !isArchived" class="flex gap-2" @submit.prevent="addGuest">
          <Input
            v-model="guestName"
            placeholder="Add a guest by name (no account needed)"
            aria-label="Guest name"
            maxlength="120"
          />
          <Button type="submit" variant="outline" class="shrink-0" :disabled="addingGuest">
            {{ addingGuest ? 'Adding…' : 'Add guest' }}
          </Button>
        </form>

        <!-- iOS pass (2026-11-12): inset grouped list on the card. -->
        <ul class="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/45">
          <li
            v-for="member in members"
            :key="member.id"
            class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                aria-hidden="true"
              >
                {{ initialOf(member.display_name) }}
              </span>
              <div class="min-w-0">
                <p class="truncate text-sm font-medium">
                  {{ member.display_name }}
                  <span v-if="member.user_id === user?.id" class="text-muted-foreground font-normal">(you)</span>
                </p>
                <p class="text-muted-foreground text-xs">
                  {{
                    member.role === 'guest'
                      ? 'No location (guest)'
                      : member.sharing_enabled
                        ? 'Sharing location'
                        : 'Sharing off'
                  }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <Badge :variant="member.role === 'owner' ? 'default' : member.role === 'guest' ? 'outline' : 'secondary'">
                {{ roleLabel(member.role) }}
              </Badge>
              <!-- v2-14-17: editor-joiners carry the via-Explore badge
                   (demotable; invited members are not). -->
              <Badge v-if="member.via_public" variant="outline" class="text-muted-foreground">
                via Explore
              </Badge>
              <!-- v2-14-17: editor-joiners (via_public) demote back to
                   follower; invited members never demote (plan §1.4). -->
              <Button
                v-if="isOwner && member.via_public && !isArchived"
                size="sm"
                variant="ghost"
                class="text-muted-foreground"
                :data-testid="`demote-${member.id}`"
                @click="runFollowerAction(demoteMemberRow, member.id)"
              >
                Demote
              </Button>
              <Button
                v-if="isOwner && member.role !== 'owner' && !isArchived"
                size="sm"
                variant="ghost"
                class="text-muted-foreground"
                @click="removeTarget = member"
              >
                Remove
              </Button>
            </div>
          </li>
        </ul>

        <!-- Member: leave (FR-MEM-06) -->
        <div v-if="myMembership && myMembership.role !== 'owner' && !isArchived">
          <Button size="sm" variant="outline" :disabled="leaving" @click="leave(false)">
            {{ leaving ? 'Leaving…' : 'Leave trip' }}
          </Button>
        </div>
        </template>
      </CardContent>
    </Card>

    <!-- ── v2-14-17: Followers (owner, plan §1.4) ───────────────────────
         The approval queue + the joined-follower list, live via the
         trip_followers realtime publication (D-PT-03). Queue rows carry
         Approve/Decline; joined rows carry Remove/Promote (editor-mode
         trips promote to a real member; via_public members demote back
         from the member list's ellipses below). -->
    <Card v-if="isOwner && !isArchived" data-testid="followers-card">
      <CardHeader>
        <CardTitle class="text-base">Followers</CardTitle>
        <CardDescription>
          People who found the trip on Explore
          <template v-if="trip?.public_join_mode === 'approval'">and asked to join</template>.
        </CardDescription>
      </CardHeader>
      <CardContent class="grid grid-cols-1 gap-3">
        <p v-if="followerActionError" class="text-destructive text-sm" role="alert">
          {{ followerActionError }}
        </p>

        <!-- The pending queue (approval mode). -->
        <div v-if="pendingFollowers.length" data-testid="followers-pending">
          <p class="mb-2 flex items-center gap-1.5 text-xs font-medium">
            Requests
            <span
              class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground tabular-nums"
            >
              {{ pendingFollowers.length }}
            </span>
          </p>
          <ul class="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/45">
            <li
              v-for="follower in pendingFollowers"
              :key="follower.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
            >
              <div class="flex min-w-0 items-center gap-3">
                <span
                  class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                  aria-hidden="true"
                >
                  {{ initialOf(follower.display_name) }}
                </span>
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ follower.display_name }}</p>
                  <p class="text-muted-foreground text-xs">Asked to join</p>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <Button
                  size="sm"
                  :data-testid="`approve-${follower.id}`"
                  @click="runFollowerAction(approveFollower, follower.id)"
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  @click="runFollowerAction(declineFollower, follower.id)"
                >
                  Decline
                </Button>
              </div>
            </li>
          </ul>
        </div>

        <!-- The joined followers. -->
        <div v-if="joinedFollowers.length" data-testid="followers-joined">
          <p class="mb-2 flex items-center gap-1.5 text-xs font-medium">
            Following
            <span
              class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground tabular-nums"
            >
              {{ joinedFollowers.length }}
            </span>
          </p>
          <ul class="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/45">
            <li
              v-for="follower in joinedFollowers"
              :key="follower.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
            >
              <div class="flex min-w-0 items-center gap-3">
                <span
                  class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                  aria-hidden="true"
                >
                  {{ initialOf(follower.display_name) }}
                </span>
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium">{{ follower.display_name }}</p>
                  <p class="text-muted-foreground text-xs">View-only follower</p>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  @click="runFollowerAction(promoteFollower, follower.id)"
                >
                  Promote to member
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  class="text-muted-foreground"
                  @click="runFollowerAction(removeFollower, follower.id)"
                >
                  Remove
                </Button>
              </div>
            </li>
          </ul>
        </div>

        <p
          v-if="pendingFollowers.length === 0 && joinedFollowers.length === 0"
          class="text-muted-foreground py-4 text-center text-sm"
        >
          No followers yet — publish the trip on Explore to be found.
        </p>
      </CardContent>
    </Card>

    <!-- ── Notes (v2-14-10 → v2-14-12 restyle) ──────────────────── -->
    <Card v-if="!isViewer" data-testid="notes-card">
      <CardHeader>
        <CardTitle class="text-base">Notes</CardTitle>
        <CardDescription>
          Shared with your trip group. Star a note to pin it to the top.
        </CardDescription>
      </CardHeader>
      <CardContent class="grid grid-cols-1 gap-3">
        <!-- Offline snapshot marker (FR-PWA-03: cached data is marked) -->
        <p
          v-if="notesStale && !notesError"
          class="rounded-xl border border-amber-300/80 bg-amber-50/85 px-4 py-3 text-sm text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-200"
          role="status"
          data-testid="notes-stale-banner"
        >
          You're offline — showing the notes you last viewed. They may be outdated.
        </p>

        <p v-if="noteError" class="text-destructive text-sm" role="alert">{{ noteError }}</p>

        <!-- Compose (v2-14-12): one field-well card — the textarea over
             its own action row, the owner's reference design ("Pin as
             important" pill, Ctrl + Enter hint, Add note). Hidden on
             archived trips (BR-03). v2-14-14: the shortcut hint is
             sm+ only — a phone has no keyboard to hint at. -->
        <form v-if="!isArchived" class="grid grid-cols-1 gap-2" @submit.prevent="submitNewNote">
          <div
            class="rounded-lg border border-input bg-card/55 shadow-[inset_0_1px_2px_rgb(3_18_12/0.05)] transition-[color,box-shadow,border-color] outline-none focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
          >
            <textarea
              v-model="newNoteBody"
              :maxlength="MAX_NOTE_BODY_LENGTH"
              aria-label="New note"
              placeholder="e.g. Airbnb lockbox is 4825, bring powerbank & raincoat..."
              class="min-h-[72px] w-full resize-none bg-transparent px-3.5 pt-3 pb-2.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
              @keydown.ctrl.enter.prevent="submitNewNote"
              @keydown.meta.enter.prevent="submitNewNote"
            />
            <div
              class="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-2.5 py-2"
            >
              <label
                class="relative flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
                :class="
                  newNoteImportant
                    ? 'border-amber-400/60 bg-amber-50/85 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-border/70 text-muted-foreground'
                "
              >
                <!-- The checkbox itself is a transparent full-pill overlay:
                     the whole pill toggles, keyboard focus rides the input,
                     and the pill lights up via has-[:focus-visible]. -->
                <input
                  v-model="newNoteImportant"
                  type="checkbox"
                  class="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <svg
                  viewBox="0 0 24 24"
                  :fill="newNoteImportant ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  class="size-3.5"
                  :class="newNoteImportant ? 'text-amber-500' : ''"
                >
                  <path
                    d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
                  />
                </svg>
                Pin as important
              </label>
              <div class="flex items-center gap-2.5">
                <!-- v2-14-14: hidden below sm — phones have no keyboard;
                     the shortcut itself still works wherever one does. -->
                <span class="hidden text-[10px] font-medium text-muted-foreground/80 sm:inline">
                  Ctrl + Enter
                </span>
                <Button type="submit" size="sm" :disabled="addingNote">
                  {{ addingNote ? 'Adding…' : 'Add note' }}
                </Button>
              </div>
            </div>
          </div>
        </form>

        <div v-if="notesLoading" class="text-muted-foreground py-6 text-center text-sm">
          Loading notes…
        </div>
        <p v-else-if="notesError" class="text-destructive text-sm" role="alert">
          {{ notesError }}
        </p>
        <p v-else-if="isArchived" class="text-muted-foreground text-xs">
          The trip is archived — notes stay readable but can no longer change.
        </p>

        <!-- Important: the pinned notes, always first (v2-14-12 header:
             amber star + count badge, the reference design). -->
        <div v-if="pinnedNotes.length" class="grid grid-cols-1 gap-2" data-testid="important-notes-list">
          <p class="flex items-center gap-1.5 text-xs font-medium">
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              class="text-amber-500 size-3.5"
            >
              <path
                d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              />
            </svg>
            Important
            <span
              class="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground tabular-nums"
            >
              {{ pinnedNotes.length }}
            </span>
          </p>
          <ul class="grid grid-cols-1 gap-2">
            <li v-for="note in pinnedNotes" :key="note.id">
              <TripNoteRow
                v-model:edit-body="editNoteBody"
                :note="note"
                :archived="isArchived"
                :editing="editingNoteId === note.id"
                :saving="savingNoteEdit"
                :mine="note.created_by === user?.id"
                @start-edit="startNoteEdit(note)"
                @cancel-edit="cancelNoteEdit"
                @save-edit="saveNoteEdit(note)"
                @toggle-important="toggleNoteImportant(note)"
                @request-delete="deleteNoteTarget = note"
              />
            </li>
          </ul>
        </div>

        <!-- The rest, in the order they were written (count badge on the
             header too, per the reference). -->
        <div v-if="regularNotes.length" class="grid grid-cols-1 gap-2" data-testid="other-notes-list">
          <p class="flex items-center gap-1.5 text-xs font-medium">
            Other notes
            <span
              class="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground tabular-nums"
            >
              {{ regularNotes.length }}
            </span>
          </p>
          <ul class="grid grid-cols-1 gap-2">
            <li v-for="note in regularNotes" :key="note.id">
              <TripNoteRow
                v-model:edit-body="editNoteBody"
                :note="note"
                :archived="isArchived"
                :editing="editingNoteId === note.id"
                :saving="savingNoteEdit"
                :mine="note.created_by === user?.id"
                @start-edit="startNoteEdit(note)"
                @cancel-edit="cancelNoteEdit"
                @save-edit="saveNoteEdit(note)"
                @toggle-important="toggleNoteImportant(note)"
                @request-delete="deleteNoteTarget = note"
              />
            </li>
          </ul>
        </div>

        <p
          v-if="!notesLoading && !notesError && notes.length === 0"
          class="text-muted-foreground py-6 text-center text-sm"
        >
          No notes yet — write the first one above.
        </p>
      </CardContent>
    </Card>

    <!-- ── Regenerate invite confirmation (FR-MEM-02) ────────────────── -->
    <Dialog v-model:open="regenOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Regenerate the invite link?</DialogTitle>
          <DialogDescription>
            The current link stops working immediately. Share the new link with anyone you still
            want on the trip.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="regenOpen = false">Cancel</Button>
          <Button :disabled="regenerating" @click="regenerateInvite">
            {{ regenerating ? 'Regenerating…' : 'Regenerate link' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Remove member confirmation (FR-MEM-05) ───────────────────── -->
    <Dialog :open="removeTarget !== null" @update:open="(v) => !v && (removeTarget = null)">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove {{ removeTarget?.display_name }}?</DialogTitle>
          <DialogDescription>
            They lose access to the trip. If they are part of recorded expenses, their name stays
            so the group's history and balances stay correct.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="removeTarget = null">Cancel</Button>
          <Button :disabled="removing" @click="removeTarget && removeMember(removeTarget, false)">
            {{ removing ? 'Removing…' : 'Remove member' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Remove member WITH balance warning (FR-MEM-05, BR-06) ────── -->
    <Dialog
      :open="removeForceTarget !== null"
      @update:open="(v) => !v && (removeForceTarget = null)"
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Unresolved balance</DialogTitle>
          <DialogDescription>
            {{ removeForceTarget?.display_name }} still has a non-zero balance in this trip.
            Removing them anyway keeps every recorded expense and settlement, so the numbers stay
            correct — but settling up with them will be up to the group.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="removeForceTarget = null">Keep them on the trip</Button>
          <Button
            variant="destructive"
            :disabled="removing"
            @click="removeForceTarget && removeMember(removeForceTarget, true)"
          >
            {{ removing ? 'Removing…' : 'Remove anyway' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Leave with balance warning (FR-MEM-06) ───────────────────── -->
    <Dialog v-model:open="leaveForceOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You still have a balance here</DialogTitle>
          <DialogDescription>
            Your recorded expenses and settlements stay with the trip so group balances remain
            correct. Leave anyway?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="leaveForceOpen = false">Stay on the trip</Button>
          <Button variant="destructive" :disabled="leaving" @click="leave(true)">
            {{ leaving ? 'Leaving…' : 'Leave anyway' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Delete note confirmation (v2-14-10) ──────────────────────── -->
    <Dialog
      :open="deleteNoteTarget !== null"
      @update:open="(v) => !v && (deleteNoteTarget = null)"
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this note?</DialogTitle>
          <DialogDescription>
            It disappears for every member of the trip. There is no undo.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="deleteNoteTarget = null">Keep the note</Button>
          <Button
            variant="destructive"
            :disabled="deletingNote"
            @click="confirmDeleteNote"
          >
            {{ deletingNote ? 'Deleting…' : 'Delete note' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
