CREATE OR REPLACE FUNCTION public.get_my_archived_groups()
 RETURNS TABLE(group_id uuid, archived_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select distinct g.id, g.archived_at
  from public.groups g
  join public.group_members gm on gm.group_id = g.id
  where gm.user_id = auth.uid()
    and g.archived_at is not null;
$function$;
