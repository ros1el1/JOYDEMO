create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}'
);

create table public.trips (
  id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  version integer not null default 1,
  data jsonb not null,
  invite_code uuid not null unique default gen_random_uuid(),
  share_code uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trip_members (
  trip_id uuid references public.trips on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role text not null check (role in ('organizer', 'co_organizer', 'member')),
  rsvp text not null check (rsvp in ('invited', 'maybe', 'in', 'confirmed', 'out')),
  display_name text not null check (length(display_name) between 1 and 80),
  departure_city text not null default '' check (length(departure_city) <= 100),
  primary key (trip_id, user_id)
);

create table public.member_budgets (
  trip_id uuid references public.trips on delete cascade,
  user_id uuid references auth.users on delete cascade,
  max_total numeric not null check (max_total >= 0 and max_total <= 1000000),
  primary key (trip_id, user_id)
);

create table public.availability (
  trip_id uuid references public.trips on delete cascade,
  user_id uuid references auth.users on delete cascade,
  day date,
  state text not null check (state in ('free','maybe','busy')),
  primary key (trip_id, user_id, day)
);

create table public.ballots (
  trip_id uuid references public.trips on delete cascade,
  poll_id text,
  user_id uuid references auth.users on delete cascade,
  options integer[] not null,
  primary key (trip_id, poll_id, user_id)
);

create table public.places_rate (
  user_id uuid primary key references auth.users on delete cascade,
  request_count integer not null,
  window_started timestamptz not null
);

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.member_budgets enable row level security;
alter table public.availability enable row level security;
alter table public.ballots enable row level security;
alter table public.places_rate enable row level security;

create function public.is_trip_member(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.trip_members m where m.trip_id = tid and m.user_id = auth.uid() and m.rsvp <> 'out');
$$;
revoke all on function public.is_trip_member(uuid) from public;
grant execute on function public.is_trip_member(uuid) to authenticated;

create policy profile_owner on public.profiles to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy trip_member_read on public.trips for select to authenticated using (public.is_trip_member(id));
create policy roster_read on public.trip_members for select to authenticated using (public.is_trip_member(trip_id) or user_id = auth.uid());
create policy budget_owner on public.member_budgets to authenticated
  using (user_id = auth.uid() and public.is_trip_member(trip_id))
  with check (user_id = auth.uid() and public.is_trip_member(trip_id));
create policy availability_read on public.availability for select to authenticated using (public.is_trip_member(trip_id));
create policy availability_insert on public.availability for insert to authenticated with check (user_id = auth.uid() and public.is_trip_member(trip_id));
create policy availability_update on public.availability for update to authenticated
  using (user_id = auth.uid() and public.is_trip_member(trip_id)) with check (user_id = auth.uid() and public.is_trip_member(trip_id));
create policy availability_delete on public.availability for delete to authenticated using (user_id = auth.uid() and public.is_trip_member(trip_id));

create function public.create_trip(tid uuid, payload jsonb, display_name text, city text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or jsonb_typeof(payload) <> 'object' or length(payload->>'name') not between 1 and 100
    or (payload->>'id') is distinct from tid::text or octet_length(payload::text) > 2500000 then
    raise exception 'Invalid trip';
  end if;
  insert into public.trips(id, owner_id, data) values (tid, auth.uid(), payload);
  insert into public.trip_members(trip_id, user_id, role, rsvp, display_name, departure_city)
    values(tid, auth.uid(), 'organizer', 'confirmed', display_name, city);
end;
$$;

create function public.save_trip(tid uuid, expected_version integer, payload jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old_trip public.trips;
declare role_name text;
declare previous_poll jsonb;
declare updated_poll jsonb;
declare member_fields text[] := array['items', 'polls', 'pins', 'expenses', 'arrivals', 'packing'];
begin
  select m.role into role_name from public.trip_members m where m.trip_id = tid and m.user_id = auth.uid() and m.rsvp <> 'out';
  if role_name is null then raise exception 'Trip access denied'; end if;
  select * into old_trip from public.trips where id = tid for update;
  if old_trip.version <> expected_version then return false; end if;
  if jsonb_typeof(payload) <> 'object' or (payload->>'id') is distinct from tid::text or length(payload->>'name') not between 1 and 100 or octet_length(payload::text) > 2500000 then
    raise exception 'Invalid trip changes';
  end if;
  if role_name = 'member' and (payload - member_fields) is distinct from (old_trip.data - member_fields) then
    raise exception 'Only the organizer can edit trip details';
  end if;
  if role_name = 'member' then
    for previous_poll in select value from jsonb_array_elements(old_trip.data->'polls') loop
      select value into updated_poll from jsonb_array_elements(payload->'polls') where value->>'id' = previous_poll->>'id' limit 1;
      if (updated_poll - 'options') is distinct from (previous_poll - 'options')
        or exists (
          select 1 from jsonb_array_elements(previous_poll->'options') with ordinality o(value, position)
          where (updated_poll->'options'->((o.position - 1)::int)) is distinct from o.value
        ) then
        raise exception 'Only the organizer can change an existing vote';
      end if;
    end loop;
  end if;
  update public.trips set data = payload, version = version + 1, updated_at = now() where id = tid;
  return true;
end;
$$;

create function public.set_itinerary_share(tid uuid, enabled boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not exists(select 1 from public.trip_members m where m.trip_id = tid and m.user_id = auth.uid() and m.role in ('organizer','co_organizer') and m.rsvp <> 'out') then
    raise exception 'Only the organizer can share an itinerary';
  end if;
  update public.trips set share_code = case when enabled then coalesce(share_code, gen_random_uuid()) else null end where id = tid returning share_code into result;
  return result;
end;
$$;

create function public.preview_trip(code uuid, itinerary boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare entry public.trips;
declare organizer text;
declare member_count integer;
declare schedule jsonb := '[]';
begin
  select * into entry from public.trips t where (case when itinerary then t.share_code else t.invite_code end) = code;
  if entry.id is null or entry.data->>'archived' = 'true' or entry.data->>'status' = 'Cancelled' then return null; end if;
  select m.display_name into organizer from public.trip_members m where m.trip_id = entry.id and m.role = 'organizer' limit 1;
  select count(*) into member_count from public.trip_members m where m.trip_id = entry.id and m.rsvp <> 'out';
  if itinerary then
    select coalesce(jsonb_agg(jsonb_build_object('id', item->'id', 'title', item->'title', 'day', item->'day',
      'block', item->'block', 'time', item->'time', 'duration', item->'duration', 'address', item->'address', 'area', item->'area')), '[]') into schedule
      from jsonb_array_elements(coalesce(entry.data->'items','[]')) as item where (item->>'day')::int >= 0;
  end if;
  return jsonb_build_object('id', entry.id, 'name', entry.data->'name', 'destination', entry.data->'destination',
    'cover', entry.data->'cover', 'status', entry.data->'status', 'type', entry.data->'type', 'start', entry.data->'start',
    'end', entry.data->'end', 'length', entry.data->'length', 'organizer', organizer, 'count', member_count, 'items', schedule);
end;
$$;

create function public.join_trip(code uuid, reply text, name text, city text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if auth.uid() is null or reply not in ('in','maybe','out') or length(name) not between 1 and 80 or length(city) > 100 then raise exception 'Invalid RSVP'; end if;
  select t.id into tid from public.trips t where t.invite_code = code and coalesce(t.data->>'archived', 'false') <> 'true' and t.data->>'status' <> 'Cancelled';
  if tid is null then raise exception 'Invitation unavailable'; end if;
  insert into public.trip_members(trip_id, user_id, role, rsvp, display_name, departure_city)
    values(tid, auth.uid(), 'member', reply, name, city)
    on conflict (trip_id,user_id) do update set rsvp = excluded.rsvp, display_name = excluded.display_name, departure_city = excluded.departure_city
    where trip_members.role = 'member';
  return tid;
end;
$$;

create function public.set_departure_city(tid uuid, city text) returns void
language sql security definer set search_path = '' as $$
  update public.trip_members set departure_city = city where trip_id = tid and user_id = auth.uid();
$$;

create function public.get_budget_band(tid uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then floor(min(b.max_total) / 100) * 100 end
  from public.member_budgets b join public.trip_members m on m.trip_id = b.trip_id and m.user_id = b.user_id
  where b.trip_id = tid and m.rsvp in ('in','confirmed') and public.is_trip_member(tid);
$$;

create function public.cast_vote(tid uuid, pid text, choices integer[]) returns void
language plpgsql security definer set search_path = '' as $$
declare poll jsonb;
begin
  if not public.is_trip_member(tid) then raise exception 'Trip access denied'; end if;
  select p into poll from public.trips t cross join lateral jsonb_array_elements(t.data->'polls') p where t.id = tid and p->>'id' = pid;
  if poll is null or poll->>'closed' = 'true' or (poll->>'deadline')::timestamptz <= now() then raise exception 'This vote is closed'; end if;
  if choices is null or cardinality(choices) > 12 or (coalesce(poll->>'multiple','false') = 'false' and cardinality(choices) > 1)
    or exists(select 1 from unnest(choices) c where c is null or c < 0 or c >= jsonb_array_length(poll->'options')) then
    raise exception 'Invalid vote';
  end if;
  insert into public.ballots(trip_id, poll_id, user_id, options) values(tid, pid, auth.uid(), choices)
    on conflict (trip_id,poll_id,user_id) do update set options = excluded.options;
  update public.trips set updated_at = now() where id = tid;
end;
$$;

create function public.get_poll_totals(tid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p->>'id', 'mine', coalesce((
    select to_jsonb(b.options) from public.ballots b where b.trip_id = tid and b.poll_id = p->>'id' and b.user_id = auth.uid()
  ), '[]'), 'totals', coalesce((
    select jsonb_object_agg(v.idx, v.amount) from (
      select c as idx, count(distinct b.user_id) as amount
      from public.ballots b join public.trip_members m on m.trip_id = b.trip_id and m.user_id = b.user_id
      cross join lateral unnest(b.options) c
      where b.trip_id = tid and b.poll_id = p->>'id' and m.rsvp <> 'out'
        and (coalesce(p->>'reveal','false') <> 'true' or p->>'closed' = 'true' or (p->>'deadline')::timestamptz <= now())
      group by c
    ) v
  ), '{}'))), '[]')
  from public.trips t cross join lateral jsonb_array_elements(t.data->'polls') p
  where t.id = tid and public.is_trip_member(tid);
$$;

create function public.consume_places_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.places_rate values(auth.uid(), 1, now())
    on conflict (user_id) do update set
      request_count = case when places_rate.window_started < now() - interval '1 hour' then 1 else least(places_rate.request_count + 1, 31) end,
      window_started = case when places_rate.window_started < now() - interval '1 hour' then now() else places_rate.window_started end
    returning request_count into used;
  return used <= 30;
end;
$$;

revoke all on function public.create_trip(uuid,jsonb,text,text), public.save_trip(uuid,integer,jsonb), public.set_itinerary_share(uuid,boolean), public.preview_trip(uuid,boolean), public.join_trip(uuid,text,text,text), public.set_departure_city(uuid,text), public.get_budget_band(uuid), public.cast_vote(uuid,text,integer[]), public.get_poll_totals(uuid), public.consume_places_request() from public;
grant execute on function public.create_trip(uuid,jsonb,text,text), public.save_trip(uuid,integer,jsonb), public.set_itinerary_share(uuid,boolean), public.join_trip(uuid,text,text,text), public.set_departure_city(uuid,text), public.get_budget_band(uuid), public.cast_vote(uuid,text,integer[]), public.get_poll_totals(uuid), public.consume_places_request() to authenticated;
grant execute on function public.preview_trip(uuid,boolean) to anon, authenticated;

revoke all on public.trips, public.trip_members, public.ballots, public.places_rate from anon, authenticated;
grant select on public.trips, public.trip_members to authenticated;
grant select, insert, update, delete on public.profiles, public.availability, public.member_budgets to authenticated;
alter publication supabase_realtime add table public.trips, public.trip_members, public.availability;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;


create function public.refresh_trip_budget_band() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.trips set updated_at = now() where id = coalesce(new.trip_id, old.trip_id);
  return null;
end;
$$;
revoke all on function public.refresh_trip_budget_band() from public;
create trigger trip_budget_band_changed after insert or update or delete on public.member_budgets
for each row execute function public.refresh_trip_budget_band();
