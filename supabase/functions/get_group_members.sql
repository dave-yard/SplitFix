CREATE OR REPLACE FUNCTION public.get_group_members(p_group_id uuid)
 RETURNS TABLE(member_id uuid, member_user_id uuid, display_name text, member_email text, member_role text, can_create_items boolean, can_edit_items boolean, can_delete_items boolean, can_edit_splits boolean, can_close_lists boolean, membership_status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_group_member(p_group_id) THEN
    RAISE EXCEPTION 'You are not a member of this group.';
  END IF;

  RETURN QUERY
  SELECT
    gm.id,
    gm.user_id,
    gm.display_name,
    gm.email,
    gm.role,
    gm.can_create_items,
    gm.can_edit_items,
    gm.can_delete_items,
    gm.can_edit_splits,
    gm.can_close_lists,
    gm.membership_status
  FROM public.group_members AS gm
  WHERE gm.group_id = p_group_id
    AND gm.membership_status <> 'removed'
  ORDER BY (gm.role = 'admin') DESC, gm.display_name;
END;
$function$;
