CREATE OR REPLACE FUNCTION public.get_group_split_default(p_group_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'You are not a member of this group.';
  end if;

  return coalesce(
    (select gsd.split_rule
     from public.group_split_defaults gsd
     where gsd.group_id = p_group_id),
    '{"mode":"equal"}'::jsonb
  );
end;
$function$;
