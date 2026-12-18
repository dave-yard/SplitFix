CREATE OR REPLACE FUNCTION public.complete_receipt_manually(p_expense_item_id uuid, p_amount_cents bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'The amount must be greater than zero.';
  END IF;

  SELECT *
    INTO v_item
  FROM public.expense_items AS ei
  WHERE ei.id = p_expense_item_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_item.is_receipt OR v_item.parent_item_id IS NOT NULL THEN
    RAISE EXCEPTION 'Receipt item not found.';
  END IF;

  SELECT el.group_id, el.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS el
  WHERE el.id = v_item.list_id;

  IF NOT FOUND
     OR v_list_status <> 'open'
     OR EXISTS (
       SELECT 1
       FROM public.groups AS g
       WHERE g.id = v_group_id
         AND g.archived_at IS NOT NULL
     )
     OR NOT EXISTS (
       SELECT 1
       FROM public.group_members AS gm
       WHERE gm.group_id = v_group_id
         AND gm.user_id = auth.uid()
         AND gm.membership_status <> 'removed'
         AND (
           gm.role = 'admin'
           OR gm.can_create_items
           OR gm.can_edit_items
         )
     ) THEN
    RAISE EXCEPTION 'You are not allowed to perform this action on items.';
  END IF;

  IF v_item.processing_status NOT IN (
    'retry_required',
    'needs_review',
    'completed_manual'
  ) THEN
    RAISE EXCEPTION 'The receipt cannot be completed manually from its current status.';
  END IF;

  UPDATE public.expense_items
  SET amount_cents = p_amount_cents,
      processing_status = 'completed_manual',
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id;
END;
$function$;
