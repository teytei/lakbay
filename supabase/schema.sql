-- Lakbay: one row per trip, private to the account that created it.
-- Run this once in the Supabase SQL editor of your project.

create table if not exists public.lakbay_trips (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists lakbay_trips_user_idx on public.lakbay_trips (user_id);

-- Row level security: without these policies anyone holding the
-- publishable key could read every row.
alter table public.lakbay_trips enable row level security;

drop policy if exists lakbay_read_own   on public.lakbay_trips;
drop policy if exists lakbay_insert_own on public.lakbay_trips;
drop policy if exists lakbay_update_own on public.lakbay_trips;
drop policy if exists lakbay_delete_own on public.lakbay_trips;

create policy lakbay_read_own   on public.lakbay_trips for select to authenticated using (auth.uid() = user_id);
create policy lakbay_insert_own on public.lakbay_trips for insert to authenticated with check (auth.uid() = user_id);
create policy lakbay_update_own on public.lakbay_trips for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy lakbay_delete_own on public.lakbay_trips for delete to authenticated using (auth.uid() = user_id);

-- Signed-in users may use the table through the API; the policies above
-- limit each of them to their own rows. Signed-out visitors get nothing.
grant select, insert, update, delete on public.lakbay_trips to authenticated;
