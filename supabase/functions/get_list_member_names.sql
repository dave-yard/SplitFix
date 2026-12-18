CREATE OR REPLACE FUNCTION public.get_list_member_names(p_list_id uuid)
 RETURNS TABLE(member_id uuid, display_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT s.member_id, s.display_name
  FROM public.expense_lists AS l
  JOIN public.expense_list_member_names AS s ON s.list_id = l.id
  WHERE l.id = p_list_id
    AND l.status <> 'open'
    AND public.is_group_member(l.group_id)
  UNION ALL
  SELECT gm.id, gm.display_name
  FROM public.expense_lists AS l
  JOIN public.group_members AS gm ON gm.group_id = l.group_id
  WHERE l.id = p_list_id
    AND l.status = 'open'
    AND public.is_group_member(l.group_id)
    AND (
      gm.membership_status <> 'removed'
      OR EXISTS (
        SELECT 1
        FROM public.expense_items AS e
        WHERE e.list_id = l.id
          AND e.paid_by_member_id = gm.id
      )
    );
$function$;
