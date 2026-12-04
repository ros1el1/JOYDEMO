create table public.idea_extraction_rate (
  user_id uuid primary key references auth.users(id) on delete cascade,
  request_count integer not null,
  window_started timestamptz not null
);
alter table public.idea_extraction_rate enable row level security;
revoke all on public.idea_extraction_rate from anon, authenticated;

create function public.consume_idea_extraction_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.idea_extraction_rate values(auth.uid(), 1, now())
    on conflict (user_id) do update set
      request_count = case when idea_extraction_rate.window_started < now() - interval '1 hour' then 1 else least(idea_extraction_rate.request_count + 1, 11) end,
      window_started = case when idea_extraction_rate.window_started < now() - interval '1 hour' then now() else idea_extraction_rate.window_started end
    returning request_count into used;
  return used <= 10;
end;
$$;
revoke all on function public.consume_idea_extraction_request() from public;
grant execute on function public.consume_idea_extraction_request() to authenticated;
