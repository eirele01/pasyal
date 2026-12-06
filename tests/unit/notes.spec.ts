/**
 * Unit tests for the trip-notes pure logic (v2-14-10, app/lib/notes.ts).
 *
 * The Notes card is a new write surface, so its shape is pinned here:
 * the body validation mirrors the database check exactly (1–2000 chars
 * after trim, so the UI and the server can never disagree), and the
 * card order is deterministic for every member — important notes first,
 * then the rest in the order they were written, id as the stable
 * tie-break (the same guarantee the itinerary list carries).
 */
import { describe, expect, it } from 'vitest'
import {
  MAX_NOTE_BODY_LENGTH,
  formatNoteWhen,
  importantNotes,
  initialsOf,
  normalizeNoteBody,
  noteAvatarClass,
  orderNotes,
  validateNoteBody,
} from '../../app/lib/notes'

describe('normalizeNoteBody', () => {
  it('trims surrounding whitespace only — inner newlines survive', () => {
    expect(normalizeNoteBody('  Bring passports  ')).toBe('Bring passports')
    expect(normalizeNoteBody('\nGate 4 opens 06:30\nCheck in online\n')).toBe(
      'Gate 4 opens 06:30\nCheck in online',
    )
  })
})

describe('validateNoteBody', () => {
  it('accepts a normal note', () => {
    expect(validateNoteBody('Bring passports')).toBeNull()
  })

  it('accepts a note that is exactly at the 2000-char limit', () => {
    expect(validateNoteBody('x'.repeat(MAX_NOTE_BODY_LENGTH))).toBeNull()
    expect(MAX_NOTE_BODY_LENGTH).toBe(2000)
  })

  it('refuses an empty or whitespace-only note', () => {
    expect(validateNoteBody('')).toContain('Write the note first')
    expect(validateNoteBody('   \n\t  ')).toContain('Write the note first')
  })

  it('refuses a note past the limit, with the limit in the message', () => {
    expect(validateNoteBody('x'.repeat(MAX_NOTE_BODY_LENGTH + 1))).toContain('2000')
  })

  it('measures the TRIMMED body, not the raw input', () => {
    // 2000 chars of text plus padding is still a legal note.
    expect(validateNoteBody(`  ${'x'.repeat(MAX_NOTE_BODY_LENGTH)}  `)).toBeNull()
    // Empty after trim is refused even though the raw input is non-empty.
    expect(validateNoteBody('  ')).not.toBeNull()
  })
})

function note(overrides: Partial<Record<string, unknown>>): {
  id: string
  important: boolean
  created_at: string
  body: string
} {
  return {
    id: '00000000-0000-4000-8000-0000000000n1',
    important: false,
    created_at: '2026-03-01T10:00:00Z',
    body: 'x',
    ...overrides,
  } as { id: string; important: boolean; created_at: string; body: string }
}

describe('orderNotes', () => {
  it('pins important notes above every regular note', () => {
    const ordered = orderNotes([
      note({ id: 'a', created_at: '2026-03-05T00:00:00Z' }),
      note({ id: 'b', important: true, created_at: '2026-03-01T00:00:00Z' }),
      note({ id: 'c', created_at: '2026-03-02T00:00:00Z' }),
    ])
    // 'b' is pinned above everything; the regular notes follow in written
    // order (oldest first: c before a), NOT in input order.
    expect(ordered.map((n) => n.id)).toEqual(['b', 'c', 'a'])
  })

  it('keeps written order (oldest first) inside each group', () => {
    const ordered = orderNotes([
      note({ id: 'late', created_at: '2026-03-06T00:00:00Z' }),
      note({ id: 'early', created_at: '2026-03-02T00:00:00Z' }),
      note({ id: 'pin-late', important: true, created_at: '2026-03-07T00:00:00Z' }),
      note({ id: 'pin-early', important: true, created_at: '2026-03-03T00:00:00Z' }),
    ])
    expect(ordered.map((n) => n.id)).toEqual(['pin-early', 'pin-late', 'early', 'late'])
  })

  it('breaks equal timestamps by id so every member sees one list', () => {
    const ordered = orderNotes([
      note({ id: 'b', created_at: '2026-03-01T00:00:00Z' }),
      note({ id: 'a', created_at: '2026-03-01T00:00:00Z' }),
    ])
    expect(ordered.map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('does not mutate the input array', () => {
    const input = [note({ id: 'b' }), note({ id: 'a' })]
    orderNotes(input)
    expect(input.map((n) => n.id)).toEqual(['b', 'a'])
  })
})

describe('importantNotes', () => {
  it('returns only the pinned notes, in the card order', () => {
    const pinned = importantNotes([
      note({ id: 'a' }),
      note({ id: 'b', important: true, created_at: '2026-03-04T00:00:00Z' }),
      note({ id: 'c', important: true, created_at: '2026-03-02T00:00:00Z' }),
    ])
    expect(pinned.map((n) => n.id)).toEqual(['c', 'b'])
  })

  it('is empty when nothing is pinned', () => {
    expect(importantNotes([note({ id: 'a' }), note({ id: 'b' })])).toEqual([])
    expect(importantNotes([])).toEqual([])
  })
})

// ── v2-14-12: the reference-design restyle's pure helpers ─────────────

describe('initialsOf', () => {
  it('two-word names take the first and last word’s initials — "Maria S." → "MS"', () => {
    expect(initialsOf('Maria S.')).toBe('MS')
    expect(initialsOf('Ate Grace')).toBe('AG')
    expect(initialsOf('Ana Traveler')).toBe('AT')
  })

  it('a single word renders its first letter; "Former member" reads "FM"', () => {
    expect(initialsOf('Ana')).toBe('A')
    expect(initialsOf('ben')).toBe('B')
    expect(initialsOf('Former member')).toBe('FM')
  })

  it('collapses whitespace and answers "?" for an empty name', () => {
    expect(initialsOf('  Ben   Carter  ')).toBe('BC')
    expect(initialsOf('')).toBe('?')
    expect(initialsOf('   ')).toBe('?')
  })
})

describe('noteAvatarClass', () => {
  it('is stable — the same author is the same color on every call', () => {
    const first = noteAvatarClass('00000000-0000-4000-8000-0000000000a2')
    expect(noteAvatarClass('00000000-0000-4000-8000-0000000000a2')).toBe(first)
    expect(noteAvatarClass('00000000-0000-4000-8000-0000000000a2')).not.toBe(undefined)
  })

  it('always answers one of the palette classes (a real Tailwind class)', () => {
    const PALETTE = [
      'bg-teal-600',
      'bg-sky-600',
      'bg-violet-600',
      'bg-rose-600',
      'bg-amber-600',
      'bg-emerald-600',
      'bg-indigo-600',
      'bg-slate-600',
    ]
    const keys = Array.from({ length: 64 }, (_, i) => `member-${i}`)
    for (const cls of keys.map((k) => noteAvatarClass(k))) {
      expect(PALETTE).toContain(cls)
    }
  })

  it('spreads authors across the palette — distinct authors are not all the same color', () => {
    const classes = new Set(
      Array.from({ length: 32 }, (_, i) => noteAvatarClass(`author-number-${i}`)),
    )
    expect(classes.size).toBeGreaterThan(1)
  })

  it('keys by name when the account id is unknown (former members)', () => {
    expect(noteAvatarClass('name:Former member')).toBe(noteAvatarClass('name:Former member'))
    // A different former member (different name) may land elsewhere.
    expect(typeof noteAvatarClass('name:Someone Else')).toBe('string')
  })
})

describe('formatNoteWhen', () => {
  const NOW = new Date('2026-12-06T12:00:00Z')

  it('reads "Just now" inside a minute — and under clock skew (future)', () => {
    expect(formatNoteWhen('2026-12-06T11:59:30Z', NOW)).toBe('Just now')
    expect(formatNoteWhen('2026-12-06T12:00:10Z', NOW)).toBe('Just now')
  })

  it('counts minutes and hours inside a day', () => {
    expect(formatNoteWhen('2026-12-06T11:15:00Z', NOW)).toBe('45m ago')
    expect(formatNoteWhen('2026-12-06T04:00:00Z', NOW)).toBe('8h ago')
    expect(formatNoteWhen('2026-12-06T12:00:00Z', NOW)).toBe('Just now')
  })

  it('steps down to the medium date once the note is older than a day', () => {
    const stamp = formatNoteWhen('2026-03-01T08:00:00Z', NOW)
    // The exact medium-date rendering depends on the runtime locale —
    // it must contain the month, day and year, never a relative form.
    expect(stamp).toMatch(/2026/)
    expect(stamp).not.toMatch(/ago|now/i)
  })

  it('answers an empty string for an invalid timestamp', () => {
    expect(formatNoteWhen('not-a-date', NOW)).toBe('')
    expect(formatNoteWhen('', NOW)).toBe('')
  })
})
