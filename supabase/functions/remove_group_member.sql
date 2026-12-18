CREATE OR REPLACE FUNCTION public.remove_group_member(p_member_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  target_member public.group_members%ROWTYPE;
  admin_count bigint;
  v_member_ids uuid[];
  v_count integer;
  v_group_rule jsonb;
  v_item record;
  v_item_amount bigint;
  v_abs_item_amount bigint;
  v_sign integer;
  v_costs bigint[];
  v_removed_cost bigint;
  v_cost_total bigint;
  v_payer_amount bigint;
  v_budget bigint;
  v_part bigint;
  v_shares jsonb;
  v_child_id uuid;
  v_first_child boolean;
  v_i integer;
  v_j integer;
BEGIN
  SELECT gm.* INTO target_member
  FROM public.group_members AS gm
  WHERE gm.id = p_member_id;

  IF target_member.id IS NULL
     OR target_member.membership_status = 'removed'
     OR NOT public.is_group_admin(target_member.group_id) THEN
    RAISE EXCEPTION 'Only group admins can remove active group members.';
  END IF;

  LOCK TABLE public.groups, public.group_members, public.expense_lists,
    public.expense_items, public.group_split_defaults, public.item_split
    IN SHARE ROW EXCLUSIVE MODE;

  SELECT gm.* INTO target_member
  FROM public.group_members AS gm
  WHERE gm.id = p_member_id
  FOR UPDATE;

  IF target_member.id IS NULL
     OR target_member.membership_status = 'removed'
     OR NOT public.is_group_admin(target_member.group_id) THEN
    RAISE EXCEPTION 'Only group admins can remove active group members.';
  END IF;

  PERFORM 1 FROM public.groups AS g WHERE g.id = target_member.group_id FOR UPDATE;

  IF target_member.role = 'admin' THEN
    SELECT count(*) INTO admin_count
    FROM public.group_members AS gm
    WHERE gm.group_id = target_member.group_id
      AND gm.role = 'admin'
      AND gm.membership_status <> 'removed'
      AND gm.user_id IS NOT NULL;

    IF admin_count <= 1 THEN
      RAISE EXCEPTION 'The last group admin cannot be removed.';
    END IF;
  END IF;

  SELECT array_agg(gm.id ORDER BY gm.id::text) INTO v_member_ids
  FROM public.group_members AS gm
  WHERE gm.group_id = target_member.group_id
    AND gm.membership_status <> 'removed'
    AND gm.id <> p_member_id;
  v_count := coalesce(array_length(v_member_ids, 1), 0);

  IF v_count = 0 AND EXISTS (
    SELECT 1
    FROM public.expense_items AS e
    JOIN public.expense_lists AS l ON l.id = e.list_id
    WHERE l.group_id = target_member.group_id
      AND l.status = 'open'
      AND e.paid_by_member_id = p_member_id
      AND NOT e.is_payer_allocation
  ) THEN
    RAISE EXCEPTION 'Cannot replace a payer without remaining group members.';
  END IF;

  PERFORM public.reconcile_open_group_splits(target_member.group_id);

  SELECT d.split_rule INTO v_group_rule
  FROM public.group_split_defaults AS d
  WHERE d.group_id = target_member.group_id;
  v_group_rule := coalesce(v_group_rule, '{"mode":"equal"}'::jsonb);

  FOR v_item IN
    SELECT e.*,
      coalesce(s.split_rule, v_group_rule) AS effective_rule,
      CASE WHEN e.is_receipt THEN
        e.amount_cents - coalesce((
          SELECT sum(child.amount_cents)
          FROM public.expense_items AS child
          WHERE child.parent_item_id = e.id
            AND NOT child.is_payer_allocation
        ), 0)
      ELSE e.amount_cents END AS allocated_amount
    FROM public.expense_items AS e
    JOIN public.expense_lists AS l ON l.id = e.list_id
    LEFT JOIN public.item_split AS s ON s.item_id = e.id
    WHERE l.group_id = target_member.group_id
      AND l.status = 'open'
      AND e.paid_by_member_id = p_member_id
      AND NOT e.is_payer_allocation
    ORDER BY (e.parent_item_id IS NULL), e.id::text
  LOOP
    v_item_amount := v_item.allocated_amount;

    IF v_item.is_receipt AND (
      (v_item.amount_cents > 0 AND v_item_amount < 0)
      OR (v_item.amount_cents < 0 AND v_item_amount > 0)
    ) THEN
      RAISE EXCEPTION 'The sub-items exceed the total amount of a receipt.';
    END IF;

    IF v_item_amount = 0 AND NOT v_item.is_receipt THEN
      RAISE EXCEPTION 'Cannot convert a zero-value item.';
    END IF;

    IF v_item_amount = '-9223372036854775808'::bigint THEN
      RAISE EXCEPTION 'The absolute item amount is outside the supported range.';
    END IF;

    v_sign := CASE WHEN v_item_amount < 0 THEN -1 ELSE 1 END;
    v_abs_item_amount := abs(v_item_amount);

    IF v_abs_item_amount > 0 THEN
      SELECT
        array_agg(a.amount_cents ORDER BY a.member_id::text)
          FILTER (WHERE a.member_id <> p_member_id),
        coalesce(sum(a.amount_cents) FILTER (WHERE a.member_id = p_member_id), 0),
        coalesce(sum(a.amount_cents), 0)
      INTO v_costs, v_removed_cost, v_cost_total
      FROM public.calculate_expense_split_allocations(
        target_member.group_id, v_abs_item_amount, v_item.effective_rule,
        v_group_rule, v_item.id::text
      ) AS a;

      IF array_length(v_costs, 1) IS DISTINCT FROM v_count
         OR v_cost_total <> v_abs_item_amount OR v_removed_cost < 0 THEN
        RAISE EXCEPTION 'The existing item allocation is invalid.';
      END IF;

      FOR v_i IN 1..v_count LOOP
        v_costs[v_i] := v_costs[v_i] + v_removed_cost / v_count
          + CASE WHEN v_i <= v_removed_cost % v_count THEN 1 ELSE 0 END;
      END LOOP;
    END IF;

    IF v_item.parent_item_id IS NULL THEN
      UPDATE public.expense_items
      SET is_receipt = true, paid_by_member_id = NULL,
          updated_at = pg_catalog.now()
      WHERE id = v_item.id;
    END IF;

    v_first_child := true;
    IF v_abs_item_amount > 0 THEN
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
            'memberId', v_member_ids[v_j]::text, 'amountCents', v_part
          ));
          v_costs[v_j] := v_costs[v_j] - v_part;
          v_budget := v_budget - v_part;
        END LOOP;

        IF v_budget <> 0 THEN
          RAISE EXCEPTION 'The converted item allocation is invalid.';
        END IF;

        IF v_item.parent_item_id IS NOT NULL AND v_first_child THEN
          v_child_id := v_item.id;
          UPDATE public.expense_items
          SET amount_cents = v_payer_amount * v_sign,
              paid_by_member_id = v_member_ids[v_i],
              updated_at = pg_catalog.now()
          WHERE id = v_child_id;
        ELSE
          INSERT INTO public.expense_items
            (list_id, name, amount_cents, paid_by_member_id, is_receipt,
             parent_item_id, item_date, created_by)
          VALUES
            (v_item.list_id, v_item.name, v_payer_amount * v_sign,
             v_member_ids[v_i], false,
             coalesce(v_item.parent_item_id, v_item.id),
             v_item.item_date, v_item.created_by)
          RETURNING id INTO v_child_id;
        END IF;

        INSERT INTO public.item_split (item_id, split_rule, updated_at)
        VALUES (v_child_id, jsonb_build_object('mode', 'fixed', 'shares', v_shares),
                pg_catalog.now())
        ON CONFLICT (item_id) DO UPDATE
        SET split_rule = EXCLUDED.split_rule, updated_at = EXCLUDED.updated_at;
        v_first_child := false;
      END LOOP;
    END IF;
  END LOOP;

  UPDATE public.group_members AS gm
  SET membership_status = 'removed',
      user_id = NULL,
      role = 'member',
      can_create_items = false,
      can_edit_items = false,
      can_delete_items = false,
      can_edit_splits = false,
      can_close_lists = false,
      invite_token_hash = NULL,
      invite_expires_at = NULL
  WHERE gm.id = p_member_id;

  PERFORM public.reconcile_open_group_splits(target_member.group_id);

  FOR v_item IN
    SELECT e.id
    FROM public.expense_items AS e
    JOIN public.expense_lists AS l ON l.id = e.list_id
    WHERE l.group_id = target_member.group_id
      AND l.status = 'open'
      AND e.is_receipt
      AND e.parent_item_id IS NULL
      AND e.paid_by_member_id IS NULL
      AND NOT e.is_payer_allocation
  LOOP
    PERFORM public.reconcile_receipt_payer_allocations(v_item.id);
  END LOOP;
END;
$function$;
