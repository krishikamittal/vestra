alter table public.wardrobe_items add column if not exists subcategory text not null default '';
alter table public.wardrobe_items alter column category set default 'Tops';
update public.wardrobe_items set category = case category
  when 'Upper wear' then 'Tops'
  when 'Lower wear' then 'Bottoms'
  when 'One-piece' then 'Dresses'
  when 'Accessories' then 'Belts, scarves and hair'
  when 'Beauty' then 'Belts, scarves and hair'
  else category end;
