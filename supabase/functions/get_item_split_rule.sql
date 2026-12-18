CREATE OR REPLACE FUNCTION public.get_item_split_rule(p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
begin
  select el.group_id into target_group_id
  from public.expense_items ei
  join public.expense_lists el on el.id = ei.list_id
  where ei.id = p_item_id;

  if target_group_id is null or not public.is_group_member(target_group_id) then
    raise exception 'The item does not exist.';
  end if;

  return coalesce(
    (select isr.split_rule from public.item_split isr
     where isr.item_id = p_item_id),
    public.get_group_split_default(target_group_id)
  );
end;
$function$;
