-- ══════════════════════════════════════════════════════════════════════
-- Pasyal — v2-14-14: stamp trip_notes.created_by from the JWT
--
-- Owner-reported bug (2026-12-06, real usage): every note footer on the
-- Members tab read "Former member". Root cause: the v2-14-10 table was
-- created with a nullable created_by and NO default or trigger, and the
-- client inserts only (trip_id, body, important) — so created_by came
-- out NULL on every real note and the profiles embed always returned
-- empty. The client now sends the author with the insert (v2-14-14
-- useTripNotes), and this migration makes the server the source of
-- truth: a BEFORE INSERT trigger stamps created_by := auth.uid() — the
-- same pattern the itinerary's updated_by has used since M3
-- (FR-ITN-06) — so authorship can neither be omitted nor spoofed by a
-- client.
--
-- Rows written before this fix keep their NULL author (unknowable); the
-- footer keeps its "Former member" fallback for those and for accounts
-- deleted later (on delete set null).
--
-- Applied with the Supabase CLI only (SPEC §1.5): `supabase db push`.
-- ══════════════════════════════════════════════════════════════════════

-- 1. The stamping function (guarded like the itinerary's updated_by:
--    no JWT — the service path — leaves the column untouched) ──────────

create or replace function public.trip_notes_set_created_by()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

comment on function public.trip_notes_set_created_by() is
  'v2-14-14: a note''s author is the JWT caller, never client-supplied (mirrors itinerary_items_set_updated_by).';

-- 2. The trigger (idempotent — safe to re-run through the SQL editor) ─

drop trigger if exists trip_notes_set_created_by on public.trip_notes;
create trigger trip_notes_set_created_by
  before insert on public.trip_notes
  for each row execute function public.trip_notes_set_created_by();
