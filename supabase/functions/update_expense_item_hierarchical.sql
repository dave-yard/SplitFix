CREATE OR REPLACE FUNCTION public.update_expense_item_hierarchical(p_item_id uuid, p_name text, p_amount_cents integer, p_paid_by_member_id uuid, p_split_rule jsonb DEFAULT NULL::jsonb, p_is_receipt boolean DEFAULT false, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_sync_children_paid_by boolean DEFAULT true, p_comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  current_item public.expense_items%ROWTYPE;
  target_group_id uuid;
  effective_payer_id uuid;
  preserve_null_payer boolean := false;
BEGIN
  SELECT * INTO current_item
  FROM public.expense_items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item not found.';
  END IF;

  IF p_paid_by_member_id IS NULL
     AND (NOT coalesce(p_is_receipt, false) OR current_item.parent_item_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Only a top-level receipt may omit the payer.';
  END IF;

  IF coalesce(p_is_receipt, false) <> current_item.is_receipt THEN
    IF current_item.parent_item_id IS NOT NULL THEN
      RAISE EXCEPTION 'A sub-item cannot be a receipt.';
    END IF;
    IF current_item.is_receipt AND EXISTS (
      SELECT 1
      FROM public.expense_items AS child
      WHERE child.parent_item_id = p_item_id
        AND NOT child.is_payer_allocation
    ) THEN
      RAISE EXCEPTION 'A receipt with sub-items cannot become a single item.';
    END IF;
  END IF;

  effective_payer_id := p_paid_by_member_id;
  IF effective_payer_id IS NULL THEN
    SELECT l.group_id INTO target_group_id
    FROM public.expense_lists AS l
    WHERE l.id = current_item.list_id;

    preserve_null_payer := true;

    SELECT gm.id INTO effective_payer_id
    FROM public.group_members AS gm
    WHERE gm.group_id = target_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
    ORDER BY (gm.membership_status = 'active') DESC, gm.sort_nr, gm.id::text
    LIMIT 1;

    IF effective_payer_id IS NULL THEN
      RAISE EXCEPTION 'The current user must be a group member to be set as payer.';
    END IF;
  END IF;

  PERFORM public.update_expense_item_with_split(
    p_item_id, p_name, p_amount_cents, effective_payer_id, p_split_rule, p_item_date
  );

  UPDATE public.expense_items
  SET is_receipt = coalesce(p_is_receipt, false),
      paid_by_member_id = CASE WHEN preserve_null_payer THEN NULL ELSE effective_payer_id END,
      updated_at = pg_catalog.now()
  WHERE id = p_item_id;

  IF coalesce(p_is_receipt, false)
     AND p_sync_children_paid_by
     AND p_paid_by_member_id IS NOT NULL THEN
    UPDATE public.expense_items
    SET paid_by_member_id = p_paid_by_member_id,
        updated_at = pg_catalog.now()
    WHERE parent_item_id = p_item_id
      AND NOT is_payer_allocation
      AND paid_by_member_id IS DISTINCT FROM p_paid_by_member_id;
  END IF;

  PERFORM public.reconcile_receipt_payer_allocations(
    coalesce(current_item.parent_item_id, p_item_id)
  );

  IF p_comment IS NOT NULL THEN
    UPDATE public.expense_items
    SET comment = NULLIF(btrim(p_comment), ''),
        updated_at = pg_catalog.now()
    WHERE id = p_item_id;
  END IF;
END;
$function$;
