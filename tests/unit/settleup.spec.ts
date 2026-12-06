/**
 * Unit tests for balances and simplified settle-up (SPEC §6.4, §6.5) —
 * including the EXACT acceptance datasets of §6.6, §6.6b, §6.6d and the
 * cumulative §6.6e scenario (M2 exit criterion).
 */
import { describe, expect, it } from 'vitest'
import {
  allocateSplit,
  type PayerInput,
  type ParticipantInput,
} from '../../app/lib/expenses'
import {
  allSettled,
  applySettlements,
  computeNetBalances,
  settleUpShareText,
  simplifySettlements,
  allocateExpensePairwise,
  expenseDebtOptions,
  expenseOutstandingMap,
  memberPairwiseGross,
  pairwiseBetween,
  pairwiseDebts,
  pairwiseList,
  type ExpenseLike,
  type NetBalance,
  type PairwiseExpense,
} from '../../app/lib/settleup'

// Canonical stable order: Ana, Ben, Carla, Dan, Ella (§6.6 members).
const [ana, ben, carla, dan, ella] = ['ana', 'ben', 'carla', 'dan', 'ella']
const memberIds = [ana, ben, carla, dan, ella]

/** Builds an ExpenseLike from payers + a split allocation. */
function expense(
  payers: PayerInput[],
  totalMinor: number,
  splitType: 'equal' | 'exact' | 'percentage' | 'shares',
  participants: ParticipantInput[],
): ExpenseLike {
  return {
    payers,
    splits: allocateSplit(totalMinor, splitType, participants),
  }
}

/** Builds a PairwiseExpense (same shape + the id pairwise needs). */
function pexpense(
  id: string,
  payers: PayerInput[],
  totalMinor: number,
  splitType: 'equal' | 'exact' | 'percentage' | 'shares',
  participants: ParticipantInput[],
): PairwiseExpense {
  return { id, payers, splits: allocateSplit(totalMinor, splitType, participants) }
}

function netsFrom(expenses: ExpenseLike[]): NetBalance[] {
  const map = computeNetBalances(memberIds, expenses, [])
  return memberIds.map((memberId) => ({ memberId, netMinor: map.get(memberId) ?? 0 }))
}

// ─── §6.4: nets and the zero-sum invariant ─────────────────────────────

describe('computeNetBalances (§6.4, debt-clearing settlement signs)', () => {
  const expenses = [
    // Ana pays ₱100 for Ana + Ben equally → Ana +₱50, Ben −₱50.
    expense([{ memberId: ana, amountMinor: 10_000 }], 10_000, 'equal', [
      { memberId: ana },
      { memberId: ben },
    ]),
  ]

  it('computes net = paid − owed before any settlement', () => {
    const nets = computeNetBalances(memberIds, expenses, [])
    expect(nets.get(ana)).toBe(5_000)
    expect(nets.get(ben)).toBe(-5_000)
    expect([...nets.values()].reduce((a, b) => a + b, 0)).toBe(0) // §6.4 invariant
  })

  it('a recorded payment clears both sides (§6.6e(3), FR-SET-05)', () => {
    const settlements = [{ fromMemberId: ben, toMemberId: ana, amountMinor: 5_000 }]
    const nets = computeNetBalances(memberIds, expenses, settlements)
    expect(nets.get(ana)).toBe(0) // 10,000 − 5,000 − 5,000 received
    expect(nets.get(ben)).toBe(0) // −5,000 + 5,000 paid
    expect([...nets.values()].reduce((a, b) => a + b, 0)).toBe(0)
  })
})

// ─── §6.5: the greedy simplification ───────────────────────────────────

describe('simplifySettlements (§6.5, FR-SET-02)', () => {
  it('matches the largest debtor with the largest creditor (§6.6 expected list)', () => {
    const nets = [
      { memberId: ana, netMinor: 1_400_000 },
      { memberId: ben, netMinor: -400_000 },
      { memberId: carla, netMinor: 600_000 },
      { memberId: dan, netMinor: -750_000 },
      { memberId: ella, netMinor: -850_000 },
    ]
    expect(simplifySettlements(nets)).toEqual([
      { fromMemberId: ella, toMemberId: ana, amountMinor: 850_000 },
      { fromMemberId: dan, toMemberId: ana, amountMinor: 550_000 },
      { fromMemberId: dan, toMemberId: carla, amountMinor: 200_000 },
      { fromMemberId: ben, toMemberId: carla, amountMinor: 400_000 },
    ])
  })

  it('breaks debtor ties by stable member ordering (§6.6b expected list)', () => {
    // Ana +3,250 · Ben +250 · Carla −1,750 · Dan −1,750
    const nets = [
      { memberId: ana, netMinor: 325_000 },
      { memberId: ben, netMinor: 25_000 },
      { memberId: carla, netMinor: -175_000 },
      { memberId: dan, netMinor: -175_000 },
    ]
    expect(simplifySettlements(nets)).toEqual([
      { fromMemberId: carla, toMemberId: ana, amountMinor: 175_000 },
      { fromMemberId: dan, toMemberId: ana, amountMinor: 150_000 },
      { fromMemberId: dan, toMemberId: ben, amountMinor: 25_000 },
    ])
  })

  it('handles a single creditor/debtor pair and empty input', () => {
    expect(simplifySettlements([])).toEqual([])
    expect(
      simplifySettlements([
        { memberId: ana, netMinor: 0 },
        { memberId: ben, netMinor: 0 },
      ]),
    ).toEqual([])
    expect(
      simplifySettlements([
        { memberId: ana, netMinor: 100 },
        { memberId: ben, netMinor: -100 },
      ]),
    ).toEqual([{ fromMemberId: ben, toMemberId: ana, amountMinor: 100 }])
  })
})

// ─── §6.6: the mandatory worked example ────────────────────────────────

describe('Section 6.6 dataset (M2 exit criterion, E2E-04)', () => {
  const expenses = [
    // Tokyo hotel: Ana ₱24,000, all 5, equal → ₱4,800 each.
    expense([{ memberId: ana, amountMinor: 2_400_000 }], 2_400_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    // Shinjuku dinner: Ben ₱6,000, Ana/Ben/Carla/Dan → ₱1,500 each.
    expense(
      [{ memberId: ben, amountMinor: 600_000 }],
      600_000,
      'equal',
      [ana, ben, carla, dan].map((m) => ({ memberId: m })),
    ),
    // Shinkansen: Carla ₱16,000, all 5 → ₱3,200 each.
    expense([{ memberId: carla, amountMinor: 1_600_000 }], 1_600_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    // Airport taxi: Dan ₱2,500, all 5 → ₱500 each.
    expense([{ memberId: dan, amountMinor: 250_000 }], 250_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
  ]

  it('produces the expected net balances exactly', () => {
    expect(netsFrom(expenses)).toEqual([
      { memberId: ana, netMinor: 1_400_000 },
      { memberId: ben, netMinor: -400_000 },
      { memberId: carla, netMinor: 600_000 },
      { memberId: dan, netMinor: -750_000 },
      { memberId: ella, netMinor: -850_000 },
    ])
  })

  it('nets sum to exactly zero (§6.4 invariant)', () => {
    expect(netsFrom(expenses).reduce((acc, n) => acc + n.netMinor, 0)).toBe(0)
  })

  it('produces the expected simplified settlement exactly (§6.6)', () => {
    expect(simplifySettlements(netsFrom(expenses))).toEqual([
      { fromMemberId: ella, toMemberId: ana, amountMinor: 850_000 },
      { fromMemberId: dan, toMemberId: ana, amountMinor: 550_000 },
      { fromMemberId: dan, toMemberId: carla, amountMinor: 200_000 },
      { fromMemberId: ben, toMemberId: carla, amountMinor: 400_000 },
    ])
  })
})

// ─── §6.6b: multiple payers on one expense ─────────────────────────────

describe('Section 6.6b dataset (S3, FR-EXP-06)', () => {
  const expenses = [
    // Kyoto villa ₱7,000: Ana ₱5,000 + Ben ₱2,000; equal among 4.
    expense(
      [
        { memberId: ana, amountMinor: 500_000 },
        { memberId: ben, amountMinor: 200_000 },
      ],
      700_000,
      'equal',
      [ana, ben, carla, dan].map((m) => ({ memberId: m })),
    ),
  ]

  it('produces the expected nets (§6.6b table)', () => {
    expect(netsFrom(expenses).slice(0, 4)).toEqual([
      { memberId: ana, netMinor: 325_000 },
      { memberId: ben, netMinor: 25_000 },
      { memberId: carla, netMinor: -175_000 },
      { memberId: dan, netMinor: -175_000 },
    ])
  })

  it('matches the expected simplified settlement including the tie-break', () => {
    expect(simplifySettlements(netsFrom(expenses)).filter((p) => p.amountMinor > 0)).toEqual([
      { fromMemberId: carla, toMemberId: ana, amountMinor: 175_000 },
      { fromMemberId: dan, toMemberId: ana, amountMinor: 150_000 },
      { fromMemberId: dan, toMemberId: ben, amountMinor: 25_000 },
    ])
  })
})

// ─── §6.6d: multiple payers and an unequal split ───────────────────────

describe('Section 6.6d dataset (S4, FR-EXP-15)', () => {
  const expenses = [
    // Kyoto villa ₱9,000: Ana ₱6,000 + Ben ₱3,000; shares 2:1:1.
    expense(
      [
        { memberId: ana, amountMinor: 600_000 },
        { memberId: ben, amountMinor: 300_000 },
      ],
      900_000,
      'shares',
      [
        { memberId: ana, value: 2 },
        { memberId: ben, value: 1 },
        { memberId: carla, value: 1 },
      ],
    ),
  ]

  it('produces the expected nets and settlement (§6.6d)', () => {
    const nets = netsFrom(expenses)
    expect(nets.slice(0, 3)).toEqual([
      { memberId: ana, netMinor: 150_000 },
      { memberId: ben, netMinor: 75_000 },
      { memberId: carla, netMinor: -225_000 },
    ])
    expect(simplifySettlements(nets)).toEqual([
      { fromMemberId: carla, toMemberId: ana, amountMinor: 150_000 },
      { fromMemberId: carla, toMemberId: ben, amountMinor: 75_000 },
    ])
  })
})

// ─── §6.6e: the cumulative test ────────────────────────────────────────

describe('Section 6.6e cumulative test', () => {
  const expenses = [
    // §6.6 (four expenses)
    expense([{ memberId: ana, amountMinor: 2_400_000 }], 2_400_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    expense([{ memberId: ben, amountMinor: 600_000 }], 600_000, 'equal', [ana, ben, carla, dan].map((m) => ({ memberId: m }))),
    expense([{ memberId: carla, amountMinor: 1_600_000 }], 1_600_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    expense([{ memberId: dan, amountMinor: 250_000 }], 250_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    // §6.6b (₱7,000 villa, Ana + Ben pay, equal among 4)
    expense(
      [
        { memberId: ana, amountMinor: 500_000 },
        { memberId: ben, amountMinor: 200_000 },
      ],
      700_000,
      'equal',
      [ana, ben, carla, dan].map((m) => ({ memberId: m })),
    ),
    // §6.6c (₱6,000 dinner, Ben pays, unequal 1:2:1:1)
    expense([{ memberId: ben, amountMinor: 600_000 }], 600_000, 'shares', [
      { memberId: ana, value: 1 },
      { memberId: ben, value: 2 },
      { memberId: carla, value: 1 },
      { memberId: dan, value: 1 },
    ]),
    // §6.6d (₱9,000 villa, Ana ₱6,000 + Ben ₱3,000, shares 2:1:1)
    expense(
      [
        { memberId: ana, amountMinor: 600_000 },
        { memberId: ben, amountMinor: 300_000 },
      ],
      900_000,
      'shares',
      [
        { memberId: ana, value: 2 },
        { memberId: ben, value: 1 },
        { memberId: carla, value: 1 },
      ],
    ),
  ]

  it('(1) the sum of all net balances is exactly zero', () => {
    expect(netsFrom(expenses).reduce((acc, n) => acc + n.netMinor, 0)).toBe(0)
  })

  it('(2) following the simplified settlement list brings every balance to zero', () => {
    const payments = simplifySettlements(netsFrom(expenses))
    expect(payments.length).toBeLessThanOrEqual(memberIds.length - 1) // §6.5: at most n−1
    const after = applySettlements(netsFrom(expenses), payments)
    expect(allSettled(after)).toBe(true)
  })

  it('(3) recording each settlement in turn leads to "All settled"', () => {
    const nets = netsFrom(expenses)
    const payments = simplifySettlements(nets)
    let running = nets
    let settledMidWay = false
    for (const [index, p] of payments.entries()) {
      running = applySettlements(running, [p])
      if (index < payments.length - 1 && allSettled(running)) settledMidWay = true
    }
    expect(settledMidWay).toBe(false) // every payment was needed
    expect(allSettled(running)).toBe(true) // FR-SET-05
  })
})

// ─── FR-SET-07: share text ─────────────────────────────────────────────

describe('settleUpShareText (FR-SET-07)', () => {
  it('renders a readable settle-up list for chat apps', () => {
    const text = settleUpShareText(
      'Japan Trip',
      [
        { fromMemberId: carla, toMemberId: ana, amountMinor: 175_000 },
        { fromMemberId: dan, toMemberId: ben, amountMinor: 25_000 },
      ],
      (id) => ({ [ana]: 'Ana', [ben]: 'Ben', [carla]: 'Carla', [dan]: 'Dan' })[id] ?? id,
      (minor) => `₱${(minor / 100).toFixed(2)}`,
    )
    expect(text).toBe(
      [
        'Settle up — Japan Trip',
        'Carla pays Ana ₱1750.00',
        'Dan pays Ben ₱250.00',
        'All settled once these 2 payments are made.',
      ].join('\n'),
    )
  })

  it('handles the all-settled case', () => {
    expect(
      settleUpShareText('Trip', [], () => '', () => ''),
    ).toBe('Settle up — Trip\nAll settled — nothing to pay.')
  })
})

// ─── v2-14-1: pairwise debts — who owes whom (owner-requested) ─────────
//
// The pairwise engine keeps the §6.4 invariant EXACTLY: allocating each
// expense's shares among its payers and dropping the self-diagonal cell
// reconstructs paid − owed for every member with zero drift.

describe('allocateExpensePairwise (v2-14-1)', () => {
  it('single payer: every participant owes the payer exactly their share', () => {
    // Ana pays ₱100 for Ana + Ben equally → Ben owes Ana ₱50; Ana owes nobody.
    const cells = allocateExpensePairwise({
      id: 'e1',
      payers: [{ memberId: ana, amountMinor: 10_000 }],
      splits: allocateSplit(10_000, 'equal', [{ memberId: ana }, { memberId: ben }]),
    })
    expect(cells.get(`${ben}|${ana}`)).toBe(5_000)
    expect(cells.has(`${ana}|${ben}`)).toBe(false)
  })

  it('§6.6b multi-payer: reconstructs paid − owed exactly for every member', () => {
    // Kyoto villa ₱7,000: Ana ₱5,000 + Ben ₱2,000; equal among 4 (₱1,750).
    const cells = allocateExpensePairwise(
      pexpense(
        'e1',
        [
          { memberId: ana, amountMinor: 500_000 },
          { memberId: ben, amountMinor: 200_000 },
        ],
        700_000,
        'equal',
        [ana, ben, carla, dan].map((memberId) => ({ memberId })),
      ),
    )

    // §6.6b nets: Ana +325 · Ben +25 · Carla −175 · Dan −175 (×100 minor).
    for (const [memberId, paidMinor, owedMinor] of [
      [ana, 500_000, 175_000],
      [ben, 200_000, 175_000],
      [carla, 0, 175_000],
      [dan, 0, 175_000],
    ] as const) {
      let pairwiseNet = 0
      for (const [key, amount] of cells) {
        const [fromId, toId] = key.split('|')
        if (fromId === memberId) pairwiseNet -= amount
        if (toId === memberId) pairwiseNet += amount
      }
      expect(pairwiseNet).toBe(paidMinor - owedMinor)
    }
  })
})

describe('pairwiseDebts + memberPairwiseGross (v2-14-1 — who owes whom)', () => {
  // The owner's exact confusion: a positive balance silently absorbing a
  // new debt. Ana paid ₱100 for Ana + Ben (Ana is owed ₱50); then Ben paid
  // ₱20 for Ana alone, so Ana ALSO owes Ben ₱20. The net shows only +₱30.
  const expenses = [
    pexpense('e1', [{ memberId: ana, amountMinor: 10_000 }], 10_000, 'equal', [
      { memberId: ana },
      { memberId: ben },
    ]),
    pexpense('e2', [{ memberId: ben, amountMinor: 2_000 }], 2_000, 'exact', [
      { memberId: ana, value: 2_000 },
    ]),
  ]

  it('gross keeps both directions visible while the net nets them away', () => {
    const cells = pairwiseDebts(expenses, [])
    const gross = memberPairwiseGross(cells, ana)
    expect(gross).toEqual({ owesMinor: 2_000, owedMinor: 5_000 })
    expect(gross.owedMinor - gross.owesMinor).toBe(3_000) // = the net
  })

  it('reconstructs the §6.6 dataset nets exactly (zero drift), including a payer who is not a participant', () => {
    // §6.6 four expenses + one paid by Ella for Ana and Ben only.
    const dataset = [
      pexpense('e1', [{ memberId: ana, amountMinor: 2_400_000 }], 2_400_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
      pexpense('e2', [{ memberId: ben, amountMinor: 600_000 }], 600_000, 'equal', [ana, ben, carla, dan].map((m) => ({ memberId: m }))),
      pexpense('e3', [{ memberId: carla, amountMinor: 1_600_000 }], 1_600_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
      pexpense('e4', [{ memberId: dan, amountMinor: 250_000 }], 250_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
      pexpense('e5', [{ memberId: ella, amountMinor: 100_000 }], 100_000, 'equal', [{ memberId: ana }, { memberId: ben }]),
    ]
    const cells = pairwiseDebts(dataset, [])
    const nets = computeNetBalances(memberIds, dataset, [])

    for (const memberId of memberIds) {
      const gross = memberPairwiseGross(cells, memberId)
      expect(gross.owedMinor - gross.owesMinor).toBe(nets.get(memberId))
    }
  })

  it('a payment reduces the pairwise debt; an overpayment flips its direction', () => {
    const cells = pairwiseDebts(expenses, [
      { fromMemberId: ana, toMemberId: ben, amountMinor: 1_000 },
    ])
    expect(pairwiseBetween(cells, ana, ben)).toBe(1_000) // 2,000 − 1,000
    expect(pairwiseBetween(cells, ben, ana)).toBe(5_000)

    // Ana pays Ben ₱30 instead of the ₱20 she owed → Ben now owes Ana ₱10.
    const over = pairwiseDebts(expenses, [
      { fromMemberId: ana, toMemberId: ben, amountMinor: 3_000 },
    ])
    expect(pairwiseBetween(over, ana, ben)).toBe(-1_000)
    expect(pairwiseList(over)).toContainEqual({
      fromMemberId: ben,
      toMemberId: ana,
      amountMinor: 1_000,
    })
  })

  it('drops cells that net to exactly zero', () => {
    const cells = pairwiseDebts(expenses, [
      { fromMemberId: ana, toMemberId: ben, amountMinor: 2_000 },
    ])
    expect(cells.has(`${ana}|${ben}`)).toBe(false)
  })
})

describe('pairwiseList (v2-14-1)', () => {
  it('lists positive debts in amount order, normalizing overpayments', () => {
    const cells = pairwiseDebts(
      [
        pexpense('e1', [{ memberId: ana, amountMinor: 10_000 }], 10_000, 'equal', [
          { memberId: ana },
          { memberId: ben },
        ]),
        pexpense('e2', [{ memberId: ben, amountMinor: 2_000 }], 2_000, 'exact', [
          { memberId: ana, value: 2_000 },
        ]),
      ],
      [],
    )
    expect(pairwiseList(cells)).toEqual([
      { fromMemberId: ben, toMemberId: ana, amountMinor: 5_000 },
      { fromMemberId: ana, toMemberId: ben, amountMinor: 2_000 },
    ])
  })
})

describe('expenseDebtOptions (v2-14-1 — pay only a specific expense)', () => {
  // §6.6 first two expenses: hotel (Ana pays ₱24,000, all 5 share) and
  // Shinjuku dinner (Ben pays ₱6,000, 4 share).
  const expenses = [
    pexpense('e1', [{ memberId: ana, amountMinor: 2_400_000 }], 2_400_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    pexpense('e2', [{ memberId: ben, amountMinor: 600_000 }], 600_000, 'equal', [ana, ben, carla, dan].map((m) => ({ memberId: m }))),
  ]

  it('lists the per-expense debt between two members', () => {
    expect(expenseDebtOptions(expenses, [], ben, ana)).toEqual([
      { expenseId: 'e1', amountMinor: 480_000 },
    ])
    expect(expenseDebtOptions(expenses, [], carla, ben)).toEqual([
      { expenseId: 'e2', amountMinor: 150_000 },
    ])
    expect(expenseDebtOptions(expenses, [], ana, ben)).toEqual([
      { expenseId: 'e2', amountMinor: 150_000 },
    ])
    // Nothing owed the other way around for this pair:
    expect(expenseDebtOptions(expenses, [], ana, carla)).toEqual([])
  })

  it('subtracts payments linked to that expense only', () => {
    const linked = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 50_000, expenseId: 'e2' }]
    expect(expenseDebtOptions(expenses, linked, ana, ben)).toEqual([
      { expenseId: 'e2', amountMinor: 100_000 },
    ])
  })

  it('attributes GENERAL payments over the pair expenses in input order (v2-14-3)', () => {
    // The owner's exact v2-14-3 report: a total of ₱100 while the list
    // still showed three expenses of ₱100 each — general payments were
    // invisible to the per-expense view. Now they cover the remaining
    // expenses in the caller's order: first listed, first covered.
    const three = [
      pexpense('x1', [{ memberId: ben, amountMinor: 100 }], 100, 'exact', [{ memberId: ana, value: 100 }]),
      pexpense('x2', [{ memberId: ben, amountMinor: 100 }], 100, 'exact', [{ memberId: ana, value: 100 }]),
      pexpense('x3', [{ memberId: ben, amountMinor: 100 }], 100, 'exact', [{ memberId: ana, value: 100 }]),
    ]
    const general = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 200, expenseId: null }]
    expect(expenseDebtOptions(three, general, ana, ben)).toEqual([
      { expenseId: 'x3', amountMinor: 100 },
    ])

    // The surviving options always sum to the pair's remaining pairwise
    // debt — the drill-down list and the row total can no longer disagree.
    const remaining = pairwiseBetween(pairwiseDebts(three, general), ana, ben)
    const sum = expenseDebtOptions(three, general, ana, ben).reduce((acc, o) => acc + o.amountMinor, 0)
    expect(sum).toBe(remaining)

    // Over-coverage clamps at zero instead of flipping negative.
    const over = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 999, expenseId: null }]
    expect(expenseDebtOptions(three, over, ana, ben)).toEqual([])
  })

  it('mixed linked + general payments keep the sum invariant (v2-14-3)', () => {
    const mixed = [
      { fromMemberId: ana, toMemberId: ben, amountMinor: 50_000, expenseId: 'e2' },
      { fromMemberId: ana, toMemberId: ben, amountMinor: 30_000, expenseId: null },
    ]
    expect(expenseDebtOptions(expenses, mixed, ana, ben)).toEqual([
      { expenseId: 'e2', amountMinor: 70_000 },
    ])
    expect(
      expenseDebtOptions(expenses, mixed, ana, ben).reduce((acc, o) => acc + o.amountMinor, 0),
    ).toBe(pairwiseBetween(pairwiseDebts(expenses, mixed), ana, ben))
  })

  it('an expense fully paid for drops out of the options', () => {
    const paidOff = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 150_000, expenseId: 'e2' }]
    expect(expenseDebtOptions(expenses, paidOff, ana, ben)).toEqual([])
  })
})

describe('expenseOutstandingMap (v2-14-2/3 — record button on unpaid expenses)', () => {
  // Same §6.6 fixtures as the expenseDebtOptions suite: hotel (Ana pays
  // ₱24,000, all 5 share) and Shinjuku dinner (Ben pays ₱6,000, 4 share).
  const expenses = [
    pexpense('e1', [{ memberId: ana, amountMinor: 2_400_000 }], 2_400_000, 'equal', memberIds.map((m) => ({ memberId: m }))),
    pexpense('e2', [{ memberId: ben, amountMinor: 600_000 }], 600_000, 'equal', [ana, ben, carla, dan].map((m) => ({ memberId: m }))),
  ]

  it('is empty for a member with no share, and for the payer of the expense', () => {
    // Ella (no share of the dinner) and Ben (paid it himself; his own
    // share never becomes a debt) both see no record button for e2.
    expect(expenseOutstandingMap(expenses, [], ella).has('e2')).toBe(false)
    expect(expenseOutstandingMap(expenses, [], ben).has('e2')).toBe(false)
    // Ana owes Ben her 150_000 share of the dinner — button shows.
    expect(expenseOutstandingMap(expenses, [], ana).get('e2')).toBe(150_000)
    // The hotel Ana paid herself: nothing for HER to record on it.
    expect(expenseOutstandingMap(expenses, [], ana).has('e1')).toBe(false)
    expect(expenseOutstandingMap(expenses, [], ben).get('e1')).toBe(480_000)
  })

  it('subtracts payments recorded against that exact expense', () => {
    const half = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 50_000, expenseId: 'e2' }]
    expect(expenseOutstandingMap(expenses, half, ana).get('e2')).toBe(100_000)

    // Nor is a payment recorded against a different expense.
    const otherExpense = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 150_000, expenseId: 'e1' }]
    expect(expenseOutstandingMap(expenses, otherExpense, ana).get('e2')).toBe(150_000)
  })

  it('attributes GENERAL payments too — the button retires when covered (v2-14-3)', () => {
    // A payment recorded without naming an expense (e.g. from the
    // balances modal) covers the earliest-listed debts first, so the row
    // button disappears instead of lingering on an already-paid expense.
    const general = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 150_000, expenseId: null }]
    expect(expenseOutstandingMap(expenses, general, ana).has('e2')).toBe(false)

    // The pair (ana, ben) only has e2 between them; Ben still owes Ana
    // for the hotel on a separate pair — his own button is unaffected.
    expect(expenseOutstandingMap(expenses, general, ben).get('e1')).toBe(480_000)
  })

  it('clamps at zero when the expense is fully (or over-) paid for', () => {
    const paidOff = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 150_000, expenseId: 'e2' }]
    expect(expenseOutstandingMap(expenses, paidOff, ana).has('e2')).toBe(false)

    const over = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 999_999, expenseId: 'e2' }]
    expect(expenseOutstandingMap(expenses, over, ana).has('e2')).toBe(false)
  })

  it('sums every payer the member owes on a multi-payer expense', () => {
    const shared: PairwiseExpense = {
      id: 'e3',
      payers: [
        { memberId: ben, amountMinor: 500_000 },
        { memberId: carla, amountMinor: 500_000 },
      ],
      splits: [
        { memberId: ana, owedBaseMinor: 800_000 },
        { memberId: dan, owedBaseMinor: 200_000 },
      ],
    }
    // The greedy allocator pairs Ana→Ben 500_000 and Ana→Carla 300_000.
    expect(expenseOutstandingMap([shared], [], ana).get('e3')).toBe(800_000)
    expect(expenseOutstandingMap([shared], [], dan).get('e3')).toBe(200_000)

    // Paying one payer does not zero the other payer's cell.
    const partial = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 500_000, expenseId: 'e3' }]
    expect(expenseOutstandingMap([shared], partial, ana).get('e3')).toBe(300_000)

    // A GENERAL payment to one payer retires only that payer's cell.
    const generalToBen = [{ fromMemberId: ana, toMemberId: ben, amountMinor: 500_000, expenseId: null }]
    expect(expenseOutstandingMap([shared], generalToBen, ana).get('e3')).toBe(300_000)
  })
})
