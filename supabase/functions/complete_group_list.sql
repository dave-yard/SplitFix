CREATE OR REPLACE FUNCTION public.complete_group_list(p_list_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
  can_close_list boolean;
begin
  select gl.group_id
  into target_group_id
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
    raise exception 'You are not allowed to complete this list.';
  end if;

  update public.group_lists
  set
    status = 'completed',
    completed_at = pg_catalog.now(),
    completed_by = auth.uid()
  where id = p_list_id
    and status = 'open';

  if not found then
    raise exception 'The list is already completed.';
  end if;
end;
$function$;
