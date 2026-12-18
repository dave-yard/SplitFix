CREATE OR REPLACE FUNCTION public.create_open_receipt_header(p_list_id uuid, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_group_id uuid; v_list_status text; v_receipt_id uuid; v_payer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  SELECT el.group_id, el.status INTO v_group_id, v_list_status FROM public.expense_lists el WHERE el.id = p_list_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The expense list does not exist.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = v_group_id AND gm.user_id = auth.uid() AND gm.membership_status <> 'removed' AND (gm.role = 'admin' OR gm.can_create_items)) THEN RAISE EXCEPTION 'You are not allowed to perform this action on items.'; END IF;
  IF EXISTS (SELECT 1 FROM public.groups g WHERE g.id = v_group_id AND g.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Archived groups are read-only.'; END IF;
  IF v_list_status <> 'open' THEN RAISE EXCEPTION 'Expense list status is not open: %', v_list_status; END IF;
  SELECT gm.id INTO v_payer_id FROM public.group_members gm WHERE gm.group_id = v_group_id AND gm.user_id = auth.uid() AND gm.membership_status <> 'removed' ORDER BY (gm.membership_status = 'active') DESC, gm.id LIMIT 1;
  IF v_payer_id IS NULL THEN RAISE EXCEPTION 'The payer must be a member of this group.'; END IF;
  INSERT INTO public.expense_items (list_id,name,amount_cents,paid_by_member_id,is_receipt,parent_item_id,item_date,processing_status,created_by)
  VALUES (p_list_id,'Bon',0,v_payer_id,TRUE,NULL,coalesce(p_item_date,pg_catalog.now()),'pending_upload',auth.uid()) RETURNING id INTO v_receipt_id;
  RETURN v_receipt_id;
END;
$function$;
