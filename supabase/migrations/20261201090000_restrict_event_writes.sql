begin;

alter table public.events enable row level security;

drop policy if exists "Event insert" on public.events;
drop policy if exists "Event update" on public.events;
drop policy if exists "Event delete" on public.events;

revoke all privileges on table public.events from public, anon, authenticated;
grant select on table public.events to anon, authenticated;
grant insert, update, delete on table public.events to authenticated;

drop policy if exists "Authenticated admins can create events" on public.events;
drop policy if exists "Authenticated admins can update events" on public.events;
drop policy if exists "Authenticated admins can delete events" on public.events;

create policy "Authenticated admins can create events" on public.events
  for insert to authenticated
  with check ((select auth.jwt()) -> 'app_metadata' -> 'is_admin' = 'true'::jsonb);
create policy "Authenticated admins can update events" on public.events
  for update to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'is_admin' = 'true'::jsonb)
  with check ((select auth.jwt()) -> 'app_metadata' -> 'is_admin' = 'true'::jsonb);
create policy "Authenticated admins can delete events" on public.events
  for delete to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'is_admin' = 'true'::jsonb);

commit;
