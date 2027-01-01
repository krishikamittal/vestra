create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null, event text not null default '',
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  worn boolean not null default false
);
create table if not exists public.budgets (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month text not null, amount_paise bigint not null check (amount_paise >= 0),
  primary key (user_id, month)
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spent_on date not null, name text not null, category text not null,
  amount_paise bigint not null check (amount_paise > 0)
);
do $$ declare t text; begin
  foreach t in array array['plans','budgets','expenses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own on public.%I', t);
    execute format('create policy own on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
