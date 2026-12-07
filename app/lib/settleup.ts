/**
 * Balances and simplified settle-up — Milestone M2 (SPEC §5.6, §6.4, §6.5).
 *
 * Pure, framework-independent TypeScript (SPEC §1.5 rule 9, NFR-MNT-01).
 * All amounts are integer minor units of the trip base currency.
 *
 * §6.4 Balance calculation, per member:
 *   net = total paid (base) − total owed (base)
 *       + settlements paid − settlements received
 *   Invariant: the sum of all members' net balances is exactly zero.
 *
 *   NOTE ON SETTLEMENT SIGNS: SPEC §6.4 prints "+ settlements received
 *   − settlements paid", but taken literally that DOUBLES every balance
 *   after the settle-up list is recorded, which makes §6.6e(3) ("recording
 *   each settlement in turn leads to the 'All settled' status"), FR-SET-02
 *   ("following the list brings every net balance to zero") and FR-SET-05
 *   mathematically impossible. The debt-clearing signs above are the only
 *   reading consistent with those three acceptance criteria: a recorded
 *   payment REDUCES the payer's debt and the recipient's credit. The M2
 *   migration applies the same signs to the SQL member_net_balance /
 *   member_balances functions (flagged for the owner in the README).
 *
 * §6.5 Debt simplification (greedy, deterministic):
 *   * Separate creditors (net > 0) and debtors (net < 0).
 *   * Repeatedly match the largest debtor with the largest creditor and
 *     transfer the smaller of the two absolute amounts.
 *   * Ties are broken by the stable member ordering, so the list never
 *     changes between page loads. Callers pass nets in the canonical
 *     order (trip_members.joined_at, then id) — the same order the M2
 *     database RPC uses.
 *   * At most (n − 1) payments; following the list brings every net to 0.
 */

/** A net balance per member (§6.4). */
export interface NetBalance {
  memberId: string
  netMinor: number
}

/** One suggested payment from the simplified settle-up list (§6.5). */
export interface SettlementSuggestion {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
}

/** Minimal expense shape used to recompute nets (mirrors DB rows). */
export interface ExpenseLike {
  payers: { memberId: string; amountMinor: number }[]
  splits: { memberId: string; owedBaseMinor: number }[]
}

export interface SettlementLike {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
}

/**
 * Computes each member's net balance from expense and settlement rows
 * (§6.4). `memberIds` defines the universe (and the order of the result);
 * amounts for unknown members are still folded into their id so nothing is
 * silently dropped — callers pass every trip member.
 */
export function computeNetBalances(
  memberIds: string[],
  expenses: ExpenseLike[],
  settlements: SettlementLike[],
): Map<string, number> {
  const nets = new Map<string, number>(memberIds.map((id) => [id, 0]))
  const add = (id: string, delta: number) => {
    nets.set(id, (nets.get(id) ?? 0) + delta)
  }

  for (const expense of expenses) {
    for (const payer of expense.payers) add(payer.memberId, payer.amountMinor)
    for (const split of expense.splits) add(split.memberId, -split.owedBaseMinor)
  }
  // Debt-clearing signs (see the note above): the sender's debt shrinks,
  // the recipient's credit shrinks.
  for (const s of settlements) {
    add(s.fromMemberId, s.amountMinor)
    add(s.toMemberId, -s.amountMinor)
  }
  return nets
}

/**
 * The simplified settle-up list (§6.5, FR-SET-02). `nets` must be in the
 * canonical stable member order; ties break by that order. The result is
 * deterministic and following it brings every balance to exactly zero.
 */
export function simplifySettlements(nets: NetBalance[]): SettlementSuggestion[] {
  // (amount, canonical order index) — sort by |amount| descending, then by
  // the order the member was passed in (stable member ordering, §6.5).
  const creditors = nets
    .map((n, order) => ({ ...n, order }))
    .filter((n) => n.netMinor > 0)
    .sort((a, b) => b.netMinor - a.netMinor || a.order - b.order)

  const debtors = nets
    .map((n, order) => ({ ...n, order }))
    .filter((n) => n.netMinor < 0)
    .sort((a, b) => a.netMinor - b.netMinor || a.order - b.order)

  const payments: SettlementSuggestion[] = []
  let ci = 0
  let di = 0

  while (ci < creditors.length && di < debtors.length) {
    // The loop guards make both lookups safe (noUncheckedIndexedAccess).
    const creditor = creditors[ci]!
    const debtor = debtors[di]!
    const amount = Math.min(creditor.netMinor, -debtor.netMinor)

    if (amount > 0) {
      payments.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: amount,
      })
      creditor.netMinor -= amount
      debtor.netMinor += amount
    }

    if (creditor.netMinor === 0) ci++
    if (debtor.netMinor === 0) di++
  }

  return payments
}

/**
 * Applies a list of recorded settlements to the nets and returns the
 * remaining net per member — used by tests and the UI to show progress
 * toward "All settled" (FR-SET-05). Debt-clearing signs: the payer's net
 * rises toward zero, the recipient's falls toward zero.
 */
export function applySettlements(
  nets: NetBalance[],
  settlements: SettlementLike[],
): NetBalance[] {
  const map = new Map(nets.map((n) => [n.memberId, n.netMinor]))
  for (const s of settlements) {
    map.set(s.fromMemberId, (map.get(s.fromMemberId) ?? 0) + s.amountMinor)
    map.set(s.toMemberId, (map.get(s.toMemberId) ?? 0) - s.amountMinor)
  }
  return nets.map((n) => ({ ...n, netMinor: map.get(n.memberId) ?? 0 }))
}

/** True when every net is zero → the trip can show "All settled" (FR-SET-05). */
export function allSettled(nets: NetBalance[]): boolean {
  return nets.length > 0 && nets.every((n) => n.netMinor === 0)
}

/**
 * Chat-app friendly settle-up text (FR-SET-07):
 *
 *   Settle up — Japan Trip
 *   Ella pays Ana ₱8,500.00
 *   Dan pays Ana ₱5,500.00
 *   …
 *   All settled once these 4 payments are made.
 */
export function settleUpShareText(
  tripName: string,
  payments: SettlementSuggestion[],
  nameOf: (memberId: string) => string,
  formatAmount: (minor: number) => string,
): string {
  const lines = payments.map(
    (p) => `${nameOf(p.fromMemberId)} pays ${nameOf(p.toMemberId)} ${formatAmount(p.amountMinor)}`,
  )
  const header = `Settle up — ${tripName}`
  if (lines.length === 0) return `${header}\nAll settled — nothing to pay.`
  return `${header}\n${lines.join('\n')}\nAll settled once these ${payments.length} ${payments.length === 1 ? 'payment is' : 'payments are'} made.`
}

// ─── v2-14-1: pairwise debts — who owes whom (owner-requested) ─────────
//
// Owner-reported confusions, from real usage:
//   * "In the member balance modal, you don't know who you need to pay
//     or which member you owed." Nets are per-member totals; they never
//     say between WHOM the money flows.
//   * "If you have a positive balance and another member paid and you owe
//     them, it just subtracts from your positive balance." Netting hides
//     pairwise debts: +300 in one direction and −100 in the other show as
//     a single +200.
//
// The pairwise engine keeps the §6.4 invariant EXACTLY: allocating each
// expense share among its payers (a transportation problem solved with
// the same greedy matcher as §6.5, then dropping the self-diagonal
// "member owes their own payment" cell) reconstructs paid − owed with
// zero drift, for every member, in every dataset.

/** A settlement with an optional per-expense link (v2-14-1). */
export interface SettlementWithExpense {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
  expenseId?: string | null
}

/** Minimal expense shape for pairwise allocation (mirrors DB rows + id). */
export interface PairwiseExpense {
  id: string
  payers: { memberId: string; amountMinor: number }[]
  splits: { memberId: string; owedBaseMinor: number }[]
}

/** A pairwise debt: `fromMemberId` owes `toMemberId` this much (positive). */
export interface PairwiseDebt {
  fromMemberId: string
  toMemberId: string
  amountMinor: number
}

function cellKey(fromId: string, toId: string): string {
  return `${fromId}|${toId}`
}

/**
 * Allocates ONE expense's shares among its payers: debt(x→p) =
 * share_x · paid_p / total, resolved to integers with the §6.5 greedy
 * matcher (largest remaining share ↔ largest remaining payment, ties by
 * input order). Every share (row) and every payment (column) is exhausted
 * exactly; the self-diagonal cell cancels and is dropped, which keeps the
 * remaining cells exactly consistent with §6.4 — see the header note.
 */
export function allocateExpensePairwise(expense: PairwiseExpense): Map<string, number> {
  const cells = new Map<string, number>()

  const rows = expense.splits
    .map((split, order) => ({ memberId: split.memberId, left: split.owedBaseMinor, order }))
    .filter((row) => row.left > 0)
    .sort((a, b) => b.left - a.left || a.order - b.order)
  const cols = expense.payers
    .map((payer, order) => ({ memberId: payer.memberId, left: payer.amountMinor, order }))
    .filter((col) => col.left > 0)
    .sort((a, b) => b.left - a.left || a.order - b.order)

  let ri = 0
  let ci = 0
  while (ri < rows.length && ci < cols.length) {
    const row = rows[ri]!
    const col = cols[ci]!
    const amount = Math.min(row.left, col.left)

    // The self-diagonal exchange still happens (both sides exhaust) but
    // cancels, so it is never recorded as a debt.
    if (amount > 0 && row.memberId !== col.memberId) {
      const key = cellKey(row.memberId, col.memberId)
      cells.set(key, (cells.get(key) ?? 0) + amount)
    }
    row.left -= amount
    col.left -= amount
    if (row.left === 0) ri++
    if (col.left === 0) ci++
  }

  return cells
}

/**
 * The signed pairwise debt map after every expense and settlement:
 * `${debtor}|${creditor}` → minor still owed. A recorded payment reduces
 * the payer's debt to the recipient, so the cell can go negative — a
 * negative cell simply means the reverse debt (creditor owes debtor).
 */
export function pairwiseDebts(
  expenses: PairwiseExpense[],
  settlements: SettlementWithExpense[],
): Map<string, number> {
  const cells = new Map<string, number>()
  const add = (key: string, delta: number) => {
    cells.set(key, (cells.get(key) ?? 0) + delta)
  }

  for (const expense of expenses) {
    for (const [key, amount] of allocateExpensePairwise(expense)) add(key, amount)
  }
  for (const settlement of settlements) {
    add(cellKey(settlement.fromMemberId, settlement.toMemberId), -settlement.amountMinor)
  }

  // Cells that net to exactly zero (a share paid back precisely) are
  // dropped so listings stay clean.
  for (const [key, value] of cells) {
    if (value === 0) cells.delete(key)
  }
  return cells
}

/** Signed pairwise debt of `fromId` toward `toId` (negative = reverse). */
export function pairwiseBetween(cells: Map<string, number>, fromId: string, toId: string): number {
  return cells.get(cellKey(fromId, toId)) ?? 0
}

/** Signed pairwise debt within ONE expense only (no settlements applied). */
export function expensePairwiseBetween(
  expense: PairwiseExpense,
  fromId: string,
  toId: string,
): number {
  return allocateExpensePairwise(expense).get(cellKey(fromId, toId)) ?? 0
}

/**
 * Positive pairwise debts only, as a list — "who owes whom" — ordered by
 * amount descending, then ids, so the order is deterministic.
 */
export function pairwiseList(cells: Map<string, number>): PairwiseDebt[] {
  const debts: PairwiseDebt[] = []
  for (const [key, value] of cells) {
    if (value === 0) continue
    const [fromId, toId] = key.split('|') as [string, string]
    debts.push(
      value > 0
        ? { fromMemberId: fromId, toMemberId: toId, amountMinor: value }
        : { fromMemberId: toId, toMemberId: fromId, amountMinor: -value },
    )
  }
  debts.sort((a, b) => b.amountMinor - a.amountMinor || a.fromMemberId.localeCompare(b.fromMemberId))
  return debts
}

/**
 * Gross who-owes-whom summary for one member, the anti-netting view:
 * `owesMinor` = everything this member still owes others, `owedMinor` =
 * everything others still owe them. net = owed − owes holds exactly (§6.4).
 */
export function memberPairwiseGross(
  cells: Map<string, number>,
  memberId: string,
): { owesMinor: number; owedMinor: number } {
  let owesMinor = 0
  let owedMinor = 0
  for (const debt of pairwiseList(cells)) {
    if (debt.fromMemberId === memberId) owesMinor += debt.amountMinor
    if (debt.toMemberId === memberId) owedMinor += debt.amountMinor
  }
  return { owesMinor, owedMinor }
}

/**
 * Per-expense pairwise debt between two members minus every payment that
 * covers it (v2-14-1; whole-pair attribution since v2-14-3):
 *
 *   1. the payments recorded against that exact expense (linked), then
 *   2. the pair's GENERAL payments (no expense link) distributed over
 *      the remaining expenses in the input order.
 *
 * The surviving options always sum to the pair's remaining pairwise debt,
 * so the drill-down's expense list, the row total and the record dialog's
 * "What's it for?" list can never disagree again — the owner's v2-14-3
 * report was exactly that: a row saying ₱100 while the list still showed
 * three expenses of ₱100 each, "already paid but still in the list"
 * (payments recorded from the settle-up card carried no expense link and
 * were invisible to the per-expense view). Attribution is deterministic
 * (input order — the caller's display order): the first listed expense is
 * covered first.
 */
export function expenseDebtOptions(
  expenses: PairwiseExpense[],
  settlements: SettlementWithExpense[],
  fromId: string,
  toId: string,
): { expenseId: string; amountMinor: number }[] {
  // Step 1 — per-expense remaining after the payments linked to it.
  const remaining = new Map<string, number>()
  for (const expense of expenses) {
    let amount = allocateExpensePairwise(expense).get(cellKey(fromId, toId)) ?? 0
    if (amount <= 0) continue

    for (const settlement of settlements) {
      if (
        settlement.expenseId === expense.id &&
        settlement.fromMemberId === fromId &&
        settlement.toMemberId === toId
      ) {
        amount -= settlement.amountMinor
      }
    }
    if (amount > 0) remaining.set(expense.id, amount)
  }

  // Step 2 — the pair's general payments cover what is left, in the
  // caller's expense order. A payment recorded from anywhere (settle-up
  // card, modal row) with no expense link reduces the same debts the
  // pairwise total counts — over-coverage just clamps at zero.
  let generalPool = 0
  for (const settlement of settlements) {
    if (
      settlement.expenseId == null &&
      settlement.fromMemberId === fromId &&
      settlement.toMemberId === toId
    ) {
      generalPool += settlement.amountMinor
    }
  }

  const options: { expenseId: string; amountMinor: number }[] = []
  for (const expense of expenses) {
    let amount = remaining.get(expense.id) ?? 0
    if (generalPool > 0 && amount > 0) {
      const covered = Math.min(amount, generalPool)
      amount -= covered
      generalPool -= covered
    }
    if (amount > 0) options.push({ expenseId: expense.id, amountMinor: amount })
  }
  return options
}

/**
 * What `fromId` still owes per expense id across ALL payers — the
 * "not yet paid" signal behind the expenses list's per-row Record payment
 * button (v2-14-2; whole-trip attribution since v2-14-3). Built from the
 * same expenseDebtOptions the drill-down and record dialog use, so a
 * payment recorded anywhere covers the same expenses everywhere: a
 * general payment now also retires the per-row buttons it pays for. An
 * overpayment clamps at zero instead of flipping an expense negative.
 */
export function expenseOutstandingMap(
  expenses: PairwiseExpense[],
  settlements: SettlementWithExpense[],
  fromId: string,
): Map<string, number> {
  const payers = new Set<string>()
  for (const expense of expenses) {
    for (const payer of expense.payers) payers.add(payer.memberId)
  }

  const map = new Map<string, number>()
  for (const payerId of payers) {
    if (payerId === fromId) continue
    for (const option of expenseDebtOptions(expenses, settlements, fromId, payerId)) {
      map.set(option.expenseId, (map.get(option.expenseId) ?? 0) + option.amountMinor)
    }
  }
  return map
}
