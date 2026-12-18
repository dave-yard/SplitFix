CREATE OR REPLACE FUNCTION public.create_expense_item_with_split(p_list_id uuid, p_name text, p_amount_cents bigint, p_paid_by_member_id uuid, p_split_rule jsonb DEFAULT NULL::jsonb, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_item_id uuid;
  target_group_id uuid;
  resolved_rule jsonb;
begin
  new_item_id := public.create_expense_item(
    p_list_id,
    p_name,
    p_amount_cents,
    p_paid_by_member_id,
    p_item_date
  );

  select el.group_id into target_group_id
  from public.expense_lists el
  where el.id = p_list_id;

  resolved_rule := public.get_group_split_default(target_group_id);
  if p_split_rule is not null then
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = target_group_id
        and gm.user_id = auth.uid()
        and (gm.role = 'admin' or gm.can_edit_splits)
    ) then
      raise exception 'You are not allowed to edit item splits.';
    end if;
    resolved_rule := p_split_rule;
  end if;

  perform public.validate_split_rule(
    target_group_id,
    resolved_rule,
    p_amount_cents
  );

  insert into public.item_split (item_id, split_rule, updated_at)
  values (new_item_id, resolved_rule, now());

  return new_item_id;
end;
$function$;
