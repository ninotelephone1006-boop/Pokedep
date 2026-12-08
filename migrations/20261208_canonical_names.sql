-- Apply this once to an existing Objetdex project before deploying the updated app.
-- It separates the AI-chosen public base name from each player's collection label.
begin;

drop function if exists public.add_discovery(text, integer, text, text, uuid);
drop function if exists public.add_discovery(text, integer, text, text, uuid, text);

create function public.add_discovery(
  p_name text, p_rarity int, p_hash text, p_image text,
  p_item uuid default null, p_base_name text default null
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

commit;
