create or replace function public.save_trip(tid uuid, expected_version integer, payload jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old_trip public.trips;
declare role_name text;
declare previous_poll jsonb;
declare updated_poll jsonb;
declare direction text;
declare travel_row jsonb;
declare member_fields text[] := array['items', 'polls', 'pins', 'expenses', 'arrivals', 'departures', 'packing', 'playlist', 'photos'];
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
  if payload ? 'photos' then
    if jsonb_typeof(payload->'photos') <> 'array' or jsonb_array_length(payload->'photos') > 5 then
      raise exception 'A photo board can have up to five photos';
    end if;
  end if;
  foreach direction in array array['arrivals', 'departures'] loop
    for travel_row in select value from jsonb_array_elements(coalesce(payload->direction, '[]')) loop
      if travel_row->'person'->>'id' is null then
        if not exists (
          select 1 from jsonb_array_elements(coalesce(old_trip.data->direction, '[]')) old_entry
          where (old_entry - 'companions') = (travel_row - 'companions')
        ) then
          raise exception 'Choose a traveler who has joined this trip';
        end if;
      end if;
      if exists (
        select 1 from jsonb_array_elements(jsonb_build_array(travel_row->'person') || coalesce(travel_row->'companions', '[]')) with ordinality travelers(person, position)
        where (position > 1 or person->>'id' is not null) and not exists (
          select 1 from public.trip_members m where m.trip_id = tid and m.user_id::text = person->>'id'
        )
      ) then
        raise exception 'Choose travelers who have joined this trip';
      end if;
    end loop;
  end loop;
  if role_name = 'member' then
    if old_trip.data->>'planningMode' = 'host' then
      if (select coalesce(jsonb_agg(value order by position), '[]')
          from jsonb_array_elements(coalesce(payload->'items', '[]')) with ordinality a(value, position)
          where coalesce((value->>'day')::int, 0) >= 0)
         is distinct from
         (select coalesce(jsonb_agg(value order by position), '[]')
          from jsonb_array_elements(coalesce(old_trip.data->'items', '[]')) with ordinality a(value, position)
          where coalesce((value->>'day')::int, 0) >= 0) then
        raise exception 'Only hosts can edit the itinerary';
      end if;
      if jsonb_array_length(coalesce(payload->'polls', '[]')) <> jsonb_array_length(coalesce(old_trip.data->'polls', '[]')) then
        raise exception 'Only hosts can open or close votes';
      end if;
    end if;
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

create function public.set_trip_rsvp(tid uuid, reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if reply is null or reply not in ('in', 'maybe', 'out') then
    raise exception 'Choose a valid response';
  end if;
  update public.trip_members set rsvp = reply where trip_id = tid and user_id = auth.uid();
  if not found then raise exception 'Trip access denied'; end if;
end;
$$;

create function public.list_declined_trip_rsvps() returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.data->>'name'
  from public.trips t join public.trip_members m on m.trip_id = t.id
  where m.user_id = auth.uid() and m.rsvp = 'out' and coalesce(t.data->>'archived', 'false') <> 'true'
  order by t.created_at
$$;

create table public.flight_status_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  request_count integer not null,
  window_started timestamptz not null
);
alter table public.flight_status_rate enable row level security;
revoke all on public.flight_status_rate from anon, authenticated;

create function public.consume_flight_status_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.flight_status_rate values(auth.uid(), 1, now())
    on conflict (user_id) do update set
      request_count = case when flight_status_rate.window_started < now() - interval '1 hour' then 1 else least(flight_status_rate.request_count + 1, 41) end,
      window_started = case when flight_status_rate.window_started < now() - interval '1 hour' then now() else flight_status_rate.window_started end
    returning request_count into used;
  return used <= 40;
end;
$$;

revoke all on function public.set_trip_rsvp(uuid,text), public.list_declined_trip_rsvps(), public.consume_flight_status_request() from public;
grant execute on function public.set_trip_rsvp(uuid,text), public.list_declined_trip_rsvps(), public.consume_flight_status_request() to authenticated;
