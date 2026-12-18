BEGIN;

CREATE OR REPLACE FUNCTION public.mark_expense_list_paid(p_list_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_group_id uuid;
  v_list_status text;
  v_paid_at timestamptz;
BEGIN
  SELECT l.group_id, l.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS l
  WHERE l.id = p_list_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list does not exist.';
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
      AND gm.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only group admins can mark an expense list as paid.';
  END IF;
  IF v_list_status = 'isPaid' THEN
    RETURN;
  END IF;
  IF v_list_status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed expense lists can be marked as paid.';
  END IF;

  -- Lock the list before its payments; the single-payment function uses the same order.
  SELECT l.status
    INTO v_list_status
  FROM public.expense_lists AS l
  WHERE l.id = p_list_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list does not exist.';
  END IF;
  IF v_list_status = 'isPaid' THEN
    RETURN;
  END IF;
  IF v_list_status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed expense lists can be marked as paid.';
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
      AND gm.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only group admins can mark an expense list as paid.';
  END IF;

  PERFORM p.id
  FROM public.expense_list_payments AS p
  WHERE p.list_id = p_list_id
    AND p.status = 'pending'
  ORDER BY p.id
  FOR UPDATE;

  v_paid_at := pg_catalog.now();

  UPDATE public.expense_list_payments
  SET status = 'paid',
      paid_at = v_paid_at,
      paid_by_user_id = auth.uid()
  WHERE list_id = p_list_id
    AND status = 'pending';

  UPDATE public.expense_lists
  SET status = 'isPaid',
      paid_at = v_paid_at,
      paid_by = auth.uid(),
      paid_by_user_id = auth.uid()
  WHERE id = p_list_id
    AND status = 'completed';
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_expense_list_payment_paid(
  p_payment_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_list_id uuid;
  v_group_id uuid;
  v_to_member_id uuid;
  v_payment_status text;
  v_list_status text;
  v_paid_at timestamptz;
BEGIN
  SELECT p.list_id
    INTO v_list_id
  FROM public.expense_list_payments AS p
  WHERE p.id = p_payment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list payment does not exist.';
  END IF;

  SELECT l.group_id, l.status
    INTO v_group_id, v_list_status
  FROM public.expense_lists AS l
  WHERE l.id = v_list_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list payment does not exist.';
  END IF;
  IF v_list_status <> 'completed' THEN
    RAISE EXCEPTION 'Payments can only be confirmed on completed lists.';
  END IF;

  SELECT p.to_member_id, p.status
    INTO v_to_member_id, v_payment_status
  FROM public.expense_list_payments AS p
  WHERE p.id = p_payment_id
    AND p.list_id = v_list_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list payment does not exist.';
  END IF;
  IF v_payment_status <> 'pending' THEN
    RAISE EXCEPTION 'The expense list payment is already paid.';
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
      AND (gm.id = v_to_member_id OR gm.role = 'admin')
  ) THEN
    RAISE EXCEPTION
      'Only the recipient or a group admin can confirm this payment.';
  END IF;

  v_paid_at := pg_catalog.now();

  UPDATE public.expense_list_payments
  SET status = 'paid',
      paid_at = v_paid_at,
      paid_by_user_id = auth.uid()
  WHERE id = p_payment_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The expense list payment is already paid.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.expense_list_payments AS p
    WHERE p.list_id = v_list_id
      AND p.status = 'pending'
  ) THEN
    UPDATE public.expense_lists
    SET status = 'isPaid',
        paid_at = v_paid_at,
        paid_by = auth.uid(),
        paid_by_user_id = auth.uid()
    WHERE id = v_list_id
      AND status = 'completed';

    IF FOUND THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_expense_list_paid(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_expense_list_paid(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.mark_expense_list_payment_paid(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_expense_list_payment_paid(uuid)
  TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;