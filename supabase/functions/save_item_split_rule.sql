CREATE OR REPLACE FUNCTION public.save_item_split_rule(p_item_id uuid, p_split_rule jsonb)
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

  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = auth.uid()
      and (gm.role = 'admin' or gm.can_edit_splits)
  ) then
    raise exception 'You are not allowed to edit item splits.';
  end if;

  perform public.validate_split_rule(
    target_group_id,
    p_split_rule,
    target_amount_cents
  );

  insert into public.item_split (item_id, split_rule, updated_at)
  values (p_item_id, p_split_rule, now())
  on conflict (item_id) do update
  set split_rule = excluded.split_rule,
      updated_at = excluded.updated_at;
end;
$function$;
