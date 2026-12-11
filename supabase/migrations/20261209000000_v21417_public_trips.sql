-- ══════════════════════════════════════════════════════════════════════
-- Pasyal — v2-14-17: Public Trips (Public-Trips-Implementation-Plan
-- Revision 3, owner-approved 2026-12-09)
--
-- Publish, discover, join (follower / full-edit), approval queue and the
-- per-section privacy wall. One migration, applied with the Supabase CLI
-- only (SPEC §1.5): `supabase db push`. Stacks on the still-pending
-- v2-14-10 trip_notes migration — the owner pushes both together.
--
-- Shape (plan §2/§3):
--   * trips gains 8 public-settings columns (is_public, join mode,
--     joiner role, capacity, four section toggles — all OFF by default);
--   * trip_followers (the 15th public table): followers + the approval
--     queue. JOINED followers + via_public members share one capacity
--     counter enforced by a trigger with a row-level lock;
--   * trip_members gains via_public (editor joiners become real members —
--     the money path and location channels keep working with zero policy
--     changes);
--   * the privacy wall: one status-gated disjunct appended to each
--     section's SELECT policy (trips itself gets NO public read — the
--     header comes from a curated RPC);
--   * invite_code hardening: column-level revoke + owner-only RPC
--     (closes the follower self-upgrade bypass; star-selects on trips
--     fail afterwards BY DESIGN — the app reads explicit columns);
--   * 12 RPCs, all SECURITY DEFINER to authenticated;
--   * realtime publication for trip_followers (owner's pending badge);
--   * explicit D24 Data-API grants.
-- ══════════════════════════════════════════════════════════════════════

-- ──────────────────────────────────────────────────────────────────────
-- 1. trips — public-settings columns (plan §2.1)
-- ──────────────────────────────────────────────────────────────────────

alter table public.trips
  add is_public              boolean not null default false,
  add public_join_mode       text    not null default 'open'
      check (public_join_mode in ('open','approval')),
  add public_joiner_role     text    not null default 'follower'
      check (public_joiner_role in ('follower','editor')),
  add public_max_joiners    integer
      check (public_max_joiners is null or public_max_joiners between 1 and 10000),
  add public_show_itinerary  boolean not null default false,
  add public_show_members     boolean not null default false,
  add public_show_expenses    boolean not null default false,
  add public_show_location    boolean not null default false;

comment on column public.trips.is_public            is 'v2-14-17: listed on Explore and joinable when true (active trips only).';
comment on column public.trips.public_join_mode     is 'open = instant join; approval = owner-moderated requests.';
comment on column public.trips.public_joiner_role   is 'What a stranger becomes on join: follower (view-only) or editor (full member via_public).';
comment on column public.trips.public_max_joiners   is 'Public capacity: joined followers + via_public members (null = unlimited).';
comment on column public.trips.public_show_itinerary is 'Follower/visitor may read itinerary data (all OFF by default).';
comment on column public.trips.public_show_members   is 'Follower/visitor may read the member list.';
comment on column public.trips.public_show_expenses  is 'Follower/visitor may read expenses, payers, splits, settlements and balances.';
comment on column public.trips.public_show_location  is 'Follower/visitor may read shared locations (read-only; broadcast send stays member-only).';

-- Explore listing index: active + public, newest first.
create index trips_public_active_idx
  on public.trips (created_at desc)
  where is_public and status = 'active';

-- ──────────────────────────────────────────────────────────────────────
-- 2. trip_members.via_public (plan §2.2)
-- ──────────────────────────────────────────────────────────────────────

alter table public.trip_members
  add via_public boolean not null default false;

comment on column public.trip_members.via_public is
  'True = joined through Explore (editor mode). Only these members can be demoted back to follower; invited members use remove-member.';

-- ──────────────────────────────────────────────────────────────────────
-- 3. trip_followers — the 15th public table (plan §2.2)
-- ──────────────────────────────────────────────────────────────────────

create table public.trip_followers (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid   not null references public.trips (id) on delete cascade,
  user_id      uuid   not null references public.profiles (id) on delete cascade,
  status       text   not null default 'pending' check (status in ('pending','joined')),
  requested_at timestamptz not null default now(),
  joined_at    timestamptz,
  unique (trip_id, user_id)
);

comment on table public.trip_followers is
  'Public-trip audience: joined followers (read access per the owner''s section toggles) and the pending approval queue. All writes are RPC-only.';

create index trip_followers_trip_idx on public.trip_followers (trip_id, status);
create index trip_followers_user_idx on public.trip_followers (user_id);

-- updated_at stamp (shared M0 trigger).
create trigger trip_followers_set_updated_at
  before update on public.trip_followers
  for each row execute function public.set_updated_at();

-- BR-03: archived trips are read-only (shared guard).
create trigger trip_followers_archived_guard
  before insert or update or delete on public.trip_followers
  for each row execute function public.trip_writable_guard_direct();

-- ──────────────────────────────────────────────────────────────────────
-- 4. is_trip_follower — the RLS helper every wall clause uses
--    (the is_trip_member pattern: security definer, stable, one arg)
-- ──────────────────────────────────────────────────────────────────────

create or replace function public.is_trip_follower(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.trip_followers f
    where f.trip_id = p_trip_id
      and f.user_id = auth.uid()
      and f.status = 'joined'
  );
$$;

-- Pending requesters deliberately do NOT count: they have no access.

-- ──────────────────────────────────────────────────────────────────────
-- 4b. The wall helper. ONE definer function every policy calls, because a
--     plain `select 1 from trips` inside a policy is itself RLS-filtered
--     for the caller (the init migration's recursion warning) — a
--     non-member would see zero trips rows and the wall would silently
--     fail. As SECURITY DEFINER it reads trips with the owner's
--     privileges: status gate + (public OR joined follower) + the
--     section toggle, in one place.
-- ──────────────────────────────────────────────────────────────────────

create or replace function public.trip_public_section_visible(
  p_trip_id uuid,
  p_section text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select t.status = 'active'
         and (t.is_public or public.is_trip_follower(p_trip_id))
         and case p_section
               when 'itinerary' then t.public_show_itinerary
               when 'members'    then t.public_show_members
               when 'expenses'   then t.public_show_expenses
               when 'location'   then t.public_show_location
               else false
             end
        from public.trips t
       where t.id = p_trip_id
    ),
    false
  );
$$;

-- member_locations wall: the sharing sub-check must not be RLS-gated for
-- the follower (it reads the MEMBER row, and members may be hidden).
create or replace function public.member_sharing_enabled(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select tm.sharing_enabled from public.trip_members tm where tm.id = p_member_id),
    false
  );
$$;

-- realtime.messages location-channel read: resolves the topic to the trip
-- with the owner's privileges (same wall, live stream).
create or replace function public.location_channel_publicly_readable()
returns boolean
language sql
stable
security definer
set search_path = public, realtime
as $$
  select exists (
    select 1
      from public.trips t
     where 'location-' || t.id::text = realtime.topic()
       and t.status = 'active'
       and (t.is_public or public.is_trip_follower(t.id))
       and t.public_show_location
  );
$$;

-- All three are called from policy expressions for authenticated callers
-- (the is_trip_member grant pattern from the M6 hotfix).
grant execute on function public.trip_public_section_visible(uuid, text) to authenticated;
grant execute on function public.member_sharing_enabled(uuid) to authenticated;
grant execute on function public.location_channel_publicly_readable() to authenticated;

-- ──────────────────────────────────────────────────────────────────────
-- 5. Capacity + unpublish triggers (plan §2.2)
-- ──────────────────────────────────────────────────────────────────────

-- Public capacity: joined followers + via_public members, one combined
-- counter. The trips row is locked FOR UPDATE so concurrent last-slot
-- joins serialize (one succeeds, the other gets the typed error). The
-- same lock inside the RPCs makes their pre-checks race-free.
create or replace function public.trip_followers_enforce_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cap        integer;
  v_joiners    int;
begin
  -- Only rows that occupy a slot matter: pending requests are free.
  if (tg_op = 'INSERT' and new.status <> 'joined')
     or (tg_op = 'UPDATE' and new.status = 'pending') then
    return new;
  end if;

  select t.public_max_joiners into v_cap
    from public.trips t
   where t.id = new.trip_id
   for update of t;

  if v_cap is null then
    return new;  -- unlimited
  end if;

  select count(*) into v_joiners
    from public.trip_followers f
   where f.trip_id = new.trip_id
     and f.status = 'joined';

  select v_joiners + (
    select count(*) from public.trip_members m
     where m.trip_id = new.trip_id and m.via_public
  ) into v_joiners;

  if v_joiners > v_cap then
    raise exception 'This public trip is full: % joiners is the maximum.', v_cap;
  end if;

  return new;
end;
$$;

create trigger trip_followers_enforce_cap
  before insert or update on public.trip_followers
  for each row execute function public.trip_followers_enforce_cap();

-- Unpublishing (is_public -> false): pending requests are dropped;
-- joined followers keep their access (the wall checks the follower row,
-- not is_public); editor-joiners are members and unaffected.
create or replace function public.trips_unpublish_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_public = false and old.is_public = true then
    delete from public.trip_followers
     where trip_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger trips_unpublish_cleanup
  before update on public.trips
  for each row execute function public.trips_unpublish_cleanup();

-- ──────────────────────────────────────────────────────────────────────
-- 6. The privacy wall — one status-gated disjunct per SELECT policy
--    (plan §3). Every clause requires: active trip, public OR joined
--    follower, and the owner's toggle for that section.
-- ──────────────────────────────────────────────────────────────────────

-- 6.1 trip_members (public_show_members)
drop policy if exists "trip_members_select_same_trip" on public.trip_members;
create policy "trip_members_select_same_trip"
  on public.trip_members for select to authenticated
  using (
    public.is_trip_member(trip_members.trip_id)
    or public.trip_public_section_visible(trip_members.trip_id, 'members')
  );

-- 6.2 expenses (public_show_expenses)
drop policy if exists "expenses_select_members" on public.expenses;
create policy "expenses_select_members"
  on public.expenses for select to authenticated
  using (
    public.is_trip_member(expenses.trip_id)
    or public.trip_public_section_visible(expenses.trip_id, 'expenses')
  );

-- 6.3 expense_payers (reaches the trip through the expense)
drop policy if exists "expense_payers_select_members" on public.expense_payers;
create policy "expense_payers_select_members"
  on public.expense_payers for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and (
          public.is_trip_member(e.trip_id)
          or public.trip_public_section_visible(e.trip_id, 'expenses')
        )
    )
  );

-- 6.4 expense_splits
drop policy if exists "expense_splits_select_members" on public.expense_splits;
create policy "expense_splits_select_members"
  on public.expense_splits for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and (
          public.is_trip_member(e.trip_id)
          or public.trip_public_section_visible(e.trip_id, 'expenses')
        )
    )
  );

-- 6.5 settlements
drop policy if exists "settlements_select_members" on public.settlements;
create policy "settlements_select_members"
  on public.settlements for select to authenticated
  using (
    public.is_trip_member(settlements.trip_id)
    or public.trip_public_section_visible(settlements.trip_id, 'expenses')
  );

-- 6.6 itinerary_days (public_show_itinerary)
drop policy if exists "itinerary_days_select_members" on public.itinerary_days;
create policy "itinerary_days_select_members"
  on public.itinerary_days for select to authenticated
  using (
    public.is_trip_member(itinerary_days.trip_id)
    or public.trip_public_section_visible(itinerary_days.trip_id, 'itinerary')
  );

-- 6.7 itinerary_items
drop policy if exists "itinerary_items_select_members" on public.itinerary_items;
create policy "itinerary_items_select_members"
  on public.itinerary_items for select to authenticated
  using (
    public.is_trip_member(itinerary_items.trip_id)
    or public.trip_public_section_visible(itinerary_items.trip_id, 'itinerary')
  );

-- 6.8 member_locations (public_show_location, read only; the sharing
--     sub-check runs as definer so a follower only ever sees members
--     who actually share, even when the Members toggle is OFF)
drop policy if exists "member_locations_select_sharing" on public.member_locations;
create policy "member_locations_select_sharing"
  on public.member_locations for select to authenticated
  using (
    (
      public.is_trip_member(member_locations.trip_id)
      and exists (
        select 1 from public.trip_members tm
        where tm.id = member_locations.member_id
          and tm.trip_id = member_locations.trip_id
          and tm.sharing_enabled
      )
    )
    or (
      public.trip_public_section_visible(member_locations.trip_id, 'location')
      and public.member_sharing_enabled(member_locations.member_id)
    )
  );

-- 6.9 realtime.messages location channel read (same wall for the live
--     stream; broadcast SEND stays member-only — write policy untouched)
drop policy if exists "location_channel_members_read" on realtime.messages;
create policy "location_channel_members_read"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and (
      exists (
        select 1
          from public.trip_members tm
         where tm.user_id = (select auth.uid())
           and 'location-' || tm.trip_id::text = (select realtime.topic())
      )
      or public.location_channel_publicly_readable()
    )
  );

-- trip_notes and activity_log stay members-only, untouched (plan §3).
-- trips gets NO public read policy — deliberately (see §8).

-- ──────────────────────────────────────────────────────────────────────
-- 6.10 profiles — the owner may read the display name of a follower of
--      their trips (the Members-tab queue rows stay readable). The
--      subquery reads trips the owner is a member of (their own trips —
--      no recursion: is_trip_member is definer, and trip_followers'
--      policy never references profiles).
-- ──────────────────────────────────────────────────────────────────────

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.trip_members m
      where m.user_id = profiles.id
        and public.is_trip_member(m.trip_id)
    )
    or exists (
      select 1
        from public.trips t
        join public.trip_followers f on f.trip_id = t.id
       where t.owner_id = auth.uid()
         and f.user_id = profiles.id
    )
  );

-- ──────────────────────────────────────────────────────────────────────
-- 6.11 member_balances — serve followers when Expenses is ON (D-PT-01:
--      one switch governs Expenses AND Balances; the tab is a section
--      like any other, plan §1.3). Same SECURITY DEFINER shape, guard
--      widened by the wall helper.
-- ──────────────────────────────────────────────────────────────────────

create or replace function public.member_balances(p_trip_id uuid)
returns table (
  member_id uuid,
  display_name text,
  role text,
  paid_minor bigint,
  owed_minor bigint,
  received_minor bigint,
  sent_minor bigint,
  net_minor bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null
     or not (
       public.is_trip_member(p_trip_id)
       or public.trip_public_section_visible(p_trip_id, 'expenses')
     ) then
    raise exception 'You are not a member of this trip.';   -- NFR-SEC-03
  end if;

  return query
  select
    m.id,
    m.display_name,
    m.role,
    coalesce(paid.paid_minor, 0),
    coalesce(owed.owed_minor, 0),
    coalesce(sett.received_minor, 0),
    coalesce(sent.sent_minor, 0),
    coalesce(paid.paid_minor, 0) - coalesce(owed.owed_minor, 0)
      - coalesce(sett.received_minor, 0) + coalesce(sent.sent_minor, 0)
  from public.trip_members m
  left join (
    select ep.member_id, sum(ep.amount_minor)::bigint as paid_minor
      from public.expense_payers ep
      join public.expenses e on e.id = ep.expense_id
     where e.trip_id = p_trip_id
       and e.deleted_at is null
     group by ep.member_id
  ) paid on paid.member_id = m.id
  left join (
    select es.member_id, sum(es.owed_base_minor)::bigint as owed_minor
      from public.expense_splits es
      join public.expenses e on e.id = es.expense_id
     where e.trip_id = p_trip_id
       and e.deleted_at is null
     group by es.member_id
  ) owed on owed.member_id = m.id
  left join (
    select s.to_member_id as member_id, sum(s.amount_base_minor)::bigint as received_minor
      from public.settlements s
     where s.trip_id = p_trip_id
     group by s.to_member_id
  ) sett on sett.member_id = m.id
  left join (
    select s.from_member_id as member_id, sum(s.amount_base_minor)::bigint as sent_minor
      from public.settlements s
     where s.trip_id = p_trip_id
     group by s.from_member_id
  ) sent on sent.member_id = m.id
  where m.trip_id = p_trip_id
  order by m.role, m.display_name;
end;
$$;

-- ──────────────────────────────────────────────────────────────────────
-- 7. trip_followers RLS (plan §3): members see the queue, a user sees
--    their own row. No client write policies — RPC-only hardening.
-- ──────────────────────────────────────────────────────────────────────

alter table public.trip_followers enable row level security;

create policy "trip_followers_select_members_or_self"
  on public.trip_followers for select to authenticated
  using (
    public.is_trip_member(trip_followers.trip_id)
    or trip_followers.user_id = auth.uid()
  );

-- ──────────────────────────────────────────────────────────────────────
-- 8. invite_code hardening (plan §3.1) — the required side-fix
-- ──────────────────────────────────────────────────────────────────────

-- 8.1 Column-level: authenticated loses table-wide SELECT on trips and
--     regains it on every column EXCEPT invite_code. Star-selects then
--     fail with 42501 BY DESIGN (the app reads explicit columns — the
--     TRIP_COLUMNS audit, plan §4). service_role keeps its table-level
--     grant, so admin clients and the hosted test suites are unaffected.
revoke select on public.trips from authenticated;
grant select (
  id, name, start_date, end_date, base_currency, owner_id, status, created_at,
  is_public, public_join_mode, public_joiner_role, public_max_joiners,
  public_show_itinerary, public_show_members, public_show_expenses, public_show_location
) on public.trips to authenticated;

-- 8.2 Owner-only RPC for the Members-tab invite UI.
create or replace function public.get_trip_invite_code(p_trip_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not public.is_trip_owner(p_trip_id) then
    raise exception 'Only the trip owner can see the invite code.';
  end if;
  select t.invite_code into v_code from public.trips t where t.id = p_trip_id;
  return v_code;
end;
$$;

revoke execute on function public.get_trip_invite_code(uuid) from public, anon;
grant  execute on function public.get_trip_invite_code(uuid) to authenticated;

-- The policy helper must be callable inside policy expressions (the
-- is_trip_member grant pattern from the M6 hotfix).
grant execute on function public.is_trip_follower(uuid) to authenticated;

-- ──────────────────────────────────────────────────────────────────────
-- 9. RPCs (plan §3.2) — all SECURITY DEFINER, all to authenticated
-- ──────────────────────────────────────────────────────────────────────

-- 9.1 Explore listing. Public + active + not-ended, curated fields,
--     counts, capacity, join mode and the viewer's own state.
create or replace function public.explore_trips(
  p_limit  integer default 12,
  p_offset integer default 0,
  p_search text    default null,
  p_sort   text    default 'newest'
)
returns table (
  trip_id        uuid,
  name           text,
  start_date     date,
  end_date       date,
  owner_name     text,
  member_count   int,
  joiner_count   int,
  capacity       integer,
  join_mode      text,
  is_full        boolean,
  my_state       text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(coalesce(p_limit, 12), 1);
begin
  if v_uid is null then
    raise exception 'Please sign in to explore trips.';
  end if;

  return query
  select
    t.id,
    t.name,
    t.start_date,
    t.end_date,
    coalesce(p.display_name, 'A pasyal user'),
    (select count(*)::int from public.trip_members m where m.trip_id = t.id),
    (
      (select count(*)::int from public.trip_followers f
        where f.trip_id = t.id and f.status = 'joined')
      + (select count(*)::int from public.trip_members m
          where m.trip_id = t.id and m.via_public)
    )::int,
    t.public_max_joiners,
    t.public_join_mode,
    (
      t.public_max_joiners is not null
      and (
        (select count(*) from public.trip_followers f
          where f.trip_id = t.id and f.status = 'joined')
        + (select count(*) from public.trip_members m
            where m.trip_id = t.id and m.via_public)
      ) >= t.public_max_joiners
    ),
    case
      when t.owner_id = v_uid then 'owner'
      when exists (select 1 from public.trip_members m
                    where m.trip_id = t.id and m.user_id = v_uid) then 'member'
      when exists (select 1 from public.trip_followers f
                    where f.trip_id = t.id and f.user_id = v_uid
                      and f.status = 'joined') then 'follower'
      when exists (select 1 from public.trip_followers f
                    where f.trip_id = t.id and f.user_id = v_uid
                      and f.status = 'pending') then 'pending'
      else 'none'
    end
  from public.trips t
  left join public.profiles p on p.id = t.owner_id
  where t.is_public
    and t.status = 'active'
    and t.end_date >= current_date
    and (p_search is null or t.name ilike '%' || btrim(p_search) || '%')
  order by
    (case when coalesce(p_sort, 'newest') = 'most_joined'
          then (
            (select count(*) from public.trip_followers f
              where f.trip_id = t.id and f.status = 'joined')
            + (select count(*) from public.trip_members m
                where m.trip_id = t.id and m.via_public)
          )
          else 0 end) desc,
    t.created_at desc
  limit least(v_limit, 60)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- 9.2 Visitor header for one trip: header + settings + counts + the
--     viewer's state + the curated member directory (D-PT-10: expenses
--     and balances render readable names even when Members is OFF).
--     Access = active AND (public OR joined follower). Ended trips stay
--     readable by direct link; nothing here leaks invite_code.
create or replace function public.get_public_trip(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t    public.trips%rowtype;
  v_state text;
  v_member_count int;
  v_joiner_count int;
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;

  select * into t from public.trips x where x.id = p_trip_id;
  if not found or t.status <> 'active' then
    raise exception 'This trip is not available.';
  end if;
  if not (t.is_public or public.is_trip_follower(t.id)) then
    raise exception 'This trip is not public.';
  end if;

  select count(*) into v_member_count
    from public.trip_members m where m.trip_id = t.id;
  select
    (select count(*) from public.trip_followers f
      where f.trip_id = t.id and f.status = 'joined')
    + (select count(*) from public.trip_members m
        where m.trip_id = t.id and m.via_public)
  into v_joiner_count;

  select case
    when t.owner_id = v_uid then 'owner'
    when exists (select 1 from public.trip_members m
                  where m.trip_id = t.id and m.user_id = v_uid) then 'member'
    when exists (select 1 from public.trip_followers f
                  where f.trip_id = t.id and f.user_id = v_uid
                    and f.status = 'joined') then 'follower'
    when exists (select 1 from public.trip_followers f
                  where f.trip_id = t.id and f.user_id = v_uid
                    and f.status = 'pending') then 'pending'
    else 'none'
  end into v_state;

  return jsonb_build_object(
    'trip_id', t.id,
    'name', t.name,
    'start_date', t.start_date,
    'end_date', t.end_date,
    'base_currency', t.base_currency,
    'status', t.status,
    'owner_name', coalesce((select p.display_name from public.profiles p
                              where p.id = t.owner_id), 'A pasyal user'),
    'is_public', t.is_public,
    'join_mode', t.public_join_mode,
    'joiner_role', t.public_joiner_role,
    'capacity', t.public_max_joiners,
    'show_itinerary', t.public_show_itinerary,
    'show_members', t.public_show_members,
    'show_expenses', t.public_show_expenses,
    'show_location', t.public_show_location,
    'ended', t.end_date < current_date,
    'member_count', v_member_count,
    'joiner_count', v_joiner_count,
    'is_full', t.public_max_joiners is not null and (v_joiner_count >= t.public_max_joiners),
    'my_state', v_state,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'display_name', m.display_name)
                       order by m.joined_at, m.id)
        from (select id, display_name, joined_at
                from public.trip_members
               where trip_id = t.id
               order by joined_at, id
               limit 200) m
    ), '[]'::jsonb)
  );
end;
$$;

-- 9.3 The shared join guard: public + active + not-ended + not owner +
--     not member + no follower row + capacity. Used by join (open) and
--     request (approval). Returns void — the callers re-select the trip
--     row after the guard (plpgsql RETURN signatures cannot use %rowtype).
create or replace function public.public_join_guard(
  p_trip_id uuid,
  p_expect_mode text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.trips%rowtype;
  v_joiners int;
begin
  if v_uid is null then
    raise exception 'Please sign in to join this trip.';
  end if;
  if not public.email_is_verified(v_uid) then
    raise exception 'Please confirm your email address before joining a trip.';  -- FR-AUTH-09
  end if;

  select * into t from public.trips x where x.id = p_trip_id;
  if not found or not t.is_public then
    raise exception 'This trip is not public anymore.';
  end if;
  if t.status = 'archived' then
    raise exception 'This trip is archived and cannot be joined.';  -- BR-03
  end if;
  if t.end_date < current_date then
    raise exception 'This trip already ended.';  -- plan §3.2: not-ended
  end if;
  if t.public_join_mode <> p_expect_mode then
    raise exception 'This trip requires the owner''s approval to join.';
  end if;

  if t.owner_id = v_uid then
    raise exception 'You already own this trip.';
  end if;
  if exists (select 1 from public.trip_members m
              where m.trip_id = t.id and m.user_id = v_uid) then
    raise exception 'You are already on this trip.';
  end if;
  if exists (select 1 from public.trip_followers f
              where f.trip_id = t.id and f.user_id = v_uid) then
    if exists (select 1 from public.trip_followers f
                where f.trip_id = t.id and f.user_id = v_uid
                  and f.status = 'pending') then
      raise exception 'Your request is already pending — cancel it first.';
    end if;
    raise exception 'You already follow this trip.';
  end if;

  -- Serialize against the capacity trigger's lock, then pre-check for
  -- a friendly error (the trigger re-enforces on the insert itself).
  perform 1 from public.trips x where x.id = t.id for update of x;

  select
    (select count(*) from public.trip_followers f
      where f.trip_id = t.id and f.status = 'joined')
    + (select count(*) from public.trip_members m
        where m.trip_id = t.id and m.via_public)
  into v_joiners;

  if t.public_max_joiners is not null and v_joiners >= t.public_max_joiners then
    raise exception 'This public trip is full.';
  end if;

  return;
end;
$$;

-- 9.4 Join (open mode): follower row, or a real member row when the
--     owner set joiner rights to editor (the 20-cap applies then).
create or replace function public.join_public_trip(p_trip_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.trips%rowtype;
  v_display_name text;
  v_member_id uuid;
  v_follower_id uuid;
  v_count int;
begin
  perform public.public_join_guard(p_trip_id, 'open');
  select * into t from public.trips x where x.id = p_trip_id;

  if t.public_joiner_role = 'editor' then
    select count(*) into v_count from public.trip_members m where m.trip_id = t.id;
    if v_count >= 20 then
      raise exception 'This trip is full: 20 members is the maximum.';  -- FR-MEM-08
    end if;

    select coalesce(nullif(p.display_name, ''), nullif(split_part(u.email, '@', 1), ''), 'Member')
      into v_display_name
      from auth.users u
      left join public.profiles p on p.id = u.id
     where u.id = v_uid;

    insert into public.trip_members (trip_id, user_id, display_name, role, via_public)
      values (t.id, v_uid, coalesce(v_display_name, 'Member'), 'member', true)
      returning id into v_member_id;

    insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
      values (t.id, v_member_id, 'member.joined', 'trip_member', v_member_id,
              'Joined through Explore with full access');

    return v_member_id;
  end if;

  insert into public.trip_followers (trip_id, user_id, status, joined_at)
    values (t.id, v_uid, 'joined', now())
    returning id into v_follower_id;

  return v_follower_id;
end;
$$;

-- 9.5 Request (approval mode): a pending row the owner approves/declines.
create or replace function public.request_join_public_trip(p_trip_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.trips%rowtype;
  v_follower_id uuid;
begin
  perform public.public_join_guard(p_trip_id, 'approval');
  select * into t from public.trips x where x.id = p_trip_id;

  insert into public.trip_followers (trip_id, user_id, status)
    values (t.id, auth.uid(), 'pending')
    returning id into v_follower_id;

  return v_follower_id;
end;
$$;

-- 9.6 The requester can always withdraw their own pending request.
create or replace function public.cancel_join_request(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;
  delete from public.trip_followers
   where trip_id = p_trip_id and user_id = v_uid and status = 'pending';
  if not found then
    raise exception 'You have no pending request for this trip.';
  end if;
end;
$$;

-- 9.7 The owner approves or declines a pending request. Approve
--     re-checks capacity under the trips-row lock; decline just
--     deletes (the user may request again).
create or replace function public.approve_join_request(p_follower_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.trip_followers%rowtype;
  t public.trips%rowtype;
  v_display_name text;
  v_member_id uuid;
  v_owner_member_id uuid;
  v_count int;
begin
  select * into f from public.trip_followers where id = p_follower_id;
  if not found or f.status <> 'pending' then
    raise exception 'That request is no longer pending.';
  end if;

  select * into t from public.trips x where x.id = f.trip_id;
  if not found or t.owner_id <> auth.uid() then
    raise exception 'Only the trip owner can approve requests.';
  end if;

  -- Row-level lock: a concurrent approve/promote on the same trip
  -- serializes here (plan §3.2).
  perform 1 from public.trips x where x.id = t.id for update of x;

  if t.public_joiner_role = 'editor' then
    select count(*) into v_count from public.trip_members m where m.trip_id = t.id;
    if v_count >= 20 then
      raise exception 'This trip is full: 20 members is the maximum.';
    end if;

    select coalesce(nullif(p.display_name, ''), nullif(split_part(u.email, '@', 1), ''), 'Member')
      into v_display_name
      from auth.users u
      left join public.profiles p on p.id = u.id
     where u.id = f.user_id;

    insert into public.trip_members (trip_id, user_id, display_name, role, via_public)
      values (t.id, f.user_id, coalesce(v_display_name, 'Member'), 'member', true)
      returning id into v_member_id;

    delete from public.trip_followers where id = f.id;

    select id into v_owner_member_id from public.trip_members
     where trip_id = t.id and user_id = t.owner_id;

    insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
      values (t.id, v_owner_member_id, 'member.joined', 'trip_member', v_member_id,
              'Request approved — full access through Explore');
  else
    update public.trip_followers
       set status = 'joined', joined_at = now()
     where id = f.id;

    select id into v_owner_member_id from public.trip_members
     where trip_id = t.id and user_id = t.owner_id;

    insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
      values (t.id, v_owner_member_id, 'follower.approved', 'trip_follower', f.id,
              'Follow request approved');
  end if;
end;
$$;

create or replace function public.decline_join_request(p_follower_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.trip_followers%rowtype;
  t public.trips%rowtype;
  v_owner_member_id uuid;
begin
  select * into f from public.trip_followers where id = p_follower_id;
  if not found or f.status <> 'pending' then
    raise exception 'That request is no longer pending.';
  end if;

  select * into t from public.trips x where x.id = f.trip_id;
  if not found or t.owner_id <> auth.uid() then
    raise exception 'Only the trip owner can decline requests.';
  end if;

  select id into v_owner_member_id from public.trip_members
   where trip_id = t.id and user_id = t.owner_id;

  delete from public.trip_followers where id = f.id;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
    values (t.id, v_owner_member_id, 'follower.declined', 'trip_follower', f.id,
            'Follow request declined');
end;
$$;

-- 9.8 A joined follower leaves.
create or replace function public.leave_public_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;
  delete from public.trip_followers
   where trip_id = p_trip_id and user_id = v_uid and status = 'joined';
  if not found then
    raise exception 'You are not following this trip.';
  end if;
end;
$$;

-- 9.9 The owner removes a follower (pending or joined).
create or replace function public.remove_follower(p_follower_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.trip_followers%rowtype;
  t public.trips%rowtype;
begin
  select * into f from public.trip_followers where id = p_follower_id;
  if not found then
    raise exception 'That follower is already gone.';
  end if;
  select * into t from public.trips x where x.id = f.trip_id;
  if not found or t.owner_id <> auth.uid() then
    raise exception 'Only the trip owner can remove followers.';
  end if;
  delete from public.trip_followers where id = f.id;
end;
$$;

-- 9.10 The owner promotes a joined follower to a full member
--      (20-cap checked; the follower row is removed).
create or replace function public.promote_follower(p_follower_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  f public.trip_followers%rowtype;
  t public.trips%rowtype;
  v_display_name text;
  v_member_id uuid;
  v_owner_member_id uuid;
  v_count int;
begin
  select * into f from public.trip_followers where id = p_follower_id;
  if not found or f.status <> 'joined' then
    raise exception 'Only a joined follower can be promoted.';
  end if;
  select * into t from public.trips x where x.id = f.trip_id;
  if not found or t.owner_id <> auth.uid() then
    raise exception 'Only the trip owner can promote followers.';
  end if;

  perform 1 from public.trips x where x.id = t.id for update of x;

  select count(*) into v_count from public.trip_members m where m.trip_id = t.id;
  if v_count >= 20 then
    raise exception 'This trip is full: 20 members is the maximum.';
  end if;

  select coalesce(nullif(p.display_name, ''), nullif(split_part(u.email, '@', 1), ''), 'Member')
    into v_display_name
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.id = f.user_id;

  insert into public.trip_members (trip_id, user_id, display_name, role, via_public)
    values (t.id, f.user_id, coalesce(v_display_name, 'Member'), 'member', true)
    returning id into v_member_id;

  delete from public.trip_followers where id = f.id;

  select id into v_owner_member_id from public.trip_members
   where trip_id = t.id and user_id = t.owner_id;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
    values (t.id, v_owner_member_id, 'member.joined', 'trip_member', v_member_id,
            'Promoted from follower to full member');
end;
$$;

-- 9.11 The owner demotes a via_public member back to a joined follower.
--      Invited members are NEVER demotable (remove-member flow instead).
create or replace function public.demote_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.trip_members%rowtype;
  t public.trips%rowtype;
  v_owner_member_id uuid;
begin
  select * into m from public.trip_members where id = p_member_id;
  if not found or not m.via_public then
    raise exception 'Only members who joined through Explore can be demoted.';
  end if;
  select * into t from public.trips x where x.id = m.trip_id;
  if not found or t.owner_id <> auth.uid() then
    raise exception 'Only the trip owner can demote members.';
  end if;

  delete from public.trip_members where id = m.id;

  insert into public.trip_followers (trip_id, user_id, status, joined_at)
    values (t.id, m.user_id, 'joined', now())
    on conflict (trip_id, user_id)
    do update set status = 'joined', joined_at = now();

  select id into v_owner_member_id from public.trip_members
   where trip_id = t.id and user_id = t.owner_id;

  insert into public.activity_log (trip_id, actor_member_id, action, entity, entity_id, summary)
    values (t.id, v_owner_member_id, 'member.demoted', 'trip_member', m.id,
            'Back to follower — view-only access');
end;
$$;

-- Execute grants (the house pattern: revoke from public/anon, grant to
-- authenticated).
revoke execute on function public.explore_trips(integer, integer, text, text) from public, anon;
grant  execute on function public.explore_trips(integer, integer, text, text) to authenticated;
revoke execute on function public.get_public_trip(uuid) from public, anon;
grant  execute on function public.get_public_trip(uuid) to authenticated;
revoke execute on function public.join_public_trip(uuid) from public, anon;
grant  execute on function public.join_public_trip(uuid) to authenticated;
revoke execute on function public.request_join_public_trip(uuid) from public, anon;
grant  execute on function public.request_join_public_trip(uuid) to authenticated;
revoke execute on function public.cancel_join_request(uuid) from public, anon;
grant  execute on function public.cancel_join_request(uuid) to authenticated;
revoke execute on function public.approve_join_request(uuid) from public, anon;
grant  execute on function public.approve_join_request(uuid) to authenticated;
revoke execute on function public.decline_join_request(uuid) from public, anon;
grant  execute on function public.decline_join_request(uuid) to authenticated;
revoke execute on function public.leave_public_trip(uuid) from public, anon;
grant  execute on function public.leave_public_trip(uuid) to authenticated;
revoke execute on function public.remove_follower(uuid) from public, anon;
grant  execute on function public.remove_follower(uuid) to authenticated;
revoke execute on function public.promote_follower(uuid) from public, anon;
grant  execute on function public.promote_follower(uuid) to authenticated;
revoke execute on function public.demote_member(uuid) from public, anon;
grant  execute on function public.demote_member(uuid) to authenticated;

-- The internal guard is never called by the client directly.
revoke execute on function public.public_join_guard(uuid, text) from public, anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────
-- 10. Realtime: the owner's Members tab (pending badge) is live (D-PT-03)
-- ──────────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'trip_followers'
    ) then
      alter publication supabase_realtime add table public.trip_followers;
    end if;
  end if;
end
$$;

-- ──────────────────────────────────────────────────────────────────────
-- 11. D24 grants — explicit Data-API grants for the new table (the M6
--     hotfix rule; RLS stays the row gate). trip_followers is
--     SELECT-only for authenticated: every write is RPC-only.
-- ──────────────────────────────────────────────────────────────────────

grant select on public.trip_followers to authenticated;
grant select, insert, update, delete on public.trip_followers to service_role;
revoke all on public.trip_followers from anon;
