-- =====================================================================
-- Objetdex : schéma Supabase (à coller dans SQL Editor puis "Run")
-- =====================================================================

-- 1) Tables --------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null unique check (pseudo ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar_url text,
  created_at timestamptz not null default now()
);

create sequence public.item_number_seq start 1;

create table public.items (                      -- le Pokédex public (1 ligne = 1 numéro)
  id uuid primary key default gen_random_uuid(),
  number int not null unique default nextval('public.item_number_seq'),
  name text not null,
  base_rarity int not null check (base_rarity between 1 and 5),  -- rareté « réelle » estimée par l'IA
  hash text not null,                                              -- empreinte visuelle (dHash)
  image_url text not null,
  discoverer uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.discoveries (                -- collection de chaque joueur
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  custom_name text not null,
  image_url text not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_id)
);
create index on public.discoveries (item_id);

-- 2) Profil créé automatiquement à la première connexion Google ----
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, pseudo, avatar_url)
  values (
    new.id,
    regexp_replace(lower(coalesce(split_part(new.raw_user_meta_data->>'name',' ',1),'')),'[^a-z0-9]','','g')
      || floor(random()*9000+1000)::int,
    new.raw_user_meta_data->>'avatar_url');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) Ajout atomique d'une découverte (numéro attribué côté serveur) -
create function public.add_discovery(
  p_name text, p_rarity int, p_hash text, p_image text, p_item uuid default null, p_base_name text default null
) returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_item public.items;
  v_new boolean := false;
  v_rows int;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if p_item is not null then select * into v_item from public.items where id = p_item; end if;
  if v_item.id is null then
    insert into public.items (name, base_rarity, hash, image_url, discoverer)
    values (left(trim(coalesce(nullif(trim(p_base_name),''),p_name)),40), greatest(1,least(5,p_rarity)), p_hash, p_image, v_uid)
    returning * into v_item;
    v_new := true;
  end if;
  insert into public.discoveries (user_id, item_id, custom_name, image_url)
  values (v_uid, v_item.id, left(trim(p_name),40), p_image)
  on conflict (user_id, item_id) do nothing;
  get diagnostics v_rows = row_count;
  return json_build_object('item_id', v_item.id, 'number', v_item.number,
                           'is_new', v_new, 'already_owned', v_rows = 0);
end $$;
revoke all on function public.add_discovery(text, integer, text, text, uuid, text) from public, anon;
grant execute on function public.add_discovery(text, integer, text, text, uuid, text) to authenticated;

-- 4) Vues : rareté dynamique = rareté IA - floor(log2(nb de joueurs))
create view public.items_public as
select i.id, i.number, i.name, i.base_rarity, i.hash, i.image_url, i.created_at,
       p.pseudo as discoverer,
       (select count(*) from public.discoveries d where d.item_id = i.id)::int as finders
from public.items i left join public.profiles p on p.id = i.discoverer;

create view public.leaderboard as
with lv as (
  select id, greatest(1, base_rarity - floor(log(2::numeric, greatest(finders,1)::numeric))::int) as lvl,
         discoverer
  from (select i.id, i.base_rarity, i.discoverer,
               (select count(*) from public.discoveries d where d.item_id = i.id) as finders
        from public.items i) x
)
select p.id, p.pseudo, p.avatar_url,
       count(d.id)::int as total,
       count(*) filter (where lv.discoverer = p.id)::int as firsts,
       count(*) filter (where lv.lvl >= 4)::int as rares,
       coalesce(sum(lv.lvl),0)::int as score
from public.profiles p
join public.discoveries d on d.user_id = p.id
join lv on lv.id = d.item_id
group by p.id
order by score desc, total desc;

-- 5) Row Level Security --------------------------------------------
alter table public.profiles    enable row level security;
alter table public.items       enable row level security;
alter table public.discoveries enable row level security;

create policy "lecture profils"      on public.profiles    for select to authenticated using (true);
create policy "maj de son profil"    on public.profiles    for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "lecture items"        on public.items       for select to authenticated using (true);
create policy "lecture découvertes"  on public.discoveries for select to authenticated using (true);
-- Aucune policy d'insertion : tout passe par add_discovery() (security definer).

grant select on public.items_public, public.leaderboard to authenticated;

-- 6) Storage : bucket public, 300 Ko max, WebP/PNG uniquement ------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cutouts','cutouts', true, 307200, array['image/webp','image/png'])
on conflict (id) do nothing;

create policy "upload dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'cutouts' and (storage.foldername(name))[1] = auth.uid()::text);
-- Lecture publique : assurée par le bucket public (URL publique).
