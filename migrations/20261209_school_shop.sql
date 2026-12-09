-- Boutique du lycée : catalogue partagé avec prix, stock et image de produit.
-- À exécuter une fois dans Supabase > SQL Editor pour une base existante.
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text,
  category text not null default 'Autres',
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "lecture boutique pour comptes connectés" on public.products;
create policy "lecture boutique pour comptes connectés" on public.products
  for select to authenticated using (true);

drop policy if exists "gestion boutique pour comptes connectés" on public.products;
create policy "gestion boutique pour comptes connectés" on public.products
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.products to authenticated;
