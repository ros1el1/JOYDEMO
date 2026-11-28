create or replace function public.save_trip(tid uuid, expected_version integer, payload jsonb) returns boolean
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
    if (select coalesce(jsonb_agg(value order by position), '[]')
        from jsonb_array_elements(coalesce(payload->'arrivals', '[]')) with ordinality a(value, position)
        where (value->'person'->>'id') is distinct from auth.uid()::text)
       is distinct from
       (select coalesce(jsonb_agg(value order by position), '[]')
        from jsonb_array_elements(coalesce(old_trip.data->'arrivals', '[]')) with ordinality a(value, position)
        where (value->'person'->>'id') is distinct from auth.uid()::text) then
      raise exception 'Travelers can only change their own arrival';
    end if;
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

create or replace function public.preview_trip(code uuid, itinerary boolean default false) returns jsonb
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
      from jsonb_array_elements(coalesce(entry.data->'items','[]')) as item where (item->>'day')::int >= 0
        and coalesce(item->>'kind', '') !~* '^(stay|travel|lodging|transport|flight|hotel)$'
        and coalesce(item->>'title', '') !~* '\m(check[ -]?in|check[ -]?out|flight|airport|hotel|lodging|accommodation|shuttle|transfer|arrival|getting settled)\M';
  end if;
  return jsonb_build_object('id', entry.id, 'name', entry.data->'name', 'destination', entry.data->'destination',
    'cover', case when itinerary then (select coalesce(jsonb_agg(value), '[]') from jsonb_array_elements_text(entry.data->'cover') where value like '/images/%') else entry.data->'cover' end,
    'planningMode', entry.data->'planningMode', 'status', entry.data->'status', 'type', entry.data->'type', 'start', entry.data->'start',
    'end', entry.data->'end', 'length', entry.data->'length', 'organizer', organizer, 'count', member_count, 'items', schedule);
end;
$$;

create function public.set_trip_host(tid uuid, member uuid, enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(
    select 1 from public.trip_members m
    where m.trip_id = tid and m.user_id = auth.uid() and m.role = 'organizer' and m.rsvp <> 'out'
  ) then
    raise exception 'Only the trip initiator can manage hosts';
  end if;
  update public.trip_members
    set role = case when enabled then 'co_organizer' else 'member' end
    where trip_id = tid and user_id = member and role in ('member', 'co_organizer') and rsvp in ('in','confirmed','maybe');
  if not found then raise exception 'Choose a traveler who has joined this trip'; end if;
end;
$$;
revoke all on function public.set_trip_host(uuid,uuid,boolean) from public;
grant execute on function public.set_trip_host(uuid,uuid,boolean) to authenticated;
