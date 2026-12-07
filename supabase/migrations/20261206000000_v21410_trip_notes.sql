-- ══════════════════════════════════════════════════════════════════════
-- Pasyal — v2-14-10: trip notes (owner pass)
--
-- Owner-reported request (2026-12-06), from real usage: the Members tab
-- has nowhere to keep a shared note ("I want to add a card for 'Notes'
-- for additional Notes CRUD and list for important notes on trip").
-- This migration adds the missing DATA: one trip_notes table.
--
-- Shape: every member of the trip can create, edit and delete notes;
-- a note can be flagged `important` so the client can pin it in a
-- dedicated "Important" list. Notes carry the author (created_by →
-- profiles) for the "by <name>" indicator — the same UX language as
-- the itinerary's "edited by" (FR-ITN-06).
--
-- Security mirrors the M0/M1 pattern exactly (§9.3):
--   * RLS: members of the trip read/write (is_trip_member);
--   * archived trips are read-only (BR-03, trip_writable_guard_direct);
--   * grants carry their own explicit GRANT statements (the M6 hotfix
--     rule: no implicit platform grants — changelog 45329);
--   * anon gets nothing.
--
-- Realtime: trip_notes joins the supabase_realtime publication so a
-- note written by one member appears for the others without a refresh
-- (FR-TRIP-04 language, guarded by the same RLS).
--
-- Applied with the Supabase CLI only (SPEC §1.5): `supabase db push`.
-- ══════════════════════════════════════════════════════════════════════

-- 1. Table ────────────────────────────────────────────────────────────────

create table public.trip_notes (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid   not null references public.trips (id) on delete cascade,
  body       text   not null check (char_length(body) between 1 and 2000),
  important  boolean not null default false,
  created_by uuid   references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.trip_notes is
  'Shared trip notes with an important flag (v2-14-10). All members write; the client pins important notes.';
comment on column public.trip_notes.body is
  'Free text, 1–2000 chars after trim (validated client-side too).';
comment on column public.trip_notes.important is
  'True = pinned in the client''s "Important" list.';

-- Newest-last reading order per trip.
create index trip_notes_trip_idx on public.trip_notes (trip_id, created_at);

-- 2. updated_at stamp (the shared M0 trigger function) ───────────────────

create trigger trip_notes_set_updated_at
  before update on public.trip_notes
  for each row execute function public.set_updated_at();

-- 3. Archived trips are read-only (BR-03, M1 pattern) ────────────────────

create trigger trip_notes_archived_guard
  before insert or update or delete on public.trip_notes
  for each row execute function public.trip_writable_guard_direct();

-- 4. RLS (§9.3: members of the trip) ──────────────────────────────────────

alter table public.trip_notes enable row level security;

create policy "trip_notes_select_members"
  on public.trip_notes for select to authenticated
  using (public.is_trip_member(trip_notes.trip_id));

create policy "trip_notes_insert_members"
  on public.trip_notes for insert to authenticated
  with check (public.is_trip_member(trip_notes.trip_id));

create policy "trip_notes_update_members"
  on public.trip_notes for update to authenticated
  using (public.is_trip_member(trip_notes.trip_id))
  with check (public.is_trip_member(trip_notes.trip_id));

create policy "trip_notes_delete_members"
  on public.trip_notes for delete to authenticated
  using (public.is_trip_member(trip_notes.trip_id));

-- 5. Realtime publication (FR-TRIP-04 language, M3 pattern) ──────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'trip_notes'
    ) then
      alter publication supabase_realtime add table public.trip_notes;
    end if;
  end if;
end
$$;

-- 6. Grants — explicit per the M6 hotfix rule (no implicit platform grants;
--    RLS stays the row-level gate; anon has no signed-out data path) ─────

grant select, insert, update, delete on public.trip_notes to authenticated;
grant select, insert, update, delete on public.trip_notes to service_role;
revoke all on public.trip_notes from anon;
