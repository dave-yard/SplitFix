BEGIN;

CREATE OR REPLACE FUNCTION public.complete_expense_list(
  p_list_id uuid,
  p_payments jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_group_id uuid;
  v_list_status text;
  v_group_rule jsonb := '{"mode":"equal"}'::jsonb;
  v_item record;
  v_split record;
  v_creditor uuid;
  v_creditor_balance bigint;
  v_debtor uuid;
  v_debtor_balance bigint;
  v_transfer_amount bigint;
BEGIN
  IF p_payments IS NULL OR jsonb_typeof(p_payments) <> 'array' THEN
    RAISE EXCEPTION 'The settlement payments are invalid.';
  END IF;

  SELECT l.group_id, l.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS l
  WHERE l.id = p_list_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list does not exist.';
  END IF;
  IF v_list_status <> 'open' THEN
    RAISE EXCEPTION 'Only open expense lists can be completed.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.groups AS g
    WHERE g.id = v_group_id
      AND g.archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived groups are read-only.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.group_id = v_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status = 'active'
      AND (gm.role = 'admin' OR gm.can_close_lists = true)
  ) THEN
    RAISE EXCEPTION 'You are not allowed to complete this expense list.';
  END IF;

  SELECT gsd.split_rule
    INTO v_group_rule
  FROM public.group_split_defaults AS gsd
  WHERE gsd.group_id = v_group_id;
  v_group_rule := coalesce(v_group_rule, '{"mode":"equal"}'::jsonb);

  CREATE TEMP TABLE expense_list_closing_balances (
    member_id uuid PRIMARY KEY,
    balance_cents bigint NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO expense_list_closing_balances (member_id, balance_cents)
  SELECT gm.id, 0
  FROM public.group_members AS gm
  WHERE gm.group_id = v_group_id;

  FOR v_item IN
    SELECT e.id,
           e.paid_by_member_id,
           CASE
             WHEN e.is_receipt THEN
               e.amount_cents
               - coalesce((
                 SELECT sum(child.amount_cents)
                 FROM public.expense_items AS child
                 WHERE child.parent_item_id = e.id
               ), 0)
             ELSE e.amount_cents
           END AS amount_cents,
           coalesce(i.split_rule, v_group_rule) AS split_rule
    FROM public.expense_items AS e
    LEFT JOIN public.item_split AS i ON i.item_id = e.id
    WHERE e.list_id = p_list_id
  LOOP
    IF v_item.amount_cents < 0 THEN
      RAISE EXCEPTION 'The sub-items exceed the total amount of a receipt.';
    END IF;

    IF v_item.amount_cents = 0 THEN
      CONTINUE;
    END IF;

    IF v_item.paid_by_member_id IS NULL THEN
      RAISE EXCEPTION
        'A receipt with an uncovered amount must have a payer or be fully covered by sub-items.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.group_members AS gm
      WHERE gm.id = v_item.paid_by_member_id
        AND gm.group_id = v_group_id
        AND gm.membership_status <> 'removed'
    ) THEN
      RAISE EXCEPTION
        'The paying person is no longer an available group member.';
    END IF;

    UPDATE expense_list_closing_balances
    SET balance_cents = balance_cents + v_item.amount_cents
    WHERE member_id = v_item.paid_by_member_id;

    FOR v_split IN
      SELECT *
      FROM public.calculate_expense_split_allocations(
        v_group_id,
        v_item.amount_cents::bigint,
        v_item.split_rule,
        v_group_rule,
        v_item.id::text
      )
    LOOP
      UPDATE expense_list_closing_balances
      SET balance_cents = balance_cents - v_split.amount_cents
      WHERE member_id = v_split.member_id;
    END LOOP;
  END LOOP;

  CREATE TEMP TABLE expense_list_expected_payments (
    from_member_id uuid NOT NULL,
    to_member_id uuid NOT NULL,
    amount_cents bigint NOT NULL
  ) ON COMMIT DROP;

  LOOP
    SELECT member_id, balance_cents
      INTO v_creditor, v_creditor_balance
    FROM expense_list_closing_balances
    WHERE balance_cents > 0
    ORDER BY balance_cents DESC, member_id::text
    LIMIT 1;
    EXIT WHEN NOT FOUND;

    SELECT member_id, -balance_cents
      INTO v_debtor, v_debtor_balance
    FROM expense_list_closing_balances
    WHERE balance_cents < 0
    ORDER BY balance_cents ASC, member_id::text
    LIMIT 1;
    EXIT WHEN NOT FOUND;

    v_transfer_amount := least(v_creditor_balance, v_debtor_balance);
    INSERT INTO expense_list_expected_payments
      (from_member_id, to_member_id, amount_cents)
    VALUES
      (v_debtor, v_creditor, v_transfer_amount);

    UPDATE expense_list_closing_balances
    SET balance_cents = balance_cents - v_transfer_amount
    WHERE member_id = v_creditor;
    UPDATE expense_list_closing_balances
    SET balance_cents = balance_cents + v_transfer_amount
    WHERE member_id = v_debtor;
  END LOOP;

  CREATE TEMP TABLE expense_list_supplied_payments (
    from_member_id uuid NOT NULL,
    to_member_id uuid NOT NULL,
    amount_cents bigint NOT NULL,
    CONSTRAINT expense_list_supplied_payment_unique
      UNIQUE (from_member_id, to_member_id)
  ) ON COMMIT DROP;

  BEGIN
    INSERT INTO expense_list_supplied_payments
      (from_member_id, to_member_id, amount_cents)
    SELECT
      (value ->> 'from_member_id')::uuid,
      (value ->> 'to_member_id')::uuid,
      (value ->> 'amount_cents')::bigint
    FROM jsonb_array_elements(p_payments) AS value;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE EXCEPTION 'The settlement payments are invalid.';
  END;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT from_member_id, to_member_id, amount_cents
      FROM expense_list_expected_payments
      EXCEPT
      SELECT from_member_id, to_member_id, amount_cents
      FROM expense_list_supplied_payments
    ) AS missing_payment
  )
  OR EXISTS (
    SELECT 1
    FROM (
      SELECT from_member_id, to_member_id, amount_cents
      FROM expense_list_supplied_payments
      EXCEPT
      SELECT from_member_id, to_member_id, amount_cents
      FROM expense_list_expected_payments
    ) AS unexpected_payment
  )
  OR EXISTS (
    SELECT 1
    FROM expense_list_supplied_payments
    WHERE from_member_id = to_member_id
       OR amount_cents <= 0
  ) THEN
    RAISE EXCEPTION
      'The settlement payments do not match the list calculation.';
  END IF;

  INSERT INTO public.expense_list_payments (
    list_id,
    from_member_id,
    to_member_id,
    amount_cents
  )
  SELECT
    p_list_id,
    from_member_id,
    to_member_id,
    amount_cents
  FROM expense_list_expected_payments;

  UPDATE public.expense_lists
  SET status = CASE
        WHEN EXISTS (
          SELECT 1 FROM expense_list_expected_payments
        ) THEN 'completed'
        ELSE 'isPaid'
      END,
      completed_at = pg_catalog.now(),
      completed_by_user_id = auth.uid(),
      paid_at = CASE
        WHEN EXISTS (
          SELECT 1 FROM expense_list_expected_payments
        ) THEN NULL
        ELSE pg_catalog.now()
      END,
      paid_by = CASE
        WHEN EXISTS (
          SELECT 1 FROM expense_list_expected_payments
        ) THEN NULL
        ELSE auth.uid()
      END,
      paid_by_user_id = CASE
        WHEN EXISTS (
          SELECT 1 FROM expense_list_expected_payments
        ) THEN NULL
        ELSE auth.uid()
      END
  WHERE id = p_list_id;
END;
$function$;

NOTIFY pgrst, 'reload schema';

COMMIT;
