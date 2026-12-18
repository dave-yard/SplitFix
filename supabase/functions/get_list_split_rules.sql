CREATE OR REPLACE FUNCTION public.get_list_split_rules(p_list_id uuid)
 RETURNS TABLE(item_id uuid, split_rule jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
  default_rule jsonb;
begin
  select el.group_id into target_group_id
  from public.expense_lists el
  where el.id = p_list_id;

  if target_group_id is null or not public.is_group_member(target_group_id) then
    raise exception 'The expense list does not exist.';
  end if;

  default_rule := public.get_group_split_default(target_group_id);

  return query
  select ei.id, coalesce(isr.split_rule, default_rule)
  from public.expense_items ei
  left join public.item_split isr on isr.item_id = ei.id
  where ei.list_id = p_list_id;
end;
$function$;
