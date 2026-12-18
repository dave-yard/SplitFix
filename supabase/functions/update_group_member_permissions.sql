CREATE OR REPLACE FUNCTION public.update_group_member_permissions(p_member_id uuid, p_can_create_items boolean, p_can_edit_items boolean, p_can_delete_items boolean, p_can_edit_splits boolean, p_can_close_lists boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
begin
  select gm.group_id into target_group_id
  from public.group_members gm
  where gm.id = p_member_id;

  if target_group_id is null
    or not public.is_group_admin(target_group_id) then
    raise exception 'Only group admins can change member permissions.';
  end if;

  update public.group_members
  set
    can_create_items = p_can_create_items,
    can_edit_items = p_can_edit_items,
    can_delete_items = p_can_delete_items,
    can_edit_splits = p_can_edit_splits,
    can_close_lists = p_can_close_lists
  where id = p_member_id
    and role = 'member';
end;
$function$;
