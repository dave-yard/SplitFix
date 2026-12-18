CREATE OR REPLACE FUNCTION public.apply_item_hierarchy(p_item_id uuid, p_list_id uuid, p_is_receipt boolean, p_parent_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_parent_item_id is not null then
    if p_is_receipt then
      raise exception 'A sub-item cannot be a receipt.';
    end if;
    if not exists (
      select 1
      from public.expense_items parent
      where parent.id = p_parent_item_id
        and parent.list_id = p_list_id
        and parent.is_receipt
    ) then
      raise exception 'The parent item must be a receipt of the same list.';
    end if;
  end if;

  update public.expense_items
  set is_receipt = coalesce(p_is_receipt, false),
      parent_item_id = p_parent_item_id
  where id = p_item_id;
end;
$function$;
