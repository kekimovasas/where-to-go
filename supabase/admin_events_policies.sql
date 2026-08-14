alter table public.events enable row level security;

alter table public.events
add column if not exists start_time time;

drop policy if exists "Authenticated admins can read events"
on public.events;

create policy "Authenticated admins can read events"
on public.events
for select
to authenticated
using (true);

drop policy if exists "Authenticated admins can create events"
on public.events;

create policy "Authenticated admins can create events"
on public.events
for insert
to authenticated
with check (true);

drop policy if exists "Authenticated admins can update events"
on public.events;

create policy "Authenticated admins can update events"
on public.events
for update
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated admins can delete events"
on public.events;

create policy "Authenticated admins can delete events"
on public.events
for delete
to authenticated
using (true);

drop policy if exists "Authenticated admins can read categories"
on public.categories;

create policy "Authenticated admins can read categories"
on public.categories
for select
to authenticated
using (true);

drop policy if exists "Authenticated admins can create categories"
on public.categories;

create policy "Authenticated admins can create categories"
on public.categories
for insert
to authenticated
with check (true);

drop policy if exists "Authenticated admins can read places"
on public.places;

create policy "Authenticated admins can read places"
on public.places
for select
to authenticated
using (true);

drop policy if exists "Authenticated admins can create places"
on public.places;

create policy "Authenticated admins can create places"
on public.places
for insert
to authenticated
with check (true);
