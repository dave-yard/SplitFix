CREATE OR REPLACE FUNCTION public.reconcile_receipt_payer_allocations(p_parent_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_parent public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_member_ids uuid[];
  v_member_count integer;
  v_child_count integer;
  v_children_cents bigint;
  v_remainder_cents bigint;
  v_parent_payer uuid;
  v_anchor uuid;
  v_base_cents bigint;
  v_extra_cents integer;
  v_target_cents bigint;
  v_paid_cents bigint;
  v_adjustment_cents bigint;
  v_member_id uuid;
  v_index integer;
  v_sign integer;
BEGIN
  SELECT e.*
  INTO v_parent
  FROM public.expense_items AS e
  WHERE e.id = p_parent_item_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_parent.is_receipt OR v_parent.parent_item_id IS NOT NULL THEN
    RETURN;
  END IF;

  SELECT l.group_id
  INTO v_group_id
  FROM public.expense_lists AS l
  WHERE l.id = v_parent.list_id;

  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'The receipt list does not exist.';
  END IF;

  IF v_parent.paid_by_member_id IS NOT NULL THEN
    DELETE FROM public.item_split AS s
    USING public.expense_items AS e
    WHERE s.item_id = e.id
      AND e.parent_item_id = v_parent.id
      AND e.is_payer_allocation;

    DELETE FROM public.expense_items AS e
    WHERE e.parent_item_id = v_parent.id
      AND e.is_payer_allocation;

    UPDATE public.expense_items AS e
    SET paid_by_member_id = v_parent.paid_by_member_id,
        updated_at = pg_catalog.now()
    WHERE e.parent_item_id = v_parent.id
      AND NOT e.is_payer_allocation
      AND e.paid_by_member_id IS DISTINCT FROM v_parent.paid_by_member_id;
    RETURN;
  END IF;

  SELECT array_agg(gm.id ORDER BY gm.sort_nr, gm.id::text)
  INTO v_member_ids
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id
    AND gm.membership_status <> 'removed';

  v_member_count := coalesce(array_length(v_member_ids, 1), 0);
  IF v_member_count = 0 THEN
    RAISE EXCEPTION 'A split receipt requires at least one group member.';
  END IF;

  DELETE FROM public.item_split AS s
  USING public.expense_items AS e
  WHERE s.item_id = e.id
    AND e.parent_item_id = v_parent.id
    AND e.is_payer_allocation;

  DELETE FROM public.expense_items AS e
  WHERE e.parent_item_id = v_parent.id
    AND e.is_payer_allocation;

  -- Assign real receipt items round-robin to active group members in stable order.
  WITH ordered_children AS (
    SELECT child.id,
           ((row_number() OVER (ORDER BY child.created_at, child.id) - 1)
             % v_member_count + 1)::integer AS member_index
    FROM public.expense_items AS child
    WHERE child.parent_item_id = v_parent.id
      AND NOT child.is_payer_allocation
  )
  UPDATE public.expense_items AS child
  SET paid_by_member_id = v_member_ids[ordered_children.member_index],
      updated_at = pg_catalog.now()
  FROM ordered_children
  WHERE child.id = ordered_children.id
    AND child.paid_by_member_id IS DISTINCT FROM v_member_ids[ordered_children.member_index];

  SELECT coalesce(sum(child.amount_cents), 0), count(*)::integer
  INTO v_children_cents, v_child_count
  FROM public.expense_items AS child
  WHERE child.parent_item_id = v_parent.id
    AND NOT child.is_payer_allocation;

  v_remainder_cents := v_parent.amount_cents - v_children_cents;

  IF v_parent.amount_cents = '-9223372036854775808'::bigint THEN
    RAISE EXCEPTION 'The absolute receipt amount is outside the supported range.';
  END IF;

  v_sign := CASE WHEN v_parent.amount_cents < 0 THEN -1 ELSE 1 END;
  v_base_cents := abs(v_parent.amount_cents) / v_member_count;
  v_extra_cents := (abs(v_parent.amount_cents) % v_member_count)::integer;
  v_parent_payer := v_member_ids[(v_child_count % v_member_count) + 1];
  v_anchor := v_member_ids[1];

  FOR v_index IN 1..v_member_count LOOP
    v_member_id := v_member_ids[v_index];
    v_target_cents := (v_base_cents + CASE WHEN v_index <= v_extra_cents THEN 1 ELSE 0 END) * v_sign;

    SELECT coalesce(sum(child.amount_cents), 0)
    INTO v_paid_cents
    FROM public.expense_items AS child
    WHERE child.parent_item_id = v_parent.id
      AND NOT child.is_payer_allocation
      AND child.paid_by_member_id = v_member_id;

    IF v_member_id = v_parent_payer THEN
      v_paid_cents := v_paid_cents + v_remainder_cents;
    END IF;

    v_adjustment_cents := v_target_cents - v_paid_cents;
    IF v_adjustment_cents <> 0 THEN
      WITH inserted AS (
        INSERT INTO public.expense_items (
          list_id, name, amount_cents, paid_by_member_id,
          is_payer_allocation, is_receipt, parent_item_id, item_date
        )
        VALUES (
          v_parent.list_id,
          'Ausgleich Zahlung ' || v_index,
          v_adjustment_cents,
          v_member_id,
          true,
          false,
          v_parent.id,
          v_parent.item_date
        )
        RETURNING id
      )
      INSERT INTO public.item_split (item_id, split_rule)
      SELECT inserted.id,
             jsonb_build_object('mode', 'complete', 'memberId', v_anchor::text)
      FROM inserted;
    END IF;
  END LOOP;
END;
$function$;
