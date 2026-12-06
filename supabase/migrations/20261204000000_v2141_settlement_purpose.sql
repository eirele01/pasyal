-- ══════════════════════════════════════════════════════════════════════
-- Pasyal — v2-14-1: settlement purpose + pairwise balances UX (owner pass)
--
-- Owner-reported issues (2026-12-04), from real usage:
--   1. A recorded payment carries no indication of what it was for —
--      "I want to pay only a specific expense, not the total expenses".
--   2. The member-balance drill-down never said who owes whom.
--   3. Netting hid pairwise debts (a positive balance silently absorbed a
--      new debt). The who-owes-whom views are computed client-side by
--      app/lib/settleup.ts; this migration adds the missing DATA: what a
--      payment is for.
--
-- Requirement refs: FR-SET-03 (record a settlement) gains an optional
-- expense link + free-text note; FR-SET-06 (per-person drill-down) can now
-- show "for <expense>" labels. The §6.4 net formula is untouched — the
-- expense link is pure metadata and never changes balance math.
--
-- Applied with the Supabase CLI only (SPEC §1.5): `supabase db push`.
-- ══════════════════════════════════════════════════════════════════════

-- 1. Columns ────────────────────────────────────────────────────────────

alter table public.settlements
  add column expense_id uuid references public.expenses (id) on delete set null,
  add column note text;

alter table public.settlements
  add constraint settlements_note_length
  check (char_length(coalesce(note, '')) <= 140);

-- Fast lookup of "payments recorded against this expense" (partial index:
-- historical rows have no link and stay out of it).
create index settlements_trip_expense_idx
  on public.settlements (trip_id, expense_id)
  where expense_id is not null;

comment on column public.settlements.expense_id is
  'Optional: the expense this payment settles a share of (v2-14-1). Metadata only — never changes the §6.4 balance math.';
comment on column public.settlements.note is
  'Optional free-text (max 140 chars), e.g. "GCash transfer".';

-- 2. Validation ──────────────────────────────────────────────────────────
-- settlements_validate_members runs BEFORE INSERT OR UPDATE (M2 §7);
-- redefining the function updates the existing trigger in place. New
-- guard: a linked expense must belong to the same trip and must not be
-- soft-deleted (BR-02).

create or replace function public.settlements_validate_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.trip_members m
    where m.id = new.from_member_id and m.trip_id = new.trip_id
  ) or not exists (
    select 1 from public.trip_members m
    where m.id = new.to_member_id and m.trip_id = new.trip_id
  ) then
    raise exception 'Both members of a settlement must belong to the same trip.';
  end if;

  if new.expense_id is not null and not exists (
    select 1 from public.expenses e
     where e.id = new.expense_id
       and e.trip_id = new.trip_id
       and e.deleted_at is null
  ) then
    raise exception 'A payment can only be linked to an expense of the same trip.';
  end if;

  return new;
end;
$$;

-- 3. Activity log ───────────────────────────────────────────────────────
-- settlements_log_change runs AFTER INSERT OR DELETE (M2 §7); redefining
-- the function updates the trigger. The summary now says what the payment
-- was for: "Ana paid Ben ₱200.00 (for Hotel · GCash transfer)".

create or replace function public.settlements_log_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip_id uuid := case when tg_op = 'DELETE' then old.trip_id else new.trip_id end;
  v_settlement_id uuid := case when tg_op = 'DELETE' then old.id else new.id end;
  v_from text;
  v_to text;
  v_amount bigint;
  v_currency char(3);
  v_actor uuid;
  v_purpose text;
begin
  select base_currency into v_currency from public.trips where id = v_trip_id;

  if tg_op = 'DELETE' then
    v_from := (select display_name from public.trip_members where id = old.from_member_id);
    v_to := (select display_name from public.trip_members where id = old.to_member_id);
    v_amount := old.amount_base_minor;
    v_purpose := nullif(concat_ws(' · ',
      (select 'for ' || e.title from public.expenses e where e.id = old.expense_id),
      old.note), '');
  else
    v_from := (select display_name from public.trip_members where id = new.from_member_id);
    v_to := (select display_name from public.trip_members where id = new.to_member_id);
    v_amount := new.amount_base_minor;
    v_purpose := nullif(concat_ws(' · ',
      (select 'for ' || e.title from public.expenses e where e.id = new.expense_id),
      new.note), '');
  end if;

  select id into v_actor
    from public.trip_members m
   where m.trip_id = v_trip_id and m.user_id = auth.uid()
   limit 1;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
  values (
    v_trip_id,
    v_actor,
    case when tg_op = 'DELETE' then 'settlement.deleted' else 'settlement.recorded' end,
    'settlement',
    v_settlement_id,
    case
      when tg_op = 'DELETE' then
        'Deleted a recorded payment: ' || v_from || ' → ' || v_to || ' ' ||
        public.format_minor(v_amount, v_currency) ||
        coalesce(' (' || v_purpose || ')', '')
      else
        v_from || ' paid ' || v_to || ' ' ||
        public.format_minor(v_amount, v_currency) ||
        coalesce(' (' || v_purpose || ')', '')
    end
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- 4. Grants unchanged: the M6 grants are table-level, so the new columns
--    are already covered. No RLS policy changes either — reads stay
--    members-only and writes keep flowing through the insert policy +
--    confirm_settlement (M2 §8).
