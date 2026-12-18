CREATE OR REPLACE FUNCTION public.admin_sync_receipt_child_payers(p_parent_item_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_group_id uuid;
  v_list_status text;
  v_archived_at timestamp with time zone;
  v_parent_payer_member_id uuid;
  v_is_receipt boolean;
  v_rows_updated integer;
BEGIN
  SELECT l.group_id,
         l.status,
         g.archived_at,
         e.paid_by_member_id,
         e.is_receipt
  INTO v_group_id,
       v_list_status,
       v_archived_at,
       v_parent_payer_member_id,
       v_is_receipt
  FROM public.expense_items AS e
  JOIN public.expense_lists AS l ON l.id = e.list_id
  JOIN public.groups AS g ON g.id = l.group_id
  WHERE e.id = p_parent_item_id
  FOR UPDATE OF e, l;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Receipt item not found.';
  END IF;

  IF NOT public.is_group_admin(v_group_id) THEN
    RAISE EXCEPTION 'Only a group admin may synchronize receipt child payers.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_receipt THEN
    RAISE EXCEPTION 'The selected item is not a receipt.';
  END IF;

  IF v_archived_at IS NOT NULL OR v_list_status <> 'open' THEN
    RAISE EXCEPTION 'Only receipts in open, non-archived lists can be changed.';
  END IF;

  IF v_parent_payer_member_id IS NULL THEN
    RAISE EXCEPTION 'This receipt is marked as split; its child payers must remain independent.';
  END IF;

  UPDATE public.expense_items
  SET paid_by_member_id = v_parent_payer_member_id,
      updated_at = pg_catalog.now()
  WHERE parent_item_id = p_parent_item_id
    AND paid_by_member_id IS DISTINCT FROM v_parent_payer_member_id;

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
  RETURN v_rows_updated;
END;
$function$;
