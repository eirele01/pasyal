/**
 * Unit tests for the v2-14-17 Public Trips helpers (Vitest — approved
 * tool, SPEC §1.5). Pure functions only; no Nuxt context needed.
 */
import { describe, expect, it } from 'vitest'
import {
  EXPLORE_SORTS,
  joinAction,
  joinerCountLabel,
  joinModeLabel,
  mergeExploreRows,
  parseCapacityInput,
  publicTripErrorMessage,
  validateCapacityInput,
  visitorTabs,
  JOIN_ACTION_LABELS,
} from '../../app/lib/publicTrips'

describe('joinAction — the card state machine (v2-14-17 §1.2)', () => {
  it('a stranger on an open trip gets Join', () => {
    expect(joinAction('none', 'open', false)).toBe('join')
  })

  it('a stranger on an approval trip gets Request', () => {
    expect(joinAction('none', 'approval', false)).toBe('request')
  })

  it('a pending requester gets Cancel', () => {
    expect(joinAction('pending', 'approval', false)).toBe('cancel')
  })

  it('a full trip degrades a stranger to the Full chip (capacity gates entering)', () => {
    expect(joinAction('none', 'open', true)).toBe('full')
    expect(joinAction('none', 'approval', true)).toBe('full')
  })

  it('followers get Leave and members their chip — capacity never blocks leaving', () => {
    expect(joinAction('follower', 'open', true)).toBe('leave')
    expect(joinAction('follower', 'approval', true)).toBe('leave')
    expect(joinAction('member', 'approval', true)).toBe('member')
  })

  it('the owner sees their own chip', () => {
    expect(joinAction('owner', 'open', false)).toBe('owner')
  })

  it('every action carries a plain-language label', () => {
    for (const action of ['join', 'request', 'cancel', 'leave', 'member', 'owner', 'full'] as const) {
      expect(JOIN_ACTION_LABELS[action].length).toBeGreaterThan(0)
    }
  })
})

describe('count + mode labels', () => {
  it('unlimited capacity reads as plain joiners', () => {
    expect(joinerCountLabel(1, null)).toBe('1 joiner')
    expect(joinerCountLabel(12, null)).toBe('12 joiners')
  })

  it('capacity reads as 12/50 joined', () => {
    expect(joinerCountLabel(12, 50)).toBe('12/50 joined')
  })

  it('mode badges read Open / Approval', () => {
    expect(joinModeLabel('open')).toBe('Open')
    expect(joinModeLabel('approval')).toBe('Approval')
  })
})

describe('visitorTabs — the section toggles (§1.3)', () => {
  const allOff = {
    show_itinerary: false,
    show_members: false,
    show_expenses: false,
    show_location: false,
  }

  it('everything OFF renders no tabs at all (the fail-safe default)', () => {
    expect(visitorTabs(allOff)).toEqual([])
  })

  it('expenses ON exposes Expenses + Balances', () => {
    const tabs = visitorTabs({ ...allOff, show_expenses: true })
    expect(tabs).toContain('expenses')
    expect(tabs).toContain('balances')
    expect(tabs).not.toContain('members')
  })

  it('map visibility = itinerary OR location (the map renders both)', () => {
    expect(visitorTabs({ ...allOff, show_location: true })).toContain('map')
    expect(visitorTabs({ ...allOff, show_itinerary: true })).toContain('map')
    expect(visitorTabs(allOff)).not.toContain('map')
  })

  it('members ON exposes the members list', () => {
    expect(visitorTabs({ ...allOff, show_members: true })).toContain('members')
  })
})

describe('validateCapacityInput / parseCapacityInput (§1.1)', () => {
  it('blank is unlimited', () => {
    expect(validateCapacityInput('')).toBeNull()
    expect(parseCapacityInput('')).toBeNull()
    expect(validateCapacityInput('   ')).toBeNull()
  })

  it('whole numbers within range pass', () => {
    expect(validateCapacityInput('50')).toBeNull()
    expect(parseCapacityInput('50')).toBe(50)
    expect(parseCapacityInput(' 7 ')).toBe(7)
  })

  it('non-numbers and out-of-range values fail with one clear sentence', () => {
    expect(validateCapacityInput('abc')).toMatch(/whole number/i)
    expect(validateCapacityInput('0')).toMatch(/between 1 and 10000/i)
    expect(validateCapacityInput('10001')).toMatch(/between 1 and 10000/i)
    expect(validateCapacityInput('-5')).toMatch(/whole number|between/i)
    expect(validateCapacityInput('1.5')).toMatch(/whole number/i)
  })
})

describe('publicTripErrorMessage — the typed guards (§5)', () => {
  it('maps the server guards to friendly sentences', () => {
    expect(publicTripErrorMessage('This public trip is full.')).toBe('This trip is full.')
    expect(publicTripErrorMessage('Your request is already pending — cancel it first.')).toBe(
      'Your request is already pending — cancel it first.',
    )
    expect(publicTripErrorMessage('This trip already ended.')).toBe('This trip already ended.')
    expect(publicTripErrorMessage('Only the trip owner can remove followers.')).toBe(
      'Only the trip owner can do that.',
    )
    expect(publicTripErrorMessage('Only members who joined through Explore can be demoted.')).toBe(
      'Only members who joined through Explore can be demoted.',
    )
  })

  it('unknown errors pass through unchanged', () => {
    expect(publicTripErrorMessage('Something unexpected')).toBe('Something unexpected')
  })
})

describe('mergeExploreRows — Load more (§1.2)', () => {
  const row = (id: string) => ({ trip_id: id }) as never

  it('appends new rows and dedupes by trip_id', () => {
    const merged = mergeExploreRows([row('a'), row('b')], [row('b'), row('c')])
    expect(merged.map((r) => r.trip_id)).toEqual(['a', 'b', 'c'])
  })

  it('keeps the stable order on repeats', () => {
    const merged = mergeExploreRows([row('a')], [row('a')])
    expect(merged).toHaveLength(1)
  })
})

describe('EXPLORE_SORTS (D-PT-02: name-only search, newest + most joined)', () => {
  it('offers exactly the two sorts', () => {
    expect(EXPLORE_SORTS).toEqual(['newest', 'most_joined'])
  })
})
