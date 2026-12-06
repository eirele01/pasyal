import type { NoteWithAuthor } from '~/types/database.types'
import { normalizeNoteBody, validateNoteBody } from '~/lib/notes'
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
 * Trip notes state and writes for the Members tab's Notes card
 * (v2-14-10, owner pass).
 *
 * Loads the trip's notes (with the author's display name for the
 * "by <name>" indicator — the same UX language as the itinerary's
 * FR-ITN-06 "edited by") and wraps every write path:
 *   * add note    — direct insert (RLS: members), important flag optional
 *   * update note — direct update (body and/or the important flag)
 *   * delete note — direct delete (UI confirms first)
 *
 * M5 offline philosophy, scoped like the itinerary screen's own
 * documented decision (useItinerary header):
 *   * successful loads are snapshotted (FR-PWA-03); offline loads
 *     restore the snapshot and set `stale` — the card renders it with
 *     a "possibly outdated" marker;
 *   * note WRITES are online-only (FR-PWA-04's queue covers expenses
 *     and itinerary edits, not this v2-14-10 feature): the composable
 *     refuses to run them offline with a clear message instead of
 *     failing silently (§10.2).
 *
 * v2-14-14 (owner pass): inserts now carry the author. Every note
 * footer used to read "Former member" because nothing ever set
 * created_by (the client sent only trip_id/body/important and the
 * v2-14-10 column has no default) — the profiles embed came back
 * empty for every note. The insert sends the signed-in user's id now,
 * and the 20261206140000 migration stamps it from the JWT server-side
 * too (the itinerary updated_by pattern), so the author is recorded
 * even for clients that skip the field.
 */
export function useTripNotes(tripId: string) {
  const supabase = useSupabase()
  const user = useSupabaseUser()

  const notes = ref<NoteWithAuthor[]>([])
  const notesLoading = ref(true)
  const notesError = ref('')
  const notesStale = ref(false)

  /** Rows the load returns, carrying the embedded author profile. */
  type NoteRowWithProfile = NoteWithAuthor & {
    created_by_profile?: { display_name: string } | null
  }

  function applyRows(rows: NoteRowWithProfile[]): NoteWithAuthor[] {
    return rows.map((row) => {
      const { created_by_profile, ...note } = row
      return { ...note, created_by_name: created_by_profile?.display_name ?? null }
    })
  }

  async function load() {
    // FR-PWA-03 fast path: no connection → skip the request and restore
    // the snapshot, if one exists.
    if (browserOffline()) {
      const snap = readSnapshot<NoteWithAuthor[]>(
        window.localStorage,
        snapshotKey('notes', tripId),
      )
      if (snap) {
        notes.value = snap.data
        notesStale.value = true
        notesLoading.value = false
        return
      }
      notesError.value = OFFLINE_NO_SNAPSHOT
      notesLoading.value = false
      return
    }

    const { data, error } = await supabase
      .from('trip_notes')
      // Embedded profile for the "by <name>" indicator. The FK hint
      // disambiguates created_by (the only profiles FK on this table).
      .select('*, created_by_profile:profiles!trip_notes_created_by_fkey(display_name)')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })

    if (error) {
      // FR-PWA-03: offline → restore the last snapshot, clearly marked.
      if (import.meta.client && isNetworkError(error.message)) {
        const snap = readSnapshot<NoteWithAuthor[]>(
          window.localStorage,
          snapshotKey('notes', tripId),
        )
        if (snap) {
          notes.value = snap.data
          notesStale.value = true
          notesLoading.value = false
          return
        }
      }
      notesError.value = error.message
      notesLoading.value = false
      return
    }

    notes.value = applyRows((data ?? []) as NoteRowWithProfile[])
    notesStale.value = false
    notesLoading.value = false

    if (import.meta.client) {
      saveSnapshot(window.localStorage, snapshotKey('notes', tripId), notes.value, Date.now())
    }
  }

  /** Adds a note (body validated against the DB limits). */
  async function addNote(input: { body: string; important?: boolean }) {
    const body = normalizeNoteBody(input.body)
    const invalid = validateNoteBody(input.body)
    if (invalid) return invalid

    if (browserOffline()) return OFFLINE_BLOCKED_MESSAGE

    // v2-14-14: the author travels with the insert (the server-side
    // trigger stamps created_by from the JWT anyway — this keeps the
    // request honest and the footer correct even before the migration
    // is applied). Legacy rows with no author keep the fallback label.
    const row: {
      trip_id: string
      body: string
      important: boolean
      created_by?: string
    } = { trip_id: tripId, body, important: input.important ?? false }
    if (user.value?.id) row.created_by = user.value.id

    const { error } = await supabase.from('trip_notes').insert(row)
    if (error) return error.message
    await load()
    return null
  }

  /** Edits a note's body and/or its important flag. */
  async function updateNote(
    noteId: string,
    patch: { body?: string; important?: boolean },
  ) {
    if (browserOffline()) return OFFLINE_BLOCKED_MESSAGE

    if (patch.body !== undefined) {
      const invalid = validateNoteBody(patch.body)
      if (invalid) return invalid
    }

    const row: { body?: string; important?: boolean } = {}
    if (patch.body !== undefined) row.body = normalizeNoteBody(patch.body)
    if (patch.important !== undefined) row.important = patch.important

    const { error } = await supabase.from('trip_notes').update(row).eq('id', noteId)
    if (error) return error.message
    await load()
    return null
  }

  /** Deletes a note (the UI confirms first). */
  async function deleteNote(noteId: string) {
    if (browserOffline()) return OFFLINE_BLOCKED_MESSAGE
    const { error } = await supabase.from('trip_notes').delete().eq('id', noteId)
    if (error) return error.message
    await load()
    return null
  }

  return { notes, notesLoading, notesError, notesStale, load, addNote, updateNote, deleteNote }
}
