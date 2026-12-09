-- Menu de gestion réservé aux administrateurs + réglages partagés de la boutique.
-- Idempotent : à exécuter une fois dans Supabase > SQL Editor.

begin;

-- 1. Produits (avec icône personnalisée et visibilité) ---------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text,
  category text not null default 'Autres',
  price numeric(10,2) not null default 0 check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  emoji text,
  visible boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists emoji text;
alter table public.products add column if not exists visible boolean not null default true;

-- 2. Équipe des administrateurs ------------------------------------------
create table if not exists public.admins (
  email text primary key
    check (email = lower(trim(email)) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- 3. Fonction is_admin() : lisible par les connectés, lecture interne -----
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4. Réglages partagés de la boutique -------------------------------------
create table if not exists public.shop_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.shop_settings enable row level security;

-- 5. Politiques RLS --------------------------------------------------------
alter table public.products enable row level security;

drop policy if exists "lecture boutique pour comptes connectés" on public.products;
create policy "lecture boutique pour comptes connectés" on public.products
  for select to authenticated using (visible = true or public.is_admin());

drop policy if exists "gestion boutique pour comptes connectés" on public.products;
drop policy if exists "gestion boutique réservée aux administrateurs" on public.products;
create policy "gestion boutique réservée aux administrateurs" on public.products
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins lisibles par les comptes connectés" on public.admins;
create policy "admins lisibles par les comptes connectés" on public.admins
  for select to authenticated using (true);

drop policy if exists "admins gérés par les administrateurs" on public.admins;
create policy "admins gérés par les administrateurs" on public.admins
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "réglages lisibles par les comptes connectés" on public.shop_settings;
create policy "réglages lisibles par les comptes connectés" on public.shop_settings
  for select to authenticated using (true);

drop policy if exists "réglages modifiables par les administrateurs" on public.shop_settings;
create policy "réglages modifiables par les administrateurs" on public.shop_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.admins to authenticated;
grant select, insert, update, delete on public.shop_settings to authenticated;

-- 6. Premier administrateur ------------------------------------------------
insert into public.admins (email) values ('ninotelephone1006@gmail.com')
on conflict (email) do nothing;

commit;
