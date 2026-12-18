CREATE OR REPLACE FUNCTION public.delete_expense_item(p_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  target_group_id uuid;
  target_status text;
  target_parent_id uuid;
BEGIN
  SELECT l.group_id, l.status, e.parent_item_id
  INTO target_group_id, target_status, target_parent_id
  FROM public.expense_items AS e
  JOIN public.expense_lists AS l ON l.id = e.list_id
  WHERE e.id = p_item_id;

  IF target_group_id IS NULL THEN
    RAISE EXCEPTION 'The item does not exist.';
  END IF;

  PERFORM public.assert_expense_item_write(
    target_group_id, target_status, 'delete', NULL, NULL, NULL
  );

  DELETE FROM public.expense_items WHERE id = p_item_id;

  IF target_parent_id IS NOT NULL THEN
    PERFORM public.reconcile_receipt_payer_allocations(target_parent_id);
  END IF;
END;
$function$;
