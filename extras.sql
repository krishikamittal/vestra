alter table public.outfits add column if not exists favourite boolean not null default false;
create table if not exists public.wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, url text not null default '',
  price_paise bigint check (price_paise >= 0),
  bought boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.wishlist enable row level security;
drop policy if exists own on public.wishlist;
create policy own on public.wishlist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.wishlist to authenticated;
