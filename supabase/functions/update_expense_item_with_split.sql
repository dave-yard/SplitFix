CREATE OR REPLACE FUNCTION public.update_expense_item_with_split(p_item_id uuid, p_name text, p_amount_cents integer, p_paid_by_member_id uuid, p_split_rule jsonb DEFAULT NULL::jsonb, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  target_group_id uuid;
  target_amount_cents bigint;
begin
  select el.group_id, ei.amount_cents
  into target_group_id, target_amount_cents
  from public.expense_items ei
  join public.expense_lists el on el.id = ei.list_id
  where ei.id = p_item_id;

  if target_group_id is null then
    raise exception 'The item does not exist.';
  end if;

  if p_split_rule is not null then
    perform public.validate_split_rule(
      target_group_id,
      p_split_rule,
      target_amount_cents
    );
  end if;

  perform public.update_expense_item(
    p_item_id,
    p_name,
    p_amount_cents,
    p_paid_by_member_id,
    p_item_date
  );

  if p_split_rule is not null then
    perform public.save_item_split_rule(p_item_id, p_split_rule);
  end if;
end;
$function$;
