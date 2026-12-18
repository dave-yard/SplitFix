CREATE OR REPLACE FUNCTION public.mark_group_list_paid(p_list_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
  target_status text;
  target_is_paid boolean;
  can_close_list boolean;
begin
  select gl.group_id, gl.status, gl.is_paid
  into target_group_id, target_status, target_is_paid
  from public.group_lists gl
  where gl.id = p_list_id;

  if target_group_id is null then
    raise exception 'The list does not exist.';
  end if;

  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = auth.uid()
      and (gm.role = 'admin' or gm.can_close_lists)
  ) into can_close_list;

  if not can_close_list then
    raise exception 'You are not allowed to mark this list as paid.';
  end if;

  if target_status <> 'completed' then
    raise exception 'Only completed lists can be marked as paid.';
  end if;

  if target_is_paid then
    raise exception 'The list is already marked as paid.';
  end if;

  update public.group_lists
  set
    is_paid = true,
    paid_at = pg_catalog.now(),
    paid_by = auth.uid()
  where id = p_list_id
    and is_paid = false;

  if not found then
    raise exception 'The list is already marked as paid.';
  end if;
end;
$function$;
