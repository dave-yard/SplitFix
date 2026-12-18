CREATE OR REPLACE FUNCTION public.set_receipt_needs_review(p_expense_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_item public.expense_items%ROWTYPE; v_group_id uuid; v_list_status text;
BEGIN
  SELECT * INTO v_item FROM public.expense_items ei WHERE ei.id=p_expense_item_id FOR UPDATE;
  IF NOT FOUND OR v_item.processing_status <> 'processing' THEN RAISE EXCEPTION 'Receipt processing is no longer active.'; END IF;
  SELECT el.group_id,el.status INTO v_group_id,v_list_status FROM public.expense_lists el WHERE el.id=v_item.list_id;
  IF NOT FOUND OR v_list_status <> 'open' OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id=v_group_id AND g.archived_at IS NOT NULL) OR NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id=v_group_id AND gm.user_id=auth.uid() AND gm.membership_status <> 'removed' AND (gm.role='admin' OR gm.can_create_items OR gm.can_edit_items)) THEN RAISE EXCEPTION 'You are not allowed to perform this action on items.'; END IF;
  UPDATE public.expense_items SET processing_status='needs_review',updated_at=pg_catalog.now() WHERE id=p_expense_item_id AND amount_cents=0;
  IF NOT FOUND THEN RAISE EXCEPTION 'A receipt requiring review must not have a saved amount.'; END IF;
END;
$function$;
