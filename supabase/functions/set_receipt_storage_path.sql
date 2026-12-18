CREATE OR REPLACE FUNCTION public.set_receipt_storage_path(p_expense_item_id uuid, p_storage_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_item public.expense_items%ROWTYPE; v_group_id uuid; v_list_status text; v_expected_prefix text;
BEGIN
  SELECT * INTO v_item FROM public.expense_items ei WHERE ei.id = p_expense_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Receipt item not found.'; END IF;
  IF NOT v_item.is_receipt OR v_item.parent_item_id IS NOT NULL THEN RAISE EXCEPTION 'The item is not a receipt header.'; END IF;
  SELECT el.group_id,el.status INTO v_group_id,v_list_status FROM public.expense_lists el WHERE el.id = v_item.list_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense list not found.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id=v_group_id AND gm.user_id=auth.uid() AND gm.membership_status <> 'removed' AND (gm.role='admin' OR gm.can_create_items)) THEN RAISE EXCEPTION 'You are not allowed to perform this action on items.'; END IF;
  IF EXISTS (SELECT 1 FROM public.groups g WHERE g.id=v_group_id AND g.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Archived groups are read-only.'; END IF;
  IF v_list_status <> 'open' THEN RAISE EXCEPTION 'Expense list status is not open: %',v_list_status; END IF;
  IF char_length(btrim(coalesce(v_item.name,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Item name must contain between 1 and 120 characters.'; END IF;
  IF v_item.paid_by_member_id IS NULL THEN
    IF v_item.parent_item_id IS NOT NULL THEN RAISE EXCEPTION 'The payer must be a member of this group.'; END IF;
  ELSIF NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.id=v_item.paid_by_member_id AND gm.group_id=v_group_id) THEN RAISE EXCEPTION 'The payer must be a member of this group.'; END IF;
  IF p_storage_path IS NULL OR char_length(p_storage_path)>1024 THEN RAISE EXCEPTION 'Invalid receipt storage path.'; END IF;
  v_expected_prefix := v_item.list_id::text || '/' || v_item.id::text || '__';
  IF left(p_storage_path,char_length(v_expected_prefix)) <> v_expected_prefix OR position('/' IN substring(p_storage_path FROM char_length(v_expected_prefix)+1))>0 THEN RAISE EXCEPTION 'Receipt storage path must be inside the list folder and start with the receipt item ID.'; END IF;
  IF v_item.receipt_storage_path IS NOT NULL AND v_item.receipt_storage_path <> p_storage_path THEN RAISE EXCEPTION 'A different file is already linked to this receipt.'; END IF;
  IF v_item.processing_status='processing' THEN RAISE EXCEPTION 'The receipt is currently being processed.'; END IF;
  UPDATE public.expense_items SET receipt_storage_path=p_storage_path,processing_status=CASE WHEN v_item.processing_status IN ('pending_upload','uploaded') THEN 'uploaded' ELSE v_item.processing_status END,updated_at=pg_catalog.now() WHERE id=p_expense_item_id;
END;
$function$;
