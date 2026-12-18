CREATE OR REPLACE FUNCTION public.get_my_groups()
 RETURNS TABLE(group_id uuid, group_name text, sort_nr integer, member_count bigint, current_user_is_admin boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    g.id,
    g.name,
    my_membership.sort_nr,
    count(all_members.id)::bigint,
    my_membership.role = 'admin'
  from public.groups g
  join public.group_members my_membership
    on my_membership.group_id = g.id
   and my_membership.user_id = (select auth.uid())
  join public.group_members all_members
    on all_members.group_id = g.id
  group by
    g.id,
    g.name,
    g.created_at,
    my_membership.role,
    my_membership.sort_nr
  order by my_membership.sort_nr, g.created_at desc, g.id;
$function$;
