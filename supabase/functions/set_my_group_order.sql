CREATE OR REPLACE FUNCTION public.set_my_group_order(p_group_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  current_user_id uuid := auth.uid();
  membership_count bigint;
  requested_count bigint;
  distinct_requested_count bigint;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  if p_group_ids is null then
    raise exception 'A group order is required.';
  end if;

  select count(*)
  into membership_count
  from public.group_members gm
  where gm.user_id = current_user_id;

  select count(*), count(distinct requested.group_id)
  into requested_count, distinct_requested_count
  from unnest(p_group_ids) as requested(group_id);

  if requested_count <> membership_count
     or distinct_requested_count <> requested_count
     or exists (
       select 1
       from unnest(p_group_ids) as requested(group_id)
       where not exists (
         select 1
         from public.group_members gm
         where gm.user_id = current_user_id
           and gm.group_id = requested.group_id
       )
     ) then
    raise exception 'The group order must contain each of your groups exactly once.';
  end if;

  update public.group_members gm
  set sort_nr = requested.ordinality::integer - 1
  from unnest(p_group_ids) with ordinality as requested(group_id, ordinality)
  where gm.user_id = current_user_id
    and gm.group_id = requested.group_id;
end;
$function$;
