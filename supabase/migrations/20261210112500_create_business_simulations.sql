create table if not exists public.simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 140),
  inputs jsonb not null default '{}'::jsonb,
  results jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists simulations_user_created_at_idx
  on public.simulations (user_id, created_at desc);

alter table public.simulations enable row level security;

drop policy if exists "Users can read own simulations" on public.simulations;
create policy "Users can read own simulations"
  on public.simulations for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own simulations" on public.simulations;
create policy "Users can create own simulations"
  on public.simulations for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own simulations" on public.simulations;
create policy "Users can delete own simulations"
  on public.simulations for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.simulations to authenticated;
