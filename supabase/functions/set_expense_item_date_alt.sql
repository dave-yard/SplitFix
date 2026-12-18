CREATE OR REPLACE FUNCTION public.set_expense_item_date_alt(p_item_id uuid, p_date date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$begin
  if p_date is null then
    raise exception 'Das Datum fehlt.';
  end if;

  if not exists (
    select 1
    from public.expense_items i
    join public.expense_lists l on l.id = i.list_id
    join public.groups g on g.id = l.group_id
    join public.group_members m on m.group_id = g.id
    where i.id = p_item_id
      and m.user_id = auth.uid()
      and l.status = 'open'
      and g.archived_at is null
  ) then
    raise exception 'Das Datum dieser Position darf nicht geändert werden.';
  end if;

  update public.expense_items
  set item_date = p_date
  where id = p_item_id;
end;$function$;
