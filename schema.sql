create table if not exists public.user_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  stylist text not null default '',
  personality text not null default 'Friendly',
  updated_at timestamptz not null default now()
);
create table if not exists public.style_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  styles text[] not null default '{}',
  fit text[] not null default '{}',
  likes text not null default '',
  dislikes text not null default '',
  about text not null default ''
);
alter table public.user_profiles enable row level security;
alter table public.style_profiles enable row level security;
drop policy if exists own_rows on public.user_profiles;
create policy own_rows on public.user_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_rows on public.style_profiles;
create policy own_rows on public.style_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_profiles, public.style_profiles to authenticated;
