alter table public.style_profiles
  add column if not exists skin_tone text not null default '',
  add column if not exists undertone text not null default '',
  add column if not exists height text not null default '',
  add column if not exists hair text not null default '',
  add column if not exists measurements text not null default '';
