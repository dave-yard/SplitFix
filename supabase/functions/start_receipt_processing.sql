CREATE OR REPLACE FUNCTION public.start_receipt_processing(p_expense_item_id uuid, p_preview_only boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_item public.expense_items%ROWTYPE; v_group_id uuid; v_list_status text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT * INTO v_item FROM public.expense_items ei WHERE ei.id=p_expense_item_id FOR UPDATE;
  IF NOT FOUND OR NOT v_item.is_receipt OR v_item.parent_item_id IS NOT NULL THEN RAISE EXCEPTION 'Receipt item not found.'; END IF;
  SELECT el.group_id,el.status INTO v_group_id,v_list_status FROM public.expense_lists el WHERE el.id=v_item.list_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense list not found.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id=v_group_id AND gm.user_id=auth.uid() AND gm.membership_status <> 'removed' AND (gm.role='admin' OR gm.can_create_items OR gm.can_edit_items)) THEN RAISE EXCEPTION 'You are not allowed to perform this action on items.'; END IF;
  IF EXISTS (SELECT 1 FROM public.groups g WHERE g.id=v_group_id AND g.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Archived groups are read-only.'; END IF;
  IF v_list_status <> 'open' THEN RAISE EXCEPTION 'Expense list status is not open: %',v_list_status; END IF;
  IF v_item.receipt_storage_path IS NULL THEN RAISE EXCEPTION 'The receipt image has not been uploaded.'; END IF;
  IF p_preview_only AND v_item.processing_status='completed_manual' THEN RETURN v_item.receipt_storage_path; END IF;
  IF v_item.processing_status='processing' AND v_item.updated_at < pg_catalog.now()-interval '5 minutes' THEN NULL;
  ELSIF v_item.processing_status NOT IN ('uploaded','retry_required','needs_review') THEN RAISE EXCEPTION 'The receipt cannot be processed from its current status.'; END IF;
  IF v_item.amount_cents <> 0 THEN RAISE EXCEPTION 'A receipt with a saved amount must be previewed, not replaced.'; END IF;
  UPDATE public.expense_items SET processing_status='processing',updated_at=pg_catalog.now() WHERE id=p_expense_item_id;
  RETURN v_item.receipt_storage_path;
END;
$function$;
