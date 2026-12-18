CREATE OR REPLACE FUNCTION public.set_expense_item_date(p_item_id uuid, p_date timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  update public.expense_items
  set item_date = p_date,
      updated_at = now()
  where id = p_item_id;
end;
$function$;
