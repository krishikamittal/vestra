create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  image_path text not null,
  name text not null default 'New item',
  category text not null default 'Upper wear',
  colour text not null default '',
  pattern text not null default '',
  style text not null default '',
  occasion text not null default '',
  location text not null default '',
  price_paise bigint check (price_paise >= 0),
  favourite boolean not null default false,
  wear_count int not null default 0,
  last_worn date,
  created_at timestamptz not null default now()
);
alter table public.wardrobe_items enable row level security;
drop policy if exists own_items on public.wardrobe_items;
create policy own_items on public.wardrobe_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.wardrobe_items to authenticated;

insert into storage.buckets (id, name, public) values ('wardrobe', 'wardrobe', false) on conflict (id) do nothing;
drop policy if exists own_photos on storage.objects;
create policy own_photos on storage.objects for all to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
