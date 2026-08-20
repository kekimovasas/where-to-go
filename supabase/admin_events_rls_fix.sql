-- RLS policies for the admin panel.
-- Run this file in Supabase SQL Editor.
-- It keeps RLS enabled and allows only signed-in Supabase Auth users
-- to create, update and delete events.

alter table public.events enable row level security;

grant select, insert, update, delete
on table public.events
to authenticated;

drop policy if exists "Authenticated admins can read events"
on public.events;

create policy "Authenticated admins can read events"
on public.events
for select
to authenticated
using (auth.role() = 'authenticated');

drop policy if exists "Authenticated admins can create events"
on public.events;

create policy "Authenticated admins can create events"
on public.events
for insert
to authenticated
with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admins can update events"
on public.events;

create policy "Authenticated admins can update events"
on public.events
for update
to authenticated
using (auth.role() = 'authenticated')
with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admins can delete events"
on public.events;

create policy "Authenticated admins can delete events"
on public.events
for delete
to authenticated
using (auth.role() = 'authenticated');

-- Diagnostic query. Run after the policies above to verify the result.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'events'
order by policyname;
