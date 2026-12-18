CREATE OR REPLACE FUNCTION public.transfer_expense_item_to_list(p_source_item_id uuid, p_target_list_id uuid DEFAULT NULL::uuid, p_new_list_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_source record;
  v_target_group_id uuid;
  v_target_status text;
  v_target_list_id uuid;
  v_actor_member_id uuid;
  v_transfer_id uuid := pg_catalog.gen_random_uuid();
  v_item record;
  v_offset_parent_id uuid;
  v_target_parent_id uuid;
  v_offset_item_id uuid;
  v_target_item_id uuid;
  v_offset_root_id uuid;
  v_target_root_id uuid;
  v_check_payer_id uuid;
  v_children_total bigint;
  v_source_count integer := 0;
BEGIN
  SELECT e.id, e.list_id, e.name, e.amount_cents, e.paid_by_member_id,
         e.is_receipt, e.parent_item_id, e.item_date,
         l.group_id AS group_id, l.status AS list_status,
         g.archived_at
    INTO v_source
  FROM public.expense_items AS e
  JOIN public.expense_lists AS l ON l.id = e.list_id
  JOIN public.groups AS g ON g.id = l.group_id
  WHERE e.id = p_source_item_id
  FOR UPDATE OF e, l;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The source expense item does not exist.';
  END IF;
  IF v_source.list_status <> 'open' THEN
    RAISE EXCEPTION 'Only items from open expense lists can be transferred.';
  END IF;
  IF v_source.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Archived groups are read-only.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.expense_items AS e
    WHERE e.id = p_source_item_id AND e.is_payer_allocation
  ) THEN
    RAISE EXCEPTION 'Generated payer-allocation items cannot be transferred directly.';
  END IF;

  PERFORM e.id
  FROM public.expense_items AS e
  WHERE e.id = p_source_item_id
     OR (e.parent_item_id = p_source_item_id AND NOT e.is_payer_allocation)
  ORDER BY e.id
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.expense_items AS e
    JOIN public.expense_item_transfer_pairs AS t
      ON t.source_item_id = e.id
    WHERE e.id = p_source_item_id
       OR (e.parent_item_id = p_source_item_id AND NOT e.is_payer_allocation)
  ) THEN
    RAISE EXCEPTION 'This item or one of its sub-items has already been transferred.';
  END IF;

  IF v_source.is_receipt THEN
    SELECT coalesce(sum(e.amount_cents), 0)
    INTO v_children_total
    FROM public.expense_items AS e
    WHERE e.parent_item_id = p_source_item_id
      AND NOT e.is_payer_allocation;

    IF (v_source.amount_cents > 0 AND v_children_total > v_source.amount_cents)
       OR (v_source.amount_cents < 0 AND v_children_total < v_source.amount_cents) THEN
      RAISE EXCEPTION 'Receipt sub-items exceed the receipt total.';
    END IF;
    IF v_source.paid_by_member_id IS NULL
       AND v_children_total <> v_source.amount_cents THEN
      RAISE EXCEPTION 'A split receipt must be fully covered by sub-items before transfer.';
    END IF;
  END IF;

  SELECT gm.id
  INTO v_actor_member_id
  FROM public.group_members AS gm
  WHERE gm.group_id = v_source.group_id
    AND gm.user_id = auth.uid()
    AND gm.membership_status <> 'removed'
  ORDER BY (gm.membership_status = 'active') DESC, gm.sort_nr, gm.id::text
  LIMIT 1;

  IF v_actor_member_id IS NULL THEN
    RAISE EXCEPTION 'You must be a non-removed member of the source group to transfer items.';
  END IF;

  IF p_target_list_id IS NULL THEN
    IF nullif(btrim(coalesce(p_new_list_name, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Choose a target list or provide a name for a new list.';
    END IF;

    v_target_list_id := public.create_expense_list(
      v_source.group_id,
      p_new_list_name,
      'one_off',
      NULL,
      NULL,
      false
    );
    v_target_group_id := v_source.group_id;
    v_target_status := 'open';
  ELSE
    IF p_new_list_name IS NOT NULL THEN
      RAISE EXCEPTION 'Provide either a target list or a new list name, not both.';
    END IF;
    IF p_target_list_id = v_source.list_id THEN
      RAISE EXCEPTION 'The target list must be different from the source list.';
    END IF;

    SELECT l.group_id, l.status
      INTO v_target_group_id, v_target_status
    FROM public.expense_lists AS l
    WHERE l.id = p_target_list_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The target expense list does not exist.';
    END IF;
    IF v_target_group_id <> v_source.group_id THEN
      RAISE EXCEPTION 'Source and target lists must belong to the same group.';
    END IF;
    IF v_target_status <> 'open' THEN
      RAISE EXCEPTION 'The target expense list must be open.';
    END IF;
    v_target_list_id := p_target_list_id;
  END IF;

  FOR v_item IN
    SELECT e.id, e.list_id, e.name, e.amount_cents, e.paid_by_member_id,
           e.is_receipt, e.item_date, e.receipt_storage_path,
           s.split_rule
    FROM public.expense_items AS e
    LEFT JOIN public.item_split AS s ON s.item_id = e.id
    WHERE e.id = p_source_item_id
       OR (e.parent_item_id = p_source_item_id AND NOT e.is_payer_allocation)
    ORDER BY (e.id = p_source_item_id) DESC, e.created_at, e.id
  LOOP
    v_source_count := v_source_count + 1;

    IF v_item.amount_cents = '-9223372036854775808'::bigint THEN
      RAISE EXCEPTION 'The amount is outside the supported range for sign reversal.';
    END IF;
    IF v_item.id <> p_source_item_id AND v_item.paid_by_member_id IS NULL THEN
      RAISE EXCEPTION 'A receipt sub-item must have a payer before transfer.';
    END IF;

    v_check_payer_id := coalesce(v_item.paid_by_member_id, v_actor_member_id);

    PERFORM public.assert_expense_item_write(
      v_source.group_id, v_source.list_status, 'create',
      v_item.name, -v_item.amount_cents, v_check_payer_id
    );
    PERFORM public.assert_expense_item_write(
      v_source.group_id, v_target_status, 'create',
      v_item.name, v_item.amount_cents, v_check_payer_id
    );

    IF v_item.split_rule IS NOT NULL THEN
      PERFORM public.validate_split_rule(
        v_source.group_id, v_item.split_rule, v_item.amount_cents
      );
    END IF;

    IF v_item.id = p_source_item_id THEN
      v_offset_parent_id := NULL;
      v_target_parent_id := NULL;
    ELSE
      IF v_offset_root_id IS NULL OR v_target_root_id IS NULL THEN
        RAISE EXCEPTION 'The source item hierarchy is invalid.';
      END IF;
      v_offset_parent_id := v_offset_root_id;
      v_target_parent_id := v_target_root_id;
    END IF;

    INSERT INTO public.expense_items (
      list_id, name, amount_cents, paid_by_member_id, created_by,
      is_receipt, parent_item_id, item_date, receipt_storage_path
    )
    VALUES (
      v_source.list_id, v_item.name, -v_item.amount_cents,
      v_item.paid_by_member_id, auth.uid(), v_item.is_receipt,
      v_offset_parent_id, v_item.item_date, v_item.receipt_storage_path
    )
    RETURNING id INTO v_offset_item_id;

    INSERT INTO public.expense_items (
      list_id, name, amount_cents, paid_by_member_id, created_by,
      is_receipt, parent_item_id, item_date, receipt_storage_path
    )
    VALUES (
      v_target_list_id, v_item.name, v_item.amount_cents,
      v_item.paid_by_member_id, auth.uid(), v_item.is_receipt,
      v_target_parent_id, v_item.item_date, v_item.receipt_storage_path
    )
    RETURNING id INTO v_target_item_id;

    IF v_item.split_rule IS NOT NULL THEN
      INSERT INTO public.item_split (item_id, split_rule, updated_at)
      VALUES
        (v_offset_item_id, v_item.split_rule, pg_catalog.now()),
        (v_target_item_id, v_item.split_rule, pg_catalog.now());
    END IF;

    INSERT INTO public.expense_item_transfer_pairs (
      transfer_id, group_id, source_item_id,
      offset_item_id, target_item_id, is_root, created_by
    )
    VALUES (
      v_transfer_id, v_source.group_id, v_item.id,
      v_offset_item_id, v_target_item_id,
      v_item.id = p_source_item_id, auth.uid()
    );

    IF v_item.id = p_source_item_id THEN
      v_offset_root_id := v_offset_item_id;
      v_target_root_id := v_target_item_id;
    END IF;
  END LOOP;

  IF v_source_count = 0 OR v_offset_root_id IS NULL OR v_target_root_id IS NULL THEN
    RAISE EXCEPTION 'No transferable expense items were found.';
  END IF;

  IF v_source.is_receipt THEN
    PERFORM public.reconcile_receipt_payer_allocations(v_offset_root_id);
    PERFORM public.reconcile_receipt_payer_allocations(v_target_root_id);
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'transfer_id', v_transfer_id,
    'source_item_id', p_source_item_id,
    'source_list_id', v_source.list_id,
    'target_list_id', v_target_list_id,
    'offset_root_item_id', v_offset_root_id,
    'target_root_item_id', v_target_root_id
  );
END;
$function$;
