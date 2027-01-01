create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null, makeup text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.outfit_items (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  primary key (outfit_id, item_id)
);
create table if not exists public.stylist_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user','stylist')),
  body text not null, outfits jsonb not null default '[]',
  created_at timestamptz not null default now()
);
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.stylist_messages enable row level security;
drop policy if exists own on public.outfits;
create policy own on public.outfits for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own on public.stylist_messages;
create policy own on public.stylist_messages for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own on public.outfit_items;
create policy own on public.outfit_items for all to authenticated
  using (exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = auth.uid()))
  with check (exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = auth.uid())
    and exists (select 1 from public.wardrobe_items w where w.id = item_id and w.user_id = auth.uid()));
grant select, insert, update, delete on public.outfits, public.outfit_items, public.stylist_messages to authenticated;
