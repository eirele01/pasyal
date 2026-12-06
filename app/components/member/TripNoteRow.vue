<script setup lang="ts">
/**
 * One note card of the Members tab's Notes card
 * (v2-14-10 → v2-14-12 → v2-14-14, the owner's usage passes).
 *
 * v2-14-14 (phone screen, the owner's six asks): the footer is ONE
 * line — avatar · name · time (truncating with an ellipsis when the
 * row runs out of room) with Copy kept inline and Edit/Delete folded
 * behind an ellipses popover below sm (the sm+ layout keeps the plain
 * text buttons); the avatar speaks the app's ONE accent — the emerald
 * primary tint for a known author, quiet muted gray for a departed one
 * — instead of the per-author palette; and the author is the note's
 * creator now that created_by is stamped on insert (v2-14-14
 * migration + client), so only legacy rows and deleted accounts read
 * "Former member".
 *
 * v2-14-12 (kept): every note is its own card — important ones
 * amber-tinted — with the pin star top-right and the amber divider
 * carried by the reference design; Read mode keeps pre-wrap +
 * break-words (a note is free text); edit mode still swaps the body
 * for the shared editor (one note at a time, driven by the parent).
 * Archived trips hide the mutating actions (BR-03) — Copy stays: it
 * changes nothing on the trip.
 */
import { MAX_NOTE_BODY_LENGTH, formatNoteWhen, initialsOf } from '~/lib/notes'
import type { NoteWithAuthor } from '~/types/database.types'

const props = defineProps<{
  note: NoteWithAuthor
  archived: boolean
  editing: boolean
  saving: boolean
  /** The signed-in member wrote this note — the footer reads "You". */
  mine: boolean
}>()

const editBody = defineModel<string | number>('editBody', { required: true })

const emit = defineEmits<{
  startEdit: []
  cancelEdit: []
  saveEdit: []
  toggleImportant: []
  requestDelete: []
}>()

/** The footer's author line — a departed author keeps a readable label. */
const authorName = computed(() => props.note.created_by_name ?? 'Former member')
const avatarInitials = computed(() => initialsOf(authorName.value))
/**
 * v2-14-14: the avatar accent IS the app's accent — the emerald
 * primary tint (bg-primary/15 over the card, text-primary initials,
 * both schemes through the token) for a known author, and the muted
 * chip for a departed/unknown one. One brand color on every card.
 */
const avatarClass = computed(() =>
  props.note.created_by_name
    ? 'bg-primary/15 text-primary'
    : 'bg-muted text-muted-foreground',
)

// ── Copy (v2-14-12): the footer's read-only action ────────────────────
const copied = ref(false)

async function copyBody() {
  try {
    await navigator.clipboard.writeText(props.note.body)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // Clipboard blocked (permission or old browser): the note text
    // stays selectable for a manual copy — nothing to report.
  }
}

// ── The ellipses popover (v2-14-14, below sm): Edit/Delete ride a
//    small anchored menu instead of the footer row's text buttons.
//    The full-screen transparent backdrop catches outside clicks; Esc
//    closes through the wrapper's keydown handler; picking an item
//    closes the menu and hands the action to the parent as before. ──
const menuOpen = ref(false)

function toggleMenu() {
  menuOpen.value = !menuOpen.value
}

function menuEdit() {
  menuOpen.value = false
  emit('startEdit')
}

function menuDelete() {
  menuOpen.value = false
  emit('requestDelete')
}
</script>

<template>
  <!-- Edit mode: the card body becomes the editor (grid-cols-1 per the
       v2-14-9 grid-blowout lesson, so a long unbreakable body can wrap). -->
  <form v-if="editing" class="grid grid-cols-1 gap-2.5" @submit.prevent="$emit('saveEdit')">
    <Textarea
      v-model="editBody"
      :maxlength="MAX_NOTE_BODY_LENGTH"
      aria-label="Edit note"
    />
    <div class="flex justify-end gap-2">
      <Button type="button" variant="ghost" size="sm" @click="$emit('cancelEdit')">Cancel</Button>
      <Button type="submit" size="sm" :disabled="saving">
        {{ saving ? 'Saving…' : 'Save note' }}
      </Button>
    </div>
  </form>

  <!-- Read mode: one card, amber-tinted when pinned (the reference
       design's Important card). -->
  <article
    v-else
    class="rounded-xl border"
    :class="
      note.important
        ? 'border-amber-400/50 bg-amber-50/85 dark:border-amber-500/30 dark:bg-amber-950/40'
        : 'border-border/60 bg-card/45'
    "
  >
    <div class="flex items-start gap-1.5 px-3.5 pt-3">
      <p class="text-sm whitespace-pre-line break-words min-w-0 flex-1">{{ note.body }}</p>

      <!-- The pin star: filled amber when important, quiet outline when
           not (aria-pressed carried since v2-14-10). -->
      <Button
        v-if="!archived"
        size="sm"
        variant="ghost"
        class="px-1.5"
        :aria-pressed="note.important"
        :aria-label="note.important ? 'Remove from Important' : 'Mark as important'"
        :title="note.important ? 'Remove from Important' : 'Mark as important'"
        @click="$emit('toggleImportant')"
      >
        <svg
          viewBox="0 0 24 24"
          :fill="note.important ? 'currentColor' : 'none'"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          class="size-4"
          :class="note.important ? 'text-amber-500' : 'text-muted-foreground'"
        >
          <path
            d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
          />
        </svg>
      </Button>
    </div>

    <!-- Footer (v2-14-14): ONE line — avatar · name · time truncating
         on the left, Copy kept inline and Edit/Delete behind the
         ellipses popover below sm (the sm+ layout keeps the text
         buttons). Hairline tinted on important cards, the reference's
         amber divider. -->
    <footer
      class="mt-2.5 flex items-center justify-between gap-x-2 border-t px-3.5 pt-2 pb-2.5"
      :class="note.important ? 'border-amber-400/40 dark:border-amber-500/25' : 'border-border/60'"
    >
      <p class="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted-foreground">
        <span
          class="flex size-5 shrink-0 items-center justify-center rounded-md text-[9px] font-bold uppercase select-none"
          :class="avatarClass"
          aria-hidden="true"
        >
          {{ avatarInitials }}
        </span>
        <span class="truncate">
          <span class="font-medium text-foreground/80">{{ mine ? 'You' : authorName }}</span>
          <span aria-hidden="true"> · </span>
          <time :datetime="note.created_at">{{ formatNoteWhen(note.created_at) }}</time>
          <template v-if="note.updated_at !== note.created_at">
            <span aria-hidden="true"> · </span>edited
          </template>
        </span>
      </p>

      <div
        class="relative flex shrink-0 items-center gap-0.5"
        @keydown.escape="menuOpen = false"
      >
        <Button
          size="sm"
          variant="ghost"
          class="h-7 gap-1 px-2 text-[11px] text-muted-foreground"
          :aria-label="copied ? 'Copied' : 'Copy the note text'"
          :title="copied ? 'Copied' : 'Copy the note text'"
          aria-live="polite"
          @click="copyBody"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            class="size-3"
          >
            <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
            <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
          </svg>
          {{ copied ? 'Copied!' : 'Copy' }}
        </Button>

        <!-- Phone layout: the ellipses trigger (Edit/Delete live in its
             popover). Hidden at sm+ where the text buttons take over.
             A plain button — no size-variant padding to fight, and the
             same pill/focus language as the row's other controls. -->
        <button
          v-if="!archived"
          type="button"
          class="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none select-none active:scale-[0.97] hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:hover:bg-accent/50 sm:hidden"
          :aria-expanded="menuOpen"
          aria-haspopup="menu"
          aria-label="Note actions"
          title="Note actions"
          @click="toggleMenu"
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            class="size-4"
          >
            <circle cx="12" cy="12" r="1" />
            <circle cx="19" cy="12" r="1" />
            <circle cx="5" cy="12" r="1" />
          </svg>
        </button>

        <!-- sm+ layout: the plain text actions (unchanged since
             v2-14-12; hidden on the phone). -->
        <Button
          v-if="!archived"
          size="sm"
          variant="ghost"
          class="hidden h-7 px-2 text-[11px] text-muted-foreground sm:inline-flex"
          @click="$emit('startEdit')"
        >
          Edit
        </Button>
        <Button
          v-if="!archived"
          size="sm"
          variant="ghost"
          class="hidden h-7 px-2 text-[11px] text-muted-foreground sm:inline-flex"
          @click="$emit('requestDelete')"
        >
          Delete
        </Button>

        <!-- The popover itself: full-screen backdrop for outside clicks
             (z-[60] — above the app chrome's z-40/z-50 so a tap on the
             header or tab bar closes the menu instead of acting), then
             the anchored menu above it. -->
        <template v-if="menuOpen">
          <div class="fixed inset-0 z-[60]" aria-hidden="true" @click="menuOpen = false" />
          <div
            role="menu"
            aria-label="Note actions"
            class="absolute right-0 top-full z-[70] mt-1 min-w-44 rounded-lg border border-border/60 bg-popover p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors outline-none hover:bg-accent focus-visible:bg-accent"
              @click="menuEdit"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="size-4"
              >
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 19 2 22l1.5-4.5Z" />
                <path d="m15 5 4 4" />
              </svg>
              Edit note
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-destructive transition-colors outline-none hover:bg-destructive/10 focus-visible:bg-destructive/10"
              @click="menuDelete"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="size-4"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
              Delete note
            </button>
          </div>
        </template>
      </div>
    </footer>
  </article>
</template>
