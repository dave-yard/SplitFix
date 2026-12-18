CREATE OR REPLACE FUNCTION public.set_group_split_default(p_group_id uuid, p_split_rule jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_group_admin(p_group_id) then
    raise exception 'Only group admins can change the group split default.';
  end if;

  if p_split_rule is null then
    delete from public.group_split_defaults
    where group_id = p_group_id;
    return;
  end if;

  perform public.validate_split_rule(p_group_id, p_split_rule, null);

  insert into public.group_split_defaults (group_id, split_rule, updated_at)
  values (p_group_id, p_split_rule, now())
  on conflict (group_id) do update
  set split_rule = excluded.split_rule,
      updated_at = excluded.updated_at;
end;
$function$;
