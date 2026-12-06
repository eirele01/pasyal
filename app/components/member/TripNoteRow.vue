<script setup lang="ts">
/**
 * One note card of the Members tab's Notes card
 * (v2-14-10 → v2-14-12, the owner's reference-design restyle).
 *
 * v2-14-12: every note is its own card — important ones amber-tinted —
 * with the pin star top-right and a footer line (avatar initials ·
 * author · when · edited) carrying Copy / Edit / Delete (the reference
 * design's layout). Read mode keeps pre-wrap + break-words (a note is
 * free text); edit mode still swaps the body for the shared editor
 * (one note at a time, driven by the parent). Archived trips hide the
 * mutating actions (BR-03) — Copy stays: it changes nothing on the
 * trip.
 */
import { MAX_NOTE_BODY_LENGTH, formatNoteWhen, initialsOf, noteAvatarClass } from '~/lib/notes'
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

defineEmits<{
  startEdit: []
  cancelEdit: []
  saveEdit: []
  toggleImportant: []
  requestDelete: []
}>()

/** The footer's author line — a departed author keeps a readable label. */
const authorName = computed(() => props.note.created_by_name ?? 'Former member')
const avatarInitials = computed(() => initialsOf(authorName.value))
/** Stable per-author tint, keyed by the account id when it exists. */
const avatarClass = computed(() =>
  noteAvatarClass(props.note.created_by ?? `name:${authorName.value}`),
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

    <!-- Footer: avatar · author · when · edited — then Copy / Edit /
         Delete (hairline tinted on important cards, the reference's
         amber divider). -->
    <footer
      class="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t px-3.5 pt-2 pb-2.5"
      :class="note.important ? 'border-amber-400/40 dark:border-amber-500/25' : 'border-border/60'"
    >
      <p class="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
        <span
          class="flex size-5 shrink-0 items-center justify-center rounded-md text-[9px] font-bold uppercase text-white select-none"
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

      <div class="flex shrink-0 items-center gap-0.5">
        <Button
          size="sm"
          variant="ghost"
          class="h-7 gap-1 px-2 text-[11px] text-muted-foreground"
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
        <Button
          v-if="!archived"
          size="sm"
          variant="ghost"
          class="h-7 px-2 text-[11px] text-muted-foreground"
          @click="$emit('startEdit')"
        >
          Edit
        </Button>
        <Button
          v-if="!archived"
          size="sm"
          variant="ghost"
          class="h-7 px-2 text-[11px] text-muted-foreground"
          @click="$emit('requestDelete')"
        >
          Delete
        </Button>
      </div>
    </footer>
  </article>
</template>
