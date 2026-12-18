CREATE OR REPLACE FUNCTION public.is_group_admin(p_group_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT session_user = 'postgres'
    OR EXISTS (
      SELECT 1
      FROM public.group_members AS gm
      WHERE gm.group_id = p_group_id
        AND gm.user_id = (SELECT auth.uid())
        AND gm.role = 'admin'
        AND gm.membership_status <> 'removed'
    );
$function$;
