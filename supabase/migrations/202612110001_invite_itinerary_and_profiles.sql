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
    select coalesce(jsonb_agg(jsonb_build_object('id', item->'id', 'title', item->'title', 'day', item->'day',
      'block', item->'block', 'time', item->'time', 'duration', item->'duration', 'kind', item->'kind', 'address', item->'address', 'area', item->'area')), '[]') into schedule
      from jsonb_array_elements(coalesce(entry.data->'items','[]')) as item where (item->>'day')::int >= 0
        and coalesce(item->>'kind', '') !~* '^(stay|travel|lodging|transport|transportation|flight|hotel)$'
        and coalesce(item->>'title', '') !~* '\m(check[ -]?in|check[ -]?out|flight|airport|hotel|lodging|accommodation|shuttle|transfer|arrival|getting settled)\M';
  return jsonb_build_object('id', entry.id, 'name', entry.data->'name', 'destination', entry.data->'destination',
    'cover', (select coalesce(jsonb_agg(value), '[]') from jsonb_array_elements_text(entry.data->'cover') where value like '/images/%'),
    'icon', entry.data->'icon',
    'planningMode', entry.data->'planningMode', 'status', entry.data->'status', 'type', entry.data->'type', 'start', entry.data->'start',
    'end', entry.data->'end', 'length', entry.data->'length', 'organizer', organizer, 'count', member_count, 'items', schedule);
end;
$$;

create function public.get_trip_traveler_profiles(tid uuid) returns table (user_id uuid, profile jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id, jsonb_build_object(
    'city', p.data->'city', 'styles', p.data->'styles', 'photo', p.data->'photo',
    'timezone', p.data->'timezone', 'instagram', p.data->'instagram',
    'tripCount', count(distinct own.trip_id),
    'connections', count(distinct peer.user_id)
  )
  from public.trip_members m
  join public.profiles p on p.user_id = m.user_id and p.data->>'shareTravelProfile' = 'true'
  left join public.trip_members own on own.user_id = m.user_id and own.rsvp in ('in', 'confirmed')
  left join public.trip_members peer on peer.trip_id = own.trip_id and peer.user_id <> m.user_id and peer.rsvp in ('in', 'confirmed')
  where m.trip_id = tid and m.rsvp <> 'out' and public.is_trip_member(tid)
  group by m.user_id, p.data;
$$;
revoke all on function public.get_trip_traveler_profiles(uuid) from public;
grant execute on function public.get_trip_traveler_profiles(uuid) to authenticated;
