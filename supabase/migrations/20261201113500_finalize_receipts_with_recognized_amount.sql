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
