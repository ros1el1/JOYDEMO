create or replace function public.save_trip(tid uuid, expected_version integer, payload jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare old_trip public.trips;
declare role_name text;
declare previous_poll jsonb;
declare updated_poll jsonb;
declare direction text;
declare travel_row jsonb;
declare member_fields text[] := array['items', 'polls', 'pins', 'expenses', 'arrivals', 'departures', 'packing', 'playlist', 'photos', 'todos', 'hiddenItineraryStops'];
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
      if coalesce(payload->'hiddenItineraryStops', '[]') is distinct from coalesce(old_trip.data->'hiddenItineraryStops', '[]') then
        raise exception 'Only hosts can edit the itinerary';
      end if;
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
declare logistics jsonb := '{}';
declare hidden_stops jsonb := '[]';
declare direction text;
declare stays jsonb;
declare legs jsonb;
begin
  select * into entry from public.trips t where (case when itinerary then t.share_code else t.invite_code end) = code;
  if entry.id is null or entry.data->>'archived' = 'true' or entry.data->>'status' = 'Cancelled' then return null; end if;
  select m.display_name into organizer from public.trip_members m where m.trip_id = entry.id and m.role = 'organizer' limit 1;
  select count(*) into member_count from public.trip_members m where m.trip_id = entry.id and m.rsvp <> 'out';
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', item->'id', 'title', item->'title', 'day', item->'day',
    'block', item->'block', 'time', item->'time', 'duration', item->'duration', 'kind', item->'kind',
    'address', case when not lodging then item->'address' end,
    'area', case when not lodging then item->'area' end,
    'notes', case when not itinerary and not lodging then item->'notes' end
  )) order by position), '[]') into schedule
  from jsonb_array_elements(coalesce(entry.data->'items','[]')) with ordinality as items(item, position)
  cross join lateral (select coalesce(item->>'kind', '') ~* '^(stay|lodging|hotel)$' as lodging) as privacy
  where (item->>'day')::int >= 0 and (item->>'day')::int < (entry.data->>'length')::int
    and (not itinerary or (
      coalesce(item->>'kind', '') !~* '^(stay|travel|lodging|transport|transportation|flight|hotel)$'
      and coalesce(item->>'title', '') !~* '\m(check[ -]?in|check[ -]?out|flight|airport|hotel|lodging|accommodation|shuttle|transfer|arrival|getting settled)\M'
    ));
  if not itinerary then
    -- Expose check-in and check-out times without lodging names, addresses, or booking data.
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', 'preview-stay-' || position, 'name', 'Stay',
      'checkInDate', stay->'checkInDate', 'checkInTime', stay->'checkInTime',
      'checkOutDate', stay->'checkOutDate', 'checkOutTime', stay->'checkOutTime'
    ) order by position), '[]'),
      coalesce(jsonb_agg('check-in-preview-stay-' || position) filter (
        where (entry.data->'hiddenItineraryStops') ? ('check-in-' || stay_id)), '[]')
      || coalesce(jsonb_agg('check-out-preview-stay-' || position) filter (
        where (entry.data->'hiddenItineraryStops') ? ('check-out-' || stay_id)), '[]')
    into stays, hidden_stops
    from jsonb_array_elements(case
      when jsonb_typeof(entry.data->'stays') = 'array' then entry.data->'stays'
      when entry.data->'stayDetails'->>'name' <> '' then jsonb_build_array(entry.data->'stayDetails' || jsonb_build_object('id', coalesce(entry.data->'stayDetails'->>'id', 'primary-stay')))
      when entry.data->>'stay' <> '' then jsonb_build_array(jsonb_build_object('id', 'primary-stay'))
      else '[]'::jsonb
    end) with ordinality as lodging(stay, position)
    cross join lateral (select coalesce(stay->>'id', 'stay-' || (position - 1)) as stay_id) as original;
    logistics := jsonb_build_object('stays', stays);
    -- Flight grouping keys contain a date and time block. Other travel IDs may contain names.
    hidden_stops := hidden_stops || (
      select coalesce(jsonb_agg(stop_id), '[]') from jsonb_array_elements_text(
        coalesce(entry.data->'hiddenItineraryStops', '[]')) as hidden(stop_id)
      where stop_id ~ '^(arrivals|departures)-([0-9]{4}-[0-9]{2}-[0-9]{2})?:(Late night|Morning|Midday|Afternoon|Evening)$'
    );
    foreach direction in array array['arrivals', 'departures'] loop
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', 'preview-leg-' || position, 'date', leg->'date', 'time', leg->'time',
        'mode', case when flight then 'Flight' when leg->>'mode' in ('Car', 'Train') then leg->>'mode' end,
        'person', jsonb_build_object('name', '', 'rsvp', 'in')
      ) order by position), '[]') into legs
      from jsonb_array_elements(coalesce(entry.data->direction, '[]')) with ordinality as transport(leg, position)
      cross join lateral (select coalesce(leg->>'mode' = 'Flight'
        or (leg->>'mode' is null and leg->>'status' ~ 'm(flight|airport|[A-Z]{3})M'), false) as flight) as category
      where (flight or not coalesce((entry.data->'hiddenItineraryStops') ?
          (direction || '-' || coalesce(leg->>'id', leg->'person'->>'id', leg->'person'->>'name')), false))
        and exists (
          select 1 from jsonb_array_elements(jsonb_build_array(leg->'person') || coalesce(leg->'companions', '[]')) as travelers(person)
          left join public.trip_members member on member.trip_id = entry.id and member.user_id::text = person->>'id'
          where coalesce(member.rsvp, person->>'rsvp', 'in') <> 'out'
        );
      logistics := logistics || jsonb_build_object(direction, legs);
    end loop;
    logistics := logistics || jsonb_build_object('hiddenItineraryStops', hidden_stops);
  end if;
  return jsonb_build_object('id', entry.id, 'name', entry.data->'name', 'destination', entry.data->'destination',
    'cover', (select coalesce(jsonb_agg(value), '[]') from jsonb_array_elements_text(entry.data->'cover') where value like '/images/%' and value not like '/images/guatemala-2027-%'),
    'icon', entry.data->'icon',
    'planningMode', entry.data->'planningMode', 'status', entry.data->'status', 'type', entry.data->'type', 'start', entry.data->'start',
    'end', entry.data->'end', 'length', entry.data->'length', 'organizer', organizer, 'count', member_count, 'items', schedule) || logistics;
end;
$$;
