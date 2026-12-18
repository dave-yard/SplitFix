CREATE OR REPLACE FUNCTION public.split_expense_item(p_item_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_item public.expense_items%ROWTYPE;
  v_group_id uuid;
  v_list_status text;
  v_group_rule jsonb;
  v_effective_rule jsonb;
  v_member_ids uuid[];
  v_count integer;
  v_costs bigint[];
  v_cost_total bigint;
  v_abs_item_amount bigint;
  v_payer_amount bigint;
  v_budget bigint;
  v_part bigint;
  v_shares jsonb;
  v_child_id uuid;
  v_i integer;
  v_j integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT e.*
  INTO v_item
  FROM public.expense_items AS e
  WHERE e.id = p_item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense item does not exist.';
  END IF;

  SELECT l.group_id
  INTO v_group_id
  FROM public.expense_lists AS l
  WHERE l.id = v_item.list_id;

  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'The expense list does not exist.';
  END IF;

  PERFORM 1
  FROM public.groups AS g
  WHERE g.id = v_group_id
  FOR UPDATE;

  PERFORM 1
  FROM public.expense_lists AS l
  WHERE l.id = v_item.list_id
  FOR UPDATE;

  SELECT e.*
  INTO v_item
  FROM public.expense_items AS e
  WHERE e.id = p_item_id
  FOR UPDATE;

  SELECT l.group_id, l.status
  INTO v_group_id, v_list_status
  FROM public.expense_lists AS l
  WHERE l.id = v_item.list_id;

  IF v_item.is_receipt
     OR v_item.parent_item_id IS NOT NULL
     OR v_item.is_payer_allocation THEN
    RAISE EXCEPTION 'Only a standalone expense item can be split this way.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.expense_items AS child
    WHERE child.parent_item_id = v_item.id
  ) THEN
    RAISE EXCEPTION 'The expense item already has child items.';
  END IF;

  PERFORM public.assert_expense_item_write(
    v_group_id,
    v_list_status,
    'edit',
    v_item.name,
    v_item.amount_cents,
    v_item.paid_by_member_id
  );

  IF NOT EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.group_id = v_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
      AND (gm.role = 'admin' OR gm.can_edit_splits)
  ) THEN
    RAISE EXCEPTION 'You are not allowed to edit item splits.';
  END IF;

  IF v_item.amount_cents = 0 THEN
    RAISE EXCEPTION 'A zero-value item cannot be split.';
  END IF;

  IF v_item.amount_cents = '-9223372036854775808'::bigint THEN
    RAISE EXCEPTION 'The absolute item amount is outside the supported range.';
  END IF;

  PERFORM gm.id
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id
    AND gm.membership_status <> 'removed'
  ORDER BY gm.id::text
  FOR SHARE;

  SELECT array_agg(gm.id ORDER BY gm.id::text)
  INTO v_member_ids
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id
    AND gm.membership_status <> 'removed';

  v_count := coalesce(array_length(v_member_ids, 1), 0);
  IF v_count < 2 THEN
    RAISE EXCEPTION 'At least two non-removed group members are required.';
  END IF;

  SELECT d.split_rule
  INTO v_group_rule
  FROM public.group_split_defaults AS d
  WHERE d.group_id = v_group_id;
  v_group_rule := coalesce(v_group_rule, '{"mode":"equal"}'::jsonb);

  SELECT s.split_rule
  INTO v_effective_rule
  FROM public.item_split AS s
  WHERE s.item_id = p_item_id
  FOR UPDATE;
  v_effective_rule := coalesce(v_effective_rule, v_group_rule);

  v_abs_item_amount := abs(v_item.amount_cents);

  SELECT
    array_agg(a.amount_cents ORDER BY a.member_id::text),
    coalesce(sum(a.amount_cents), 0)
  INTO v_costs, v_cost_total
  FROM public.calculate_expense_split_allocations(
    v_group_id,
    v_abs_item_amount,
    v_effective_rule,
    v_group_rule,
    v_item.id::text
  ) AS a;

  IF array_length(v_costs, 1) IS DISTINCT FROM v_count
     OR v_cost_total <> v_abs_item_amount THEN
    RAISE EXCEPTION 'The existing item allocation is invalid.';
  END IF;

  UPDATE public.expense_items
  SET is_receipt = true,
      paid_by_member_id = NULL,
      updated_at = pg_catalog.now()
  WHERE id = v_item.id;

  FOR v_i IN 1..v_count LOOP
    v_payer_amount := v_abs_item_amount / v_count
      + CASE WHEN v_i <= v_abs_item_amount % v_count THEN 1 ELSE 0 END;

    IF v_payer_amount = 0 THEN
      CONTINUE;
    END IF;

    v_budget := v_payer_amount;
    v_shares := '[]'::jsonb;

    FOR v_j IN 1..v_count LOOP
      v_part := least(v_budget, v_costs[v_j]);
      v_shares := v_shares || jsonb_build_array(jsonb_build_object(
        'memberId', v_member_ids[v_j]::text,
        'amountCents', v_part
      ));
      v_costs[v_j] := v_costs[v_j] - v_part;
      v_budget := v_budget - v_part;
    END LOOP;

    IF v_budget <> 0 THEN
      RAISE EXCEPTION 'The converted item allocation is invalid.';
    END IF;

    INSERT INTO public.expense_items (
      list_id,
      name,
      amount_cents,
      paid_by_member_id,
      parent_item_id,
      item_date,
      created_by
    )
    VALUES (
      v_item.list_id,
      v_item.name,
      v_payer_amount * CASE WHEN v_item.amount_cents < 0 THEN -1 ELSE 1 END,
      v_member_ids[v_i],
      v_item.id,
      v_item.item_date,
      v_item.created_by
    )
    RETURNING id INTO v_child_id;

    INSERT INTO public.item_split (item_id, split_rule, updated_at)
    VALUES (
      v_child_id,
      jsonb_build_object('mode', 'fixed', 'shares', v_shares),
      pg_catalog.now()
    );
  END LOOP;

  PERFORM public.reconcile_receipt_payer_allocations(v_item.id);

  RETURN v_item.id;
END;
$function$;
