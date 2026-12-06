/**
 * Trip notes helpers — v2-14-10 (owner pass).
 *
 * Pure, framework-independent TypeScript: no Nuxt, Vue or Supabase
 * imports (NFR-MNT-01), fully unit-testable in plain Node.
 *
 * The Members tab's Notes card validates the body against the SAME
 * limits the database check enforces (1–2000 chars after trim) so the
 * UI and the server can never disagree, and orders the list:
 *   * important notes first (the pinned "Important" list),
 *   * then the rest, newest last — a trip reads top-to-bottom in the
 *     order the notes were written; a pinned note never hides the
 *     fresh one below it.
 */

/** Mirrors trip_notes's `char_length(body) between 1 and 2000` check. */
export const MAX_NOTE_BODY_LENGTH = 2000

/** The note body, normalized: trimmed (blank notes are "no note"). */
export function normalizeNoteBody(input: string): string {
  return input.trim()
}

/**
 * Validates a note body for the DB check. Returns null when the value
 * is good, or the user-facing error otherwise (EI-08 style: one clear
 * sentence, no jargon).
 */
export function validateNoteBody(input: string): string | null {
  const body = normalizeNoteBody(input)
  if (body.length === 0) return 'Write the note first — an empty note cannot be saved.'
  if (body.length > MAX_NOTE_BODY_LENGTH)
    return `Notes are limited to ${MAX_NOTE_BODY_LENGTH} characters.`
  return null
}

/**
 * The Notes card order: important notes first, then the regular ones;
 * inside each group by created_at (oldest first — trip reading order),
 * id as the stable tie-break so every member sees the same list.
 */
export function orderNotes<T extends { id: string; important: boolean; created_at: string }>(
  notes: T[],
): T[] {
  const byText = (x: string, y: string) => String(x ?? '').localeCompare(String(y ?? ''))
  return [...notes].sort(
    (a, b) =>
      Number(b.important) - Number(a.important) ||
      byText(a.created_at, b.created_at) ||
      byText(a.id, b.id),
  )
}

/** The pinned subset — what the card's "Important" list shows. */
export function importantNotes<
  T extends { id: string; important: boolean; created_at: string },
>(notes: T[]): T[] {
  return orderNotes(notes).filter((n) => n.important)
}

// ── v2-14-12: the reference-design restyle's pure helpers ────────────

/**
 * Author initials for a note card's avatar: two-word names take the
 * first and last word's initials ("Maria S." → "MS"), a single word
 * renders its first letter, and a departed author's "Former member"
 * label reads "FM" — the reference design's avatar convention.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.charAt(0) ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? '') : ''
  const initials = `${first}${last}`.toUpperCase()
  return initials || '?'
}

/** The note-avatar tints — one calm, certain color per author (the
 *  reference design's teal/blue/gray circles), all AA-safe with white
 *  9-px initials on top. Literal strings so Tailwind sees the classes. */
const NOTE_AVATAR_CLASSES = [
  'bg-teal-600',
  'bg-sky-600',
  'bg-violet-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-slate-600',
] as const

/**
 * The avatar background class for a note's author — a stable hash of
 * the key (account id when known) so the same member is the same color
 * on every device and every reload.
 */
export function noteAvatarClass(key: string): string {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0
  return NOTE_AVATAR_CLASSES[Math.abs(hash) % NOTE_AVATAR_CLASSES.length] ?? 'bg-slate-600'
}

/**
 * The note card's "when" line — the reference design's stamps:
 * "Just now" inside a minute, relative "5m ago" / "3h ago" inside a
 * day, then the medium date form (the same style the card used since
 * v2-14-10). A future timestamp (clock skew) reads as "Just now".
 */
export function formatNoteWhen(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const seconds = Math.floor((now.getTime() - t) / 1000)
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' })
}
