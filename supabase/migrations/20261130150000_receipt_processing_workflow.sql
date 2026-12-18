CREATE OR REPLACE FUNCTION public.create_open_receipt_header(
  p_list_id uuid,
  p_item_date timestamp with time zone DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_group_id uuid;
  v_list_status text;
  v_receipt_id uuid;
  v_payer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT el.group_id, el.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS el
  WHERE el.id = p_list_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list does not exist.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.group_id = v_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
      AND (gm.role = 'admin' OR gm.can_create_items)
  ) THEN
    RAISE EXCEPTION 'You are not allowed to perform this action on items.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.groups AS g
    WHERE g.id = v_group_id
      AND g.archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived groups are read-only.';
  END IF;

  IF v_list_status <> 'open' THEN
    RAISE EXCEPTION 'Expense list status is not open: %', v_list_status;
  END IF;

  SELECT gm.id
    INTO v_payer_id
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id
    AND gm.user_id = auth.uid()
    AND gm.membership_status <> 'removed'
  ORDER BY (gm.membership_status = 'active') DESC, gm.id
  LIMIT 1;

  IF v_payer_id IS NULL THEN
    RAISE EXCEPTION 'The payer must be a member of this group.';
  END IF;

  INSERT INTO public.expense_items (
    list_id,
    name,
    amount_cents,
    paid_by_member_id,
    is_receipt,
    parent_item_id,
    item_date,
    processing_status,
    created_by
  )
  VALUES (
    p_list_id,
    'Bon',
    0,
    v_payer_id,
    TRUE,
    NULL,
    coalesce(p_item_date, pg_catalog.now()),
    'pending_upload',
    auth.uid()
  )
  RETURNING id INTO v_receipt_id;

  RETURN v_receipt_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_receipt_storage_path(
  p_expense_item_id uuid,
  p_storage_path text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
  v_expected_prefix text;
BEGIN
  SELECT *
    INTO v_item
  FROM public.expense_items AS ei
  WHERE ei.id = p_expense_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Receipt item not found.';
  END IF;

  IF NOT v_item.is_receipt OR v_item.parent_item_id IS NOT NULL THEN
    RAISE EXCEPTION 'The item is not a receipt header.';
  END IF;

  SELECT el.group_id, el.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS el
  WHERE el.id = v_item.list_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense list not found.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.group_id = v_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
      AND (gm.role = 'admin' OR gm.can_create_items)
  ) THEN
    RAISE EXCEPTION 'You are not allowed to perform this action on items.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.groups AS g
    WHERE g.id = v_group_id
      AND g.archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived groups are read-only.';
  END IF;

  IF v_list_status <> 'open' THEN
    RAISE EXCEPTION 'Expense list status is not open: %', v_list_status;
  END IF;

  IF char_length(btrim(coalesce(v_item.name, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Item name must contain between 1 and 120 characters.';
  END IF;

  IF v_item.paid_by_member_id IS NULL THEN
    IF v_item.parent_item_id IS NOT NULL THEN
      RAISE EXCEPTION 'The payer must be a member of this group.';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.id = v_item.paid_by_member_id
      AND gm.group_id = v_group_id
  ) THEN
    RAISE EXCEPTION 'The payer must be a member of this group.';
  END IF;

  IF p_storage_path IS NULL OR char_length(p_storage_path) > 1024 THEN
    RAISE EXCEPTION 'Invalid receipt storage path.';
  END IF;

  v_expected_prefix := v_item.list_id::text || '/' || v_item.id::text || '__';
  IF left(p_storage_path, char_length(v_expected_prefix)) <> v_expected_prefix
     OR position('/' IN substring(p_storage_path FROM char_length(v_expected_prefix) + 1)) > 0 THEN
    RAISE EXCEPTION 'Receipt storage path must be inside the list folder and start with the receipt item ID.';
  END IF;

  IF v_item.receipt_storage_path IS NOT NULL
     AND v_item.receipt_storage_path <> p_storage_path THEN
    RAISE EXCEPTION 'A different file is already linked to this receipt.';
  END IF;

  IF v_item.processing_status = 'processing' THEN
    RAISE EXCEPTION 'The receipt is currently being processed.';
  END IF;

  UPDATE public.expense_items
  SET receipt_storage_path = p_storage_path,
      processing_status = CASE
        WHEN v_item.processing_status IN ('pending_upload', 'uploaded')
          THEN 'uploaded'
        ELSE v_item.processing_status
      END,
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.start_receipt_processing(
  p_expense_item_id uuid,
  p_preview_only boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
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

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense list not found.';
  END IF;

  IF NOT EXISTS (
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

  IF EXISTS (
    SELECT 1
    FROM public.groups AS g
    WHERE g.id = v_group_id
      AND g.archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived groups are read-only.';
  END IF;

  IF v_list_status <> 'open' THEN
    RAISE EXCEPTION 'Expense list status is not open: %', v_list_status;
  END IF;

  IF v_item.receipt_storage_path IS NULL THEN
    RAISE EXCEPTION 'The receipt image has not been uploaded.';
  END IF;

  IF p_preview_only AND v_item.processing_status = 'completed_manual' THEN
    RETURN v_item.receipt_storage_path;
  END IF;

  IF v_item.processing_status = 'processing'
     AND v_item.updated_at < pg_catalog.now() - interval '5 minutes' THEN
    NULL;
  ELSIF v_item.processing_status NOT IN (
    'uploaded',
    'retry_required',
    'needs_review'
  ) THEN
    RAISE EXCEPTION 'The receipt cannot be processed from its current status.';
  END IF;

  IF v_item.amount_cents <> 0 THEN
    RAISE EXCEPTION 'A receipt with a saved amount must be previewed, not replaced.';
  END IF;

  UPDATE public.expense_items
  SET processing_status = 'processing',
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id;

  RETURN v_item.receipt_storage_path;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_receipt_retry_required(
  p_expense_item_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
BEGIN
  SELECT *
    INTO v_item
  FROM public.expense_items AS ei
  WHERE ei.id = p_expense_item_id
  FOR UPDATE;

  IF NOT FOUND OR v_item.processing_status <> 'processing' THEN
    RAISE EXCEPTION 'Receipt processing is no longer active.';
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

  UPDATE public.expense_items
  SET processing_status = 'retry_required',
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_receipt_needs_review(
  p_expense_item_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
BEGIN
  SELECT *
    INTO v_item
  FROM public.expense_items AS ei
  WHERE ei.id = p_expense_item_id
  FOR UPDATE;

  IF NOT FOUND OR v_item.processing_status <> 'processing' THEN
    RAISE EXCEPTION 'Receipt processing is no longer active.';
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

  UPDATE public.expense_items
  SET processing_status = 'needs_review',
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id
    AND amount_cents = 0;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A receipt requiring review must not have a saved amount.';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_receipt_manually(
  p_expense_item_id uuid,
  p_amount_cents bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

CREATE OR REPLACE FUNCTION public.complete_receipt_ai(
  p_expense_item_id uuid,
  p_name text,
  p_amount_cents bigint,
  p_item_date timestamp with time zone DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_confirm_manual_override boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
  v_payer_id uuid;
  v_child jsonb;
  v_child_name text;
  v_child_amount_text text;
  v_child_amount bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'The amount must be greater than zero.';
  END IF;

  IF char_length(btrim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Item name must contain between 1 and 120 characters.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Receipt sub-items must be an array.';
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

  IF v_item.processing_status = 'completed_ai' THEN
    RETURN;
  END IF;

  IF v_item.processing_status = 'completed_manual' THEN
    IF NOT p_confirm_manual_override THEN
      RAISE EXCEPTION 'A manual receipt amount requires explicit confirmation before replacement.';
    END IF;
  ELSIF v_item.processing_status = 'needs_review' THEN
    IF p_confirm_manual_override THEN
      RAISE EXCEPTION 'A receipt requiring review is not a manual override.';
    END IF;
  ELSIF v_item.processing_status <> 'processing' THEN
    RAISE EXCEPTION 'The receipt cannot be completed by AI from its current status.';
  END IF;

  SELECT gm.id
    INTO v_payer_id
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id
    AND gm.user_id = auth.uid()
    AND gm.membership_status <> 'removed'
  ORDER BY (gm.membership_status = 'active') DESC, gm.id
  LIMIT 1;

  IF v_payer_id IS NULL THEN
    RAISE EXCEPTION 'The payer must be a member of this group.';
  END IF;

  FOR v_child IN
    SELECT value
    FROM jsonb_array_elements(p_items) AS children(value)
  LOOP
    IF jsonb_typeof(v_child) <> 'object' THEN
      RAISE EXCEPTION 'Receipt sub-items are invalid.';
    END IF;

    v_child_name := btrim(coalesce(v_child ->> 'name', ''));
    v_child_amount_text := v_child ->> 'amountCents';

    IF char_length(v_child_name) NOT BETWEEN 1 AND 120
       OR v_child_amount_text IS NULL
       OR v_child_amount_text !~ '^-?[0-9]+$' THEN
      RAISE EXCEPTION 'Receipt sub-items are invalid.';
    END IF;

    v_child_amount := v_child_amount_text::bigint;
    IF v_child_amount = 0 THEN
      RAISE EXCEPTION 'The amount must be greater than zero.';
    END IF;

  END LOOP;

  IF v_item.processing_status = 'completed_manual' THEN
    DELETE FROM public.expense_items
    WHERE parent_item_id = p_expense_item_id;
  END IF;

  UPDATE public.expense_items
  SET name = btrim(p_name),
      amount_cents = p_amount_cents,
      item_date = coalesce(p_item_date, item_date),
      processing_status = 'completed_ai',
      updated_at = pg_catalog.now()
  WHERE id = p_expense_item_id;

  FOR v_child IN
    SELECT value
    FROM jsonb_array_elements(p_items) AS children(value)
  LOOP
    PERFORM public.create_expense_item_hierarchical(
      v_item.list_id,
      btrim(v_child ->> 'name'),
      (v_child ->> 'amountCents')::bigint,
      v_payer_id,
      NULL,
      FALSE,
      p_expense_item_id,
      coalesce(p_item_date, v_item.item_date)
    );
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_open_receipt_header(uuid, timestamp with time zone) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_receipt_processing(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_receipt_retry_required(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_receipt_needs_review(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_receipt_manually(uuid, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_receipt_ai(uuid, text, bigint, timestamp with time zone, jsonb, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_open_receipt_header(uuid, timestamp with time zone) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_receipt_processing(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_receipt_retry_required(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_receipt_needs_review(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_receipt_manually(uuid, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_receipt_ai(uuid, text, bigint, timestamp with time zone, jsonb, boolean) TO authenticated;
