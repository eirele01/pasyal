<script setup lang="ts">
/**
 * Balances and settle-up (UI-09):
 *
 * FR-SET-01  total paid, total owed and net balance per member; the nets
 *            sum to exactly zero (§6.4)
 * FR-SET-02  the simplified settle-up list (§6.5 greedy, deterministic)
 * FR-SET-03  record a settlement between two members (RLS: involved or
 *            owner, §9.3) — v2-14-1: optionally linked to the expense it
 *            is for, plus a free-text note; v2-14-4: the purpose is a
 *            REQUIRED multi-select (one row per expense) whenever
 *            anything is outstanding between the pair; v2-14-7: ALWAYS
 *            required — see the v2-14-7 note below
 * FR-SET-04  the recipient (or owner) confirms; unconfirmed payments show
 *            "awaiting confirmation"
 * FR-SET-05  "All settled" when every net balance is zero
 * FR-SET-06  per-person drill-down: the expense lines behind the balance —
 *            v2-14-1: WHO the member owes and who owes THEM (pairwise),
 *            so the direction of every debt is explicit
 * FR-SET-07  share the settle-up list as text (share sheet → clipboard,
 *            EI-08 feature detection)
 * FR-SET-08  settlement amounts are positive integers (validated here and
 *            by the database check constraint)
 *
 * v2.11 (FR-PWA-03, owner-reported): balances gets the same offline
 * contract as every other tab. Successful loads are snapshotted; offline
 * (or a transport failure mid-load) restores the snapshot under the
 * amber "possibly outdated" banner instead of surfacing a raw
 * "TypeError: Failed to fetch"; with no snapshot the friendly
 * OFFLINE_NO_SNAPSHOT empty state shows. Recording / confirming /
 * deleting payments stays online-only by design (money writes are not
 * queued — FR-PWA-04 scope) and is refused with the shared
 * OFFLINE_BLOCKED_MESSAGE copy instead of a transport error.
 *
 * v2-14-1 (owner-reported confusions): the net list shows each member's
 * gross "owes X · gets back Y" instead of only a netted number; the
 * drill-down opens with a plain-language direction statement and a
 * who-owes-whom list; the record dialog can name the expense a payment
 * is for and carries a note.
 *
 * v2-14-3 (owner-reported): the Settle-up card is REMOVED — the owner
 * found two recording surfaces whose numbers disagreed, and the payments
 * it recorded (no expense link) never showed in the drill-down's
 * per-expense list. Recording now lives in exactly two linked places: the
 * Net balances modal's per-pair rows and the expenses list's per-expense
 * buttons, plus one generic "Record a payment" entry on the Payments card
 * (FR-SET-03 still needs an entry when no pairwise debt exists yet).
 * The per-expense views count GENERAL payments too now
 * (expenseDebtOptions attribution in the engine), so the row total, the
 * expense list and the record dialog can no longer disagree. Who may
 * record: the payer themselves or the trip owner (the owner's call) —
 * the From field is locked to the signed-in member for everyone else,
 * matching the DB insert policy minus the recipient path, which stays
 * confirm-only in the UI (FR-SET-04).
 *
 * v2-14-4 (owner-reported): a general settle-up ("nothing specific") left
 * the drill-down's expense list unsettled, and the purpose was optional.
 * It is now REQUIRED — a multi-select dropdown of what is still owed
 * between the picked From → To; the Amount field auto-totals the
 * selection and turns read-only, and the insert writes ONE row per
 * selected expense (each with its exact link and amount), so every
 * settled expense leaves the lists immediately. The pair-row Record
 * buttons preselect the whole pair. Only a pair with NOTHING outstanding
 * may record a general payment (FR-SET-03's advance-payment entry stays
 * reachable). The note field's placeholder became "Reference
 * Transaction".
 *
 * v2-14-7 (owner-reported bug): recording a payment with NOTHING selected
 * — the v2-14-4 escape hatch for a pair with nothing outstanding — was
 * the hole behind the owner's doubling loop. A general payment inserts
 * with no expense link; pairwiseDebts subtracts it from a cell that was
 * zero, so the pair FLIPS into a phantom reverse debt ("B owes A" from
 * nothing — the "new owns and owned record" the owner saw). Trying to
 * record that phantom away hits the same empty dropdown — "Nothing
 * outstanding — general payment" — and each "fix" mints the opposite
 * phantom, doubling the owes/owed gross. Fixes: (1) "What's it for?" is
 * now ALWAYS required — an empty submit is refused with an INLINE
 * validation message inside the dialog (the old actionError rendered
 * behind the modal overlay, where it was never seen — every dialog
 * validation message, including the v2-14-4 one, was invisible); (2) the
 * nothing-outstanding pair is refused too — there is no payment to
 * record there — so the general-payment entry is gone from this dialog
 * (FR-SET-03's advance-payment path is now an owner-directed spec
 * deviation; existing stray general payments can still be deleted via
 * the Payments history's delete action). The engine is untouched.
 *
 * v2-14-9 (owner-reported layout bug): the member drill-down modal
 * ("X's balance") needed a HORIZONTAL swipe on phones — the who-owes
 * rows and the expense lines sat in single-column `grid` stacks whose
 * implicit auto track sizes to the rows' MAX-CONTENT (the classic grid
 * blowout — grid items carry min-width:auto), so a long expense title
 * or a wide amount pushed the track to ~2× the sheet (measured: 682 px
 * in a 318 px sheet) and the Record buttons landed off-screen to the
 * right. Same defect, smaller, on the page behind (396 px on a 360 px
 * viewport). Every single-column grid on this page now declares
 * `grid-cols-1` (minmax(0,1fr)) so each track is exactly its container
 * and the rows' own min-w-0/truncate/shrink-0 rules do the fitting —
 * names wrap, titles ellipsize, amounts and Record buttons stay fully
 * visible, nothing scrolls sideways. Markup order is untouched; only
 * track sizing changes.
 */
import { minorToInputValue } from '~/lib/expenses'
import { formatMoneyMinor, initialOf } from '~/lib/trips'
import {
  OFFLINE_BLOCKED_MESSAGE,
  OFFLINE_NO_SNAPSHOT,
  browserOffline,
  isNetworkError,
  readSnapshot,
  saveSnapshot,
  snapshotKey,
} from '~/lib/offline'
import {
  allSettled,
  memberPairwiseGross,
  pairwiseBetween,
  pairwiseDebts,
  pairwiseList,
  expenseDebtOptions,
  expensePairwiseBetween,
  type NetBalance,
  type PairwiseExpense,
} from '~/lib/settleup'
import type { ExpenseWithChildren, Settlement } from '~/types/database.types'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const supabase = useSupabase()
const user = useSupabaseUser()
const tripId = route.params.id as string

const {
  trip,
  members,
  membersCanonical,
  memberName,
  load,
  isOwner,
  isArchived,
  currencyExponent,
  isViewer,
} = useTripData(tripId)

useSeoMeta({ title: 'Balances' })

// ── Data ───────────────────────────────────────────────────────────────
interface BalanceRow {
  member_id: string
  display_name: string
  role: 'owner' | 'member' | 'guest'
  paid_minor: number
  owed_minor: number
  received_minor: number
  sent_minor: number
  net_minor: number
}

const balances = ref<BalanceRow[]>([])
const settlements = ref<Settlement[]>([])
const expenses = ref<ExpenseWithChildren[]>([])
const loading = ref(true)
const stale = ref(false)
const loadError = ref('')
const actionError = ref('')
const actionNotice = ref('')

/** The offline snapshot payload (v2.11): exactly what the screen renders. */
interface BalancesSnapshot {
  balances: BalanceRow[]
  settlements: Settlement[]
  expenses: ExpenseWithChildren[]
}

/**
 * FR-PWA-03 restore for balances (v2.11): the last successfully loaded
 * rows, marked stale so the banner can say "possibly outdated".
 */
function restoreBalancesSnapshot(): boolean {
  const snap = readSnapshot<BalancesSnapshot>(
    window.localStorage,
    snapshotKey('balances', tripId),
  )
  if (!snap) return false
  balances.value = snap.data.balances ?? []
  settlements.value = snap.data.settlements ?? []
  expenses.value = snap.data.expenses ?? []
  stale.value = true
  return true
}

async function loadAll() {
  // FR-PWA-03 fast path (v2.11): offline → skip the doomed requests
  // entirely (supabase-js would retry with backoff) and restore the
  // snapshot, exactly like the expenses / itinerary tabs.
  if (browserOffline()) {
    if (!restoreBalancesSnapshot()) loadError.value = OFFLINE_NO_SNAPSHOT
    loading.value = false
    return
  }

  const [balancesResult, settlementsResult, expensesResult] = await Promise.all([
    supabase.rpc('member_balances', { p_trip_id: tripId }),
    supabase
      .from('settlements')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: false }),
    supabase
      .from('expenses')
      .select('*, expense_payers(*), expense_splits(*)')
      .eq('trip_id', tripId)
      .is('deleted_at', null)
      .order('expense_date', { ascending: false }),
  ])

  // v2.11: a transport failure on ANY of the three loads (offline
  // transition mid-flight, lie-fi) falls back to the snapshot — the raw
  // "TypeError: Failed to fetch" never reaches the user.
  const transportError = [balancesResult.error, settlementsResult.error, expensesResult.error].find(
    (e) => e && isNetworkError(e.message),
  )
  if (transportError) {
    if (!restoreBalancesSnapshot()) loadError.value = OFFLINE_NO_SNAPSHOT
    loading.value = false
    return
  }

  if (balancesResult.error) {
    loadError.value = 'Could not load balances. Please try again.'
    loading.value = false
    return
  }

  balances.value = (balancesResult.data as BalanceRow[]) ?? []
  settlements.value = settlementsResult.data ?? []
  expenses.value = (expensesResult.data as ExpenseWithChildren[]) ?? []
  loadError.value = ''
  stale.value = false
  loading.value = false

  // FR-PWA-03 snapshot (v2.11): every successful load is persisted so the
  // next offline open renders instead of erroring.
  if (import.meta.client) {
    saveSnapshot(window.localStorage, snapshotKey('balances', tripId), {
      balances: balances.value,
      settlements: settlements.value,
      expenses: expenses.value,
    } as BalancesSnapshot, Date.now())
  }
}

/** Try-again entry (v2.11): re-run the load with the loading state back. */
async function retryLoad() {
  loading.value = true
  loadError.value = ''
  await loadAll()
}

onMounted(async () => {
  if (!trip.value) await load()
  await loadAll()
  prefillFromQueryExpense()
})

// v2.11: after the offline queue flushes (reconnect), synced expense
// writes change these numbers — reload like the expenses / summary tabs.
useQueueSynced(() => {
  loadAll()
})

useRealtimeTables(
  [
    { table: 'settlements', filter: `trip_id=eq.${tripId}` },
    { table: 'expenses', filter: `trip_id=eq.${tripId}` },
  ],
  () => {
    loadAll()
  },
)

// ── Derived (§6.4/§6.5 through the pure TS engine) ────────────────────
/** Nets in canonical stable order — the §6.5 tie-break order. */
const nets = computed<NetBalance[]>(() => {
  const map = new Map(balances.value.map((b) => [b.member_id, b.net_minor]))
  return membersCanonical.value.map((m) => ({ memberId: m.id, netMinor: map.get(m.id) ?? 0 }))
})

const settled = computed(() => allSettled(nets.value))

function money(minor: number): string {
  return formatMoneyMinor(minor, trip.value?.base_currency ?? 'PHP', currencyExponent.value)
}

// ── Pairwise who-owes-whom (v2-14-1) ──────────────────────────────────
const pairwiseExpenses = computed<PairwiseExpense[]>(() =>
  expenses.value.map((e) => ({
    id: e.id,
    payers: e.expense_payers.map((p) => ({ memberId: p.member_id, amountMinor: p.amount_minor })),
    splits: e.expense_splits.map((s) => ({ memberId: s.member_id, owedBaseMinor: s.owed_base_minor })),
  })),
)

const pairwiseSettlements = computed(() =>
  settlements.value.map((s) => ({
    fromMemberId: s.from_member_id,
    toMemberId: s.to_member_id,
    amountMinor: s.amount_base_minor,
    expenseId: s.expense_id,
  })),
)

const pairwise = computed(() => pairwiseDebts(pairwiseExpenses.value, pairwiseSettlements.value))

/** Gross anti-netting subtitle: what this member still owes / is still owed. */
function grossSubtitle(memberId: string): string {
  const gross = memberPairwiseGross(pairwise.value, memberId)
  const parts: string[] = []
  if (gross.owesMinor > 0) parts.push(`owes ${money(gross.owesMinor)}`)
  if (gross.owedMinor > 0) parts.push(`gets back ${money(gross.owedMinor)}`)
  return parts.join(' · ') || 'nothing owed either way'
}

function expenseTitle(expenseId: string): string {
  return expenses.value.find((e) => e.id === expenseId)?.title ?? 'an expense'
}

/** "for Tokyo hotel · GCash transfer" — the v2-14-1 settlement purpose. */
function settlementPurposeLabel(s: Settlement): string {
  const parts: string[] = []
  if (s.expense_id) parts.push(`for ${expenseTitle(s.expense_id)}`)
  if (s.note) parts.push(s.note)
  return parts.join(' · ')
}

// ── Record settlement (FR-SET-03 + v2-14-1 purpose) ───────────────────
const recordOpen = ref(false)
const recordFrom = ref('')
const recordTo = ref('')
const recordAmountInput = ref('')
/** v2-14-4: the purpose is a MULTI-select — every selected expense is
 * settled by its own settlement row, and the Amount field auto-totals
 * them. */
const recordExpenseIds = ref<string[]>([])
const recordNote = ref('')
const recording = ref(false)
/** v2-14-4: open/closed state of the "What's it for?" dropdown panel. */
const recordPickerOpen = ref(false)
/** v2-14-7: the dialog's OWN validation error — rendered INLINE inside the
 * dialog (the old writes went to the page-level actionError, which sits
 * BEHIND the modal overlay and was never visible while recording). */
const recordFormError = ref('')

// v2.11: the shared online/offline state — settle-up actions are
// online-only by design (atomic money writes, FR-PWA-04 scope note).
const online = useOnline()

function openRecord(
  fromMemberId?: string,
  toMemberId?: string,
  amountMinor?: number,
  expenseIds?: string[],
) {
  // Online-only action: refuse offline with the shared copy instead of
  // letting the form be filled and fail on submit (§10.2 — never silent).
  if (!online.value) {
    actionError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  recordFrom.value = fromMemberId ?? myMemberId.value ?? ''
  recordTo.value = toMemberId ?? ''
  recordAmountInput.value =
    amountMinor !== undefined ? minorToInputValue(amountMinor, currencyExponent.value) : ''
  // v2-14-4: opening from a pair row (From AND To given) preselects every
  // expense still owed between them — the amount totals automatically;
  // a caller may instead hand an exact selection (the expense page's
  // "Pay your share" prefill).
  recordExpenseIds.value =
    expenseIds ??
    (recordFrom.value && recordTo.value && recordFrom.value !== recordTo.value
      ? recordExpenseOptions.value.map((o) => o.value)
      : [])
  recordNote.value = ''
  recordPickerOpen.value = false
  recordFormError.value = ''
  recordOpen.value = true
}

const myMemberId = computed(
  () => members.value.find((m) => m.user_id === user.value?.id)?.id ?? '',
)

/** v2-14-3: the payer records their own payment — the From picker is
 * locked to the signed-in member for everyone but the trip owner. */
const recordFromOptions = computed(() =>
  isOwner.value
    ? membersCanonical.value
    : membersCanonical.value.filter((m) => m.id === myMemberId.value),
)

/** Per-expense "what's still owed for it" options for the picked From → To
 * — the multi-select's rows (v2-14-4; a single-select list since
 * v2-14-1). */
const recordExpenseOptions = computed(() => {
  if (!recordFrom.value || !recordTo.value || recordFrom.value === recordTo.value) return []
  return expenseDebtOptions(
    pairwiseExpenses.value,
    pairwiseSettlements.value,
    recordFrom.value,
    recordTo.value,
  ).map((option) => ({
    value: option.expenseId,
    amountMinor: option.amountMinor,
  }))
})

/** v2-14-4: the selected option rows, in the dropdown's display order. */
const selectedExpenseOptions = computed(() => {
  const ids = new Set(recordExpenseIds.value)
  return recordExpenseOptions.value.filter((o) => ids.has(o.value))
})

/** v2-14-4: the auto-total — what the Amount field shows while any expense
 * is selected. It IS the payment: one row per selected expense. */
const selectedTotalMinor = computed(() =>
  selectedExpenseOptions.value.reduce((acc, o) => acc + o.amountMinor, 0),
)

/** v2-14-4: what the closed dropdown says about the selection. */
const pickerTriggerLabel = computed(() => {
  const selected = selectedExpenseOptions.value
  if (!selected.length) {
    // v2-14-7: "general payment" is gone — an empty pair has nothing to
    // record (the old label advertised exactly the hole the owner fell
    // through).
    return recordExpenseOptions.value.length
      ? 'Select expenses…'
      : 'Nothing outstanding between them'
  }
  const first = selected[0]
  if (selected.length === 1 && first) {
    return `${expenseTitle(first.value)} — ${money(first.amountMinor)}`
  }
  return `${selected.length} expenses · ${money(selectedTotalMinor.value)}`
})

/** Total still owed between the picked From → To (after every payment). */
const recordTotal = computed(() => {
  if (!recordFrom.value || !recordTo.value || recordFrom.value === recordTo.value) return 0
  return pairwiseBetween(pairwise.value, recordFrom.value, recordTo.value)
})

// v2-14-4: with any expense selected the amount is the auto-total — the
// input mirrors it read-only, so deselecting updates it live.
watch(selectedTotalMinor, (total) => {
  if (recordExpenseIds.value.length) {
    recordAmountInput.value = minorToInputValue(total, currencyExponent.value)
  }
})

// Changing From/To drops selections that no longer apply to the new pair
// and clears the stale inline validation (v2-14-7) — the pair changed, so
// the old error no longer applies.
watch([recordFrom, recordTo], () => {
  const valid = new Set(recordExpenseOptions.value.map((o) => o.value))
  recordExpenseIds.value = recordExpenseIds.value.filter((id) => valid.has(id))
  recordFormError.value = ''
})

// v2-14-7: touching the selection also clears the inline validation — the
// user is answering the message.
watch(recordExpenseIds, () => {
  recordFormError.value = ''
})

// ── v2-14-4 multi-select dropdown plumbing ─────────────────────────────

function isExpenseSelected(expenseId: string): boolean {
  return recordExpenseIds.value.includes(expenseId)
}

function toggleExpense(expenseId: string) {
  recordExpenseIds.value = isExpenseSelected(expenseId)
    ? recordExpenseIds.value.filter((id) => id !== expenseId)
    : [...recordExpenseIds.value, expenseId]
}

function selectAllRecordExpenses() {
  recordExpenseIds.value = recordExpenseOptions.value.map((o) => o.value)
}

/** Escape closes the open dropdown only — the dialog itself stays. */
function onPickerEscape(event: KeyboardEvent) {
  if (!recordPickerOpen.value) return
  event.preventDefault()
  event.stopPropagation()
  recordPickerOpen.value = false
}

/** Click-away: any click outside the trigger/panel closes the dropdown. */
function onDocumentClickClosePicker(event: MouseEvent) {
  if (!recordPickerOpen.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-testid="expense-multi"], [data-testid="expense-multi-panel"]')) {
    return
  }
  recordPickerOpen.value = false
}

onMounted(() => document.addEventListener('click', onDocumentClickClosePicker))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClickClosePicker))


/**
 * PostgREST's raw PGRST204 ("Could not find the 'expense_id' column of
 * 'settlements' in the schema cache") tells the owner nothing. v2-14-2:
 * translate it into the actual fix — apply the v2-14-1 migration. Purpose-
 * linked payments (the only kind recordable since v2-14-7) need the two
 * new columns on the hosted database.
 */
function missingPurposeColumns(message: string): string | null {
  if (!/PGRST204|Could not find the '(expense_id|note)' column/.test(message)) return null
  return (
    'This database has not applied the v2-14-1 update yet (the settlement purpose columns), so a ' +
    'payment naming an expense cannot be saved. Apply ' +
    'supabase/migrations/20261204000000_v2141_settlement_purpose.sql (supabase db push), then record ' +
    'it again.'
  )
}

async function recordSettlement() {
  // v2-14-7: every validation message of THIS dialog renders INLINE inside
  // it (recordFormError) — the old writes went to the page-level actionError,
  // which sits behind the modal overlay and was never visible while the
  // dialog was open (the owner's report: "we need to have a form validation
  // in the modal"). Cleared on open and whenever the pair/selection moves.
  // v2.11: the connection can drop while the dialog is open — the same
  // offline copy instead of a raw transport error.
  if (!online.value) {
    recordFormError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  if (!recordFrom.value || !recordTo.value || recordFrom.value === recordTo.value) {
    recordFormError.value = 'Pick who paid and who received.'
    return
  }
  const selected = selectedExpenseOptions.value
  // v2-14-7 (owner report): "What's it for?" is REQUIRED — ALWAYS, no
  // escape hatch. The old v2-14-4 rule only demanded a selection while
  // the pair had something outstanding; a pair with NOTHING outstanding
  // still recorded an unlinked "general" payment, and that payment is
  // exactly the one that flipped the pair into a phantom reverse debt
  // (pairwiseDebts subtracts it from a zero cell) — the owner then tried
  // to record the phantom away, hit the same empty dropdown, and minted
  // the opposite phantom each time, doubling the owes/owed records.
  // An empty pair now has nothing to record at all.
  if (!selected.length) {
    recordFormError.value = recordExpenseOptions.value.length
      ? 'Pick at least one expense — a payment without one leaves the listed debts unsettled.'
      : 'Nothing is outstanding between them — there is no payment to record here.'
    return
  }
  // The amount IS the selection's auto-total (v2-14-4), applied per row
  // below — the manual-amount branch is gone with the general payment, no
  // path reaches it anymore.
  const note = recordNote.value.trim()
  if (note.length > 140) {
    recordFormError.value = 'Keep the note to 140 characters or fewer.'
    return
  }

  recording.value = true
  // v2-14-4: one INSERT, one row per selected expense — every row carries
  // its exact expense link and amount, so each settled expense leaves
  // the drill-down's list immediately. (The settlements table's single
  // expense_id column is what multi-select means here: several rows, not
  // several links on one row.)
  // v2-14-2: the purpose columns are only sent when actually set. The
  // previous insert always sent `expense_id: null` / `note: null`, so on
  // any database that hasn't applied the v2-14-1 migration yet PostgREST
  // rejected the WHOLE insert with a 400 "Could not find the 'expense_id'
  // column … schema cache" — even for a plain payment with no purpose at
  // all (the owner hit exactly that in real usage).
  // v2-14-7: with the selection always required, every row carries an
  // expense link — the no-purpose row variant is gone with the general
  // payment.
  const rows = selected.map((option) => ({
    trip_id: tripId,
    from_member_id: recordFrom.value,
    to_member_id: recordTo.value,
    amount_base_minor: option.amountMinor,
    expense_id: option.value,
    ...(note ? { note } : {}),
  }))
  const { error } = await supabase.from('settlements').insert(rows)
  recording.value = false

  if (error) {
    recordFormError.value = missingPurposeColumns(error.message) ?? error.message
    return
  }
  actionError.value = ''
  recordFormError.value = ''
  recordOpen.value = false
  recordPickerOpen.value = false
  actionNotice.value =
    selected.length > 1 ? `Payment recorded — ${selected.length} expenses settled.` : 'Payment recorded.'
  await loadAll()
}

// ── "Pay your share" hand-off from the expense detail page ─────────────
// /balances?expense=<id> opens the record dialog prefilled for that one
// expense (v2-14-1): pay only the specific expense, not the total.
function prefillFromQueryExpense() {
  const queryExpense = route.query.expense
  if (typeof queryExpense !== 'string' || !queryExpense) return
  const expense = pairwiseExpenses.value.find((e) => e.id === queryExpense)
  const from = myMemberId.value
  if (!expense || !from) return

  // The payer of that expense whom `from` owes the most.
  let to = ''
  let amountMinor = 0
  for (const payer of expense.payers) {
    if (payer.memberId === from) continue
    const cell = expensePairwiseBetween(expense, from, payer.memberId)
    if (cell > amountMinor) {
      amountMinor = cell
      to = payer.memberId
    }
  }
  if (!to) return

  // Never prefill more than what is still owed overall.
  const total = pairwiseBetween(pairwise.value, from, to)
  if (total > 0) amountMinor = Math.min(amountMinor, total)

  openRecord(from, to, amountMinor, [queryExpense])
}

// ── Confirm settlement (FR-SET-04) ─────────────────────────────────────
const confirming = ref('')

function canConfirm(s: Settlement): boolean {
  if (s.status !== 'recorded' || isArchived.value || isViewer.value) return false
  const iAmRecipient = members.value.find((m) => m.id === s.to_member_id)?.user_id === user.value?.id
  return iAmRecipient || isOwner.value
}

async function confirmSettlement(s: Settlement) {
  if (!online.value) {
    actionError.value = OFFLINE_BLOCKED_MESSAGE
    return
  }
  confirming.value = s.id
  const { error } = await supabase.rpc('confirm_settlement', { p_settlement_id: s.id })
  confirming.value = ''
  if (error) {
    actionError.value = error.message
    return
  }
  actionError.value = ''
  await loadAll()
}

// ── Delete settlement (payer or owner, §9.3) ───────────────────────────
const deleteTarget = ref<Settlement | null>(null)
const deletingSettlement = ref(false)

function canDelete(s: Settlement): boolean {
  if (isArchived.value || isViewer.value) return false
  const iAmPayer = members.value.find((m) => m.id === s.from_member_id)?.user_id === user.value?.id
  return iAmPayer || isOwner.value
}

async function deleteSettlement() {
  if (!deleteTarget.value) return
  if (!online.value) {
    actionError.value = OFFLINE_BLOCKED_MESSAGE
    deleteTarget.value = null
    return
  }
  deletingSettlement.value = true
  const { error } = await supabase.from('settlements').delete().eq('id', deleteTarget.value.id)
  deletingSettlement.value = false
  deleteTarget.value = null
  if (error) {
    actionError.value = error.message
    return
  }
  await loadAll()
}

// ── Who may record a payment (v2-14-3, owner-requested) ───────────────
// The payer records their own payment; the trip owner can record for
// anyone (the recipient's move stays confirming it, FR-SET-04). This is
// the UI half of the DB insert policy (payer, recipient or owner) — the
// dialog's From field and every Record button obey it, so a member can
// never build a payment the database would reject.
function canRecordFor(fromMemberId: string | undefined): boolean {
  if (!fromMemberId || isArchived.value || isViewer.value) return false
  return fromMemberId === myMemberId.value || isOwner.value
}

// ── Drill-down (FR-SET-06 + v2-14-1 who-owes-whom) ────────────────────
const drillTarget = ref<BalanceRow | null>(null)

interface PairRow {
  counterpartyId: string
  amountMinor: number
  expenses: { expenseId: string; amountMinor: number }[]
}

/** Who the drilled member OWES, largest first, with the expense breakdown. */
const drillOwesRows = computed<PairRow[]>(() => {
  const target = drillTarget.value
  if (!target) return []
  return pairwiseList(pairwise.value)
    .filter((debt) => debt.fromMemberId === target.member_id)
    .map((debt) => ({
      counterpartyId: debt.toMemberId,
      amountMinor: debt.amountMinor,
      expenses: expenseDebtOptions(
        pairwiseExpenses.value,
        pairwiseSettlements.value,
        target.member_id,
        debt.toMemberId,
      ),
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor)
})

/** Who OWES the drilled member, largest first, with the expense breakdown. */
const drillOwedRows = computed<PairRow[]>(() => {
  const target = drillTarget.value
  if (!target) return []
  return pairwiseList(pairwise.value)
    .filter((debt) => debt.toMemberId === target.member_id)
    .map((debt) => ({
      counterpartyId: debt.fromMemberId,
      amountMinor: debt.amountMinor,
      expenses: expenseDebtOptions(
        pairwiseExpenses.value,
        pairwiseSettlements.value,
        debt.fromMemberId,
        target.member_id,
      ),
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor)
})

/** Plain-language direction statement — the anti-confusion headline. */
const drillStatement = computed(() => {
  const target = drillTarget.value
  if (!target) return ''
  if (target.net_minor > 0) return `${target.display_name} is owed ${money(target.net_minor)}`
  if (target.net_minor < 0) return `${target.display_name} owes ${money(-target.net_minor)}`
  return `${target.display_name} is settled up`
})

const drillStatementClass = computed(() => {
  const net = drillTarget.value?.net_minor ?? 0
  return net > 0
    ? 'text-emerald-700 dark:text-emerald-400'
    : net < 0
      ? 'text-destructive'
      : 'text-muted-foreground'
})

interface DrillLine {
  kind: 'paid' | 'owes' | 'sent' | 'received'
  label: string
  amountMinor: number
}

const drillLines = computed<DrillLine[]>(() => {
  if (!drillTarget.value) return []
  const memberId = drillTarget.value.member_id
  const lines: DrillLine[] = []

  for (const expense of expenses.value) {
    const paid = expense.expense_payers
      .filter((p) => p.member_id === memberId)
      .reduce((acc, p) => acc + p.amount_minor, 0)
    if (paid > 0) {
      lines.push({ kind: 'paid', label: expense.title, amountMinor: paid })
    }
    const owed = expense.expense_splits
      .filter((s) => s.member_id === memberId)
      .reduce((acc, s) => acc + s.owed_base_minor, 0)
    if (owed > 0) {
      lines.push({ kind: 'owes', label: expense.title, amountMinor: owed })
    }
  }
  for (const s of settlements.value) {
    const purpose = settlementPurposeLabel(s)
    const suffix = purpose ? ` — ${purpose}` : ''
    if (s.from_member_id === memberId) {
      lines.push({
        kind: 'sent',
        label: `Paid ${memberName.value(s.to_member_id)}${suffix}`,
        amountMinor: s.amount_base_minor,
      })
    }
    if (s.to_member_id === memberId) {
      lines.push({
        kind: 'received',
        label: `Received from ${memberName.value(s.from_member_id)}${suffix}`,
        amountMinor: s.amount_base_minor,
      })
    }
  }
  return lines
})

/** Recompute the drill-down net from the lines — must equal net_minor. */
const drillNetCheck = computed(() => {
  if (!drillTarget.value) return 0
  return drillLines.value.reduce((acc, line) => {
    switch (line.kind) {
      case 'paid':
      case 'received':
        return acc + line.amountMinor
      default:
        return acc - line.amountMinor
    }
  }, 0)
})
</script>

<template>
  <div class="grid grid-cols-1 gap-4">
    <!-- v2-14-9: grid-cols-1 (minmax(0,1fr)) — the page-root grid's implicit
         auto track sized to its widest row's max-content (grid blowout),
         which pushed the whole page 36 px past a phone screen. -->
    <p v-if="actionError" class="text-destructive text-sm" role="alert">{{ actionError }}</p>
    <p v-if="actionNotice" class="text-primary text-sm" role="status">{{ actionNotice }}</p>

    <div v-if="loading" class="text-muted-foreground py-12 text-center text-sm">Loading balances…</div>

    <!-- Offline snapshot banner (FR-PWA-03: cached data is marked).
         Standalone — the snapshot content below must still render. -->
    <p
      v-if="stale && !loadError"
      class="rounded-xl border border-amber-300/80 bg-amber-50/85 px-4 py-3 text-sm text-amber-900 shadow-sm backdrop-blur-sm dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-200"
      role="status"
      data-testid="stale-banner"
    >
      You're offline — showing balances as you last viewed them (possibly outdated). Recording
      payments needs a connection.
    </p>

    <div v-if="loadError" class="grid gap-3 py-12 text-center">
      <p class="text-destructive text-sm" role="alert">{{ loadError }}</p>
      <div><Button variant="outline" @click="retryLoad">Try again</Button></div>
    </div>

    <template v-else>
      <!-- ── Summary & export entry (UI-15, M6) ────────────────────── -->
      <Button as-child variant="outline" class="w-full justify-between" data-testid="summary-link">
        <NuxtLink :to="`/trips/${tripId}/summary`" class="flex w-full items-center justify-between">
          <span>Trip summary, CSV export &amp; activity</span>
          <span aria-hidden="true">→</span>
        </NuxtLink>
      </Button>

      <!-- ── All settled (FR-SET-05) ────────────────────────────────── -->
      <div
        v-if="settled"
        class="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-4 py-5 text-center shadow-sm backdrop-blur-sm dark:border-emerald-900 dark:bg-emerald-950/40"
        role="status"
      >
        <p class="font-semibold text-emerald-700 dark:text-emerald-400">All settled</p>
        <p class="text-muted-foreground mt-1 text-sm">
          Every net balance is zero. Nothing left to pay.
        </p>
      </div>

      <!-- ── Net balances (FR-SET-01 + v2-14-1 gross) ───────────────── -->
      <Card data-tour="balances">
        <CardHeader>
          <CardTitle class="text-base">Net balances</CardTitle>
          <CardDescription>
            Each line shows what this member still owes and is still owed; the net of the
            two is the number on the right. Tap a member for who owes whom.
          </CardDescription>
        </CardHeader>
        <!-- v2-14-9: grid-cols-1 — grid-blowout guard (see the header note). -->
        <CardContent class="grid grid-cols-1 gap-2">
          <ul class="grid grid-cols-1 gap-2">
            <li v-for="balance in balances" :key="balance.member_id">
              <button
                type="button"
                class="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/45 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                @click="drillTarget = balance"
              >
                <span class="flex min-w-0 items-center gap-3">
                  <span
                    class="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                    aria-hidden="true"
                  >
                    {{ initialOf(balance.display_name) }}
                  </span>
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium">{{ balance.display_name }}</span>
                    <span class="text-muted-foreground block text-xs">
                      {{ grossSubtitle(balance.member_id) }}
                    </span>
                  </span>
                </span>
                <span
                  class="shrink-0 text-sm font-semibold tabular-nums"
                  :class="
                    balance.net_minor > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : balance.net_minor < 0
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                  "
                >
                  {{
                    balance.net_minor > 0
                      ? `+${money(balance.net_minor)}`
                      : balance.net_minor < 0
                        ? `−${money(-balance.net_minor)}`
                        : 'settled'
                  }}
                </span>
              </button>
            </li>
          </ul>
          <p class="text-muted-foreground text-xs">
            Everyone's debts and credits always match — they sum to zero.
          </p>
        </CardContent>
      </Card>

      <!-- ── Payments history (FR-SET-03/04 + v2-14-1 purpose) ─── -->
      <!-- v2-14-3: always rendered — with the Settle-up card gone this is
           the settlement hub, and the generic FR-SET-03 entry (a payment
           with no pairwise debt behind it yet) lives on its header. -->
      <Card>
        <CardHeader class="flex flex-row items-start justify-between space-y-0">
          <div class="grid gap-1.5">
            <CardTitle class="text-base">Payments</CardTitle>
            <CardDescription>Recorded facts, not payments made by the app (BR-04).</CardDescription>
          </div>
          <Button v-if="!isArchived && !isViewer" size="sm" @click="openRecord()">Record a payment</Button>
        </CardHeader>
        <!-- v2-14-9: grid-cols-1 — grid-blowout guard (see the header note). -->
        <CardContent class="grid grid-cols-1 gap-2">
          <template v-if="settlements.length">
            <div
              v-for="s in settlements"
              :key="s.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/45 px-4 py-3"
            >
              <div class="min-w-0">
                <p class="text-sm">
                  <span class="font-medium">{{ memberName(s.from_member_id) }}</span>
                  paid
                  <span class="font-medium">{{ memberName(s.to_member_id) }}</span>
                  <span class="ml-1 font-semibold tabular-nums">{{ money(s.amount_base_minor) }}</span>
                </p>
                <p class="text-muted-foreground mt-0.5 text-xs">
                  <template v-if="s.status === 'confirmed'">Confirmed</template>
                  <template v-else>Recorded — awaiting confirmation</template>
                  <template v-if="settlementPurposeLabel(s)"> · {{ settlementPurposeLabel(s) }}</template>
                </p>
              </div>
              <div class="flex shrink-0 gap-2">
                <Button
                  v-if="canConfirm(s)"
                  size="sm"
                  variant="outline"
                  :disabled="confirming === s.id"
                  @click="confirmSettlement(s)"
                >
                  {{ confirming === s.id ? 'Confirming…' : 'Confirm received' }}
                </Button>
                <Button
                  v-if="canDelete(s)"
                  size="sm"
                  variant="ghost"
                  class="text-muted-foreground"
                  @click="deleteTarget = s"
                >
                  Delete
                </Button>
              </div>
            </div>
          </template>
          <p v-else class="text-muted-foreground py-4 text-center text-sm">
            No payments recorded yet.
          </p>
        </CardContent>
      </Card>
    </template>

    <!-- ── Record payment dialog (FR-SET-03 + v2-14-1 purpose) ─────── -->
    <Dialog v-model:open="recordOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payment</DialogTitle>
          <DialogDescription>
            Mark money that actually changed hands. Say what it's for so the trip remembers;
            the recipient can confirm it afterwards.
          </DialogDescription>
        </DialogHeader>
        <form class="grid grid-cols-1 gap-4" @submit.prevent="recordSettlement">
          <div class="grid grid-cols-2 gap-4">
            <div class="grid grid-cols-1 gap-2">
              <Label for="settlement-from">From</Label>
              <!-- v2-14-3: locked to the signed-in member for everyone but
                   the trip owner, who can record a payment for anyone. -->
              <select
                id="settlement-from"
                v-model="recordFrom"
                class="field h-9 px-3"
                :disabled="!isOwner"
              >
                <option v-for="m in recordFromOptions" :key="m.id" :value="m.id">
                  {{ m.display_name }}
                </option>
              </select>
            </div>
            <div class="grid grid-cols-1 gap-2">
              <Label for="settlement-to">To</Label>
              <select
                id="settlement-to"
                v-model="recordTo"
                class="field h-9 px-3"
              >
                <!-- v2-13: visible placeholder instead of a blank box when
                     the dialog opens generically (suggested payments prefill
                     both fields; the submit guard still blocks empties). -->
                <option value="" disabled>Select member</option>
                <option v-for="m in membersCanonical" :key="m.id" :value="m.id">
                  {{ m.display_name }}
                </option>
              </select>
            </div>
          </div>
          <p v-if="!isOwner" class="text-muted-foreground text-xs">
            You are recording your own payment — the trip owner can record one for anyone.
          </p>
          <div class="grid grid-cols-1 gap-2">
            <Label for="settlement-amount">Amount</Label>
            <Input
              id="settlement-amount"
              v-model="recordAmountInput"
              inputmode="decimal"
              :readonly="selectedExpenseOptions.length > 0"
              :placeholder="selectedExpenseOptions.length ? '' : '0.00'"
              :required="!selectedExpenseOptions.length"
            />
            <p v-if="selectedExpenseOptions.length" class="text-muted-foreground text-xs">
              Auto-totalled from the selected expenses — deselect any to lower it.
            </p>
          </div>
          <!-- v2-14-4: the purpose is REQUIRED and a multi-select dropdown
               (owner-requested): a general settle-up left the drill-down's
               expense list unsettled. The Amount field totals the selection. -->
          <div class="grid gap-2" @keydown.escape="onPickerEscape">
            <Label for="settlement-expense">What's it for?</Label>
            <div class="relative">
              <button
                id="settlement-expense"
                type="button"
                data-testid="expense-multi"
                class="field flex h-9 w-full items-center justify-between gap-2 px-3 text-left"
                :class="selectedExpenseOptions.length ? 'text-foreground' : 'text-muted-foreground'"
                :aria-expanded="recordPickerOpen"
                aria-haspopup="listbox"
                @click="recordPickerOpen = !recordPickerOpen"
              >
                <span class="truncate text-sm">{{ pickerTriggerLabel }}</span>
                <span class="shrink-0 text-xs" aria-hidden="true">▾</span>
              </button>
              <div
                v-if="recordPickerOpen"
                class="absolute z-50 mt-1 grid w-full grid-cols-1 gap-1 rounded-xl border border-border bg-popover p-2 shadow-lg"
                role="listbox"
                aria-multiselectable="true"
                data-testid="expense-multi-panel"
              >
                <div
                  v-if="recordExpenseOptions.length"
                  class="flex items-center justify-between gap-2 px-1 pb-1"
                >
                  <button
                    type="button"
                    class="text-primary text-xs font-medium"
                    data-testid="expense-multi-all"
                    @click="selectAllRecordExpenses"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    class="text-muted-foreground text-xs"
                    @click="recordExpenseIds = []"
                  >
                    Clear
                  </button>
                </div>
                <ul class="grid max-h-56 grid-cols-1 gap-0.5 overflow-y-auto">
                  <li v-for="option in recordExpenseOptions" :key="option.value">
                    <button
                      type="button"
                      role="option"
                      :aria-selected="isExpenseSelected(option.value)"
                      class="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted/60"
                      :class="isExpenseSelected(option.value) && 'bg-muted/50'"
                      data-testid="expense-multi-option"
                      @click="toggleExpense(option.value)"
                    >
                      <span
                        class="border-input bg-background flex size-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold"
                        :class="isExpenseSelected(option.value) && 'bg-primary border-primary text-primary-foreground'"
                        aria-hidden="true"
                      >
                        {{ isExpenseSelected(option.value) ? '✓' : '' }}
                      </span>
                      <span class="min-w-0 flex-1 truncate">{{ expenseTitle(option.value) }}</span>
                      <span class="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {{ money(option.amountMinor) }}
                      </span>
                    </button>
                  </li>
                </ul>
                <p v-if="!recordExpenseOptions.length" class="text-muted-foreground px-2 py-2 text-xs">
                  Nothing is outstanding between them — there is no payment to record here.
                </p>
              </div>
            </div>
            <p v-if="recordExpenseOptions.length" class="text-muted-foreground text-xs">
              Pick one or more expenses — the amount totals them automatically.
            </p>
            <!-- v2-14-7: the dialog's OWN validation error, INLINE under the
                 field it validates (the old actionError rendered behind
                 the modal overlay — never seen). -->
            <p
              v-if="recordFormError"
              data-testid="record-error"
              class="text-destructive text-sm"
              role="alert"
            >
              {{ recordFormError }}
            </p>
          </div>
          <div class="grid grid-cols-1 gap-2">
            <Label for="settlement-note">Note (optional)</Label>
            <Input
              id="settlement-note"
              v-model="recordNote"
              maxlength="140"
              placeholder="Reference Transaction"
            />
          </div>
          <p v-if="recordTotal > 0" class="text-muted-foreground text-xs">
            {{ memberName(recordFrom) }} owes {{ memberName(recordTo) }} {{ money(recordTotal) }} in
            total right now.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" @click="recordOpen = false">Cancel</Button>
            <Button type="submit" :disabled="recording">
              {{ recording ? 'Recording…' : 'Record payment' }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <!-- ── Delete settlement confirmation ────────────────────────────── -->
    <Dialog :open="deleteTarget !== null" @update:open="(v) => !v && (deleteTarget = null)">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this payment record?</DialogTitle>
          <DialogDescription>
            {{ deleteTarget ? `${memberName(deleteTarget.from_member_id)} paid ${memberName(deleteTarget.to_member_id)} ${money(deleteTarget.amount_base_minor)}.` : '' }}
            Deleting it restores the balances that existed before the payment was recorded.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="deleteTarget = null">Keep it</Button>
          <Button variant="destructive" :disabled="deletingSettlement" @click="deleteSettlement">
            {{ deletingSettlement ? 'Deleting…' : 'Delete record' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- ── Drill-down dialog (FR-SET-06 + v2-14-1 who owes whom) ────── -->
    <Dialog :open="drillTarget !== null" @update:open="(v) => !v && (drillTarget = null)">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{{ drillTarget?.display_name }}'s balance</DialogTitle>
          <DialogDescription>
            Who owes whom — plus every expense and payment behind the number.
          </DialogDescription>
        </DialogHeader>

        <p class="text-sm font-semibold" :class="drillStatementClass">{{ drillStatement }}</p>

        <!-- v2-14-9: grid-cols-1 on every one of this modal's single-column
             grids — the drill body's implicit auto track (and the nested
             lists') sized to the rows' max-content, so long expense titles
             pushed the sheet's content to ~2× its width and the Record
             buttons off-screen (measured 682 px in a 318 px sheet). With
             constrained tracks the rows' own min-w-0/truncate/shrink-0 do
             the fitting — nothing scrolls sideways. -->
        <div class="grid max-h-96 grid-cols-1 gap-4 overflow-y-auto">
          <!-- Who the member owes -->
          <div>
            <h3 class="text-destructive text-xs font-semibold uppercase tracking-wide">
              Who {{ drillTarget?.display_name }} owes
            </h3>
            <p v-if="!drillOwesRows.length" class="text-muted-foreground mt-1 text-sm">
              Nobody — nothing to pay.
            </p>
            <ul v-else class="mt-1 grid grid-cols-1 gap-1.5">
              <li
                v-for="row in drillOwesRows"
                :key="row.counterpartyId"
                class="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/45 px-3 py-2"
              >
                <div class="min-w-0">
                  <p class="text-sm">
                    <span class="font-medium">{{ memberName(row.counterpartyId) }}</span>
                    <span class="text-destructive ml-1 font-semibold tabular-nums">
                      {{ money(row.amountMinor) }}
                    </span>
                  </p>
                  <!-- v2-14-2 (owner): one expense per line — the old single
                       joined line overflowed and truncated in the narrow
                       modal, making the breakdown unreadable. -->
                  <ul v-if="row.expenses.length" class="text-muted-foreground mt-0.5 grid grid-cols-1 gap-0.5 text-xs">
                    <li
                      v-for="o in row.expenses"
                      :key="o.expenseId"
                      class="flex items-baseline justify-between gap-3"
                    >
                      <span class="min-w-0 truncate">{{ expenseTitle(o.expenseId) }}</span>
                      <span class="shrink-0 tabular-nums">{{ money(o.amountMinor) }}</span>
                    </li>
                  </ul>
                </div>
                <Button
                  v-if="canRecordFor(drillTarget?.member_id)"
                  size="sm"
                  variant="outline"
                  class="shrink-0"
                  @click="openRecord(drillTarget?.member_id, row.counterpartyId, row.amountMinor)"
                >
                  Record
                </Button>
              </li>
            </ul>
          </div>

          <!-- Who owes the member -->
          <div>
            <h3 class="text-emerald-700 text-xs font-semibold uppercase tracking-wide dark:text-emerald-400">
              Who owes {{ drillTarget?.display_name }}
            </h3>
            <p v-if="!drillOwedRows.length" class="text-muted-foreground mt-1 text-sm">
              Nobody owes them anything.
            </p>
            <ul v-else class="mt-1 grid grid-cols-1 gap-1.5">
              <li
                v-for="row in drillOwedRows"
                :key="row.counterpartyId"
                class="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/45 px-3 py-2"
              >
                <div class="min-w-0">
                  <p class="text-sm">
                    <span class="font-medium">{{ memberName(row.counterpartyId) }}</span>
                    owes
                    <span class="ml-1 font-semibold tabular-nums">{{ money(row.amountMinor) }}</span>
                  </p>
                  <ul v-if="row.expenses.length" class="text-muted-foreground mt-0.5 grid grid-cols-1 gap-0.5 text-xs">
                    <li
                      v-for="o in row.expenses"
                      :key="o.expenseId"
                      class="flex items-baseline justify-between gap-3"
                    >
                      <span class="min-w-0 truncate">{{ expenseTitle(o.expenseId) }}</span>
                      <span class="shrink-0 tabular-nums">{{ money(o.amountMinor) }}</span>
                    </li>
                  </ul>
                </div>
                <Button
                  v-if="canRecordFor(row.counterpartyId)"
                  size="sm"
                  variant="outline"
                  class="shrink-0"
                  @click="openRecord(row.counterpartyId, drillTarget?.member_id, row.amountMinor)"
                >
                  Record
                </Button>
              </li>
            </ul>
          </div>

          <!-- Every line behind the number -->
          <div>
            <h3 class="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
              Every expense and payment
            </h3>
            <div class="mt-1 grid grid-cols-1 gap-1 text-sm">
              <p v-if="!drillLines.length" class="text-muted-foreground py-2 text-center">
                No expenses or payments yet.
              </p>
              <div
                v-for="(line, index) in drillLines"
                :key="index"
                class="flex items-center justify-between gap-3 border-b py-1.5 last:border-0"
              >
                <span class="min-w-0 truncate">
                  <span
                    class="mr-2 inline-block w-16 shrink-0 text-xs font-medium uppercase tracking-wide"
                    :class="line.kind === 'paid' || line.kind === 'received' ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive'"
                  >
                    {{ line.kind }}
                  </span>
                  {{ line.label }}
                </span>
                <span
                  class="shrink-0 font-medium tabular-nums"
                  :class="line.kind === 'paid' || line.kind === 'received' ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive'"
                >
                  {{ line.kind === 'paid' || line.kind === 'received' ? '+' : '−' }}{{ money(line.amountMinor) }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between border-t pt-3 text-sm font-semibold">
          <span>Net</span>
          <span class="tabular-nums">{{ money(drillNetCheck) }}</span>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
