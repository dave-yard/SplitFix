CREATE OR REPLACE FUNCTION public.update_expense_item(p_item_id uuid, p_name text, p_amount_cents integer, p_paid_by_member_id uuid, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  target_group_id uuid;
  target_status text;
  effective_payer_id uuid;
BEGIN
  SELECT el.group_id, el.status
  INTO target_group_id, target_status
  FROM public.expense_items AS ei
  JOIN public.expense_lists AS el ON el.id = ei.list_id
  WHERE ei.id = p_item_id;

  IF target_group_id IS NULL THEN
    RAISE EXCEPTION 'The item does not exist.';
  END IF;

  effective_payer_id := p_paid_by_member_id;
  IF effective_payer_id IS NULL THEN
    SELECT gm.id
    INTO effective_payer_id
    FROM public.group_members AS gm
    WHERE gm.group_id = target_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
    ORDER BY (gm.membership_status = 'active') DESC,
             gm.sort_nr,
             gm.id::text
    LIMIT 1;

    IF effective_payer_id IS NULL THEN
      RAISE EXCEPTION 'The current user must be a group member to be set as payer.';
    END IF;
  END IF;

  PERFORM public.assert_expense_item_write(
    target_group_id, target_status, 'edit',
    p_name, p_amount_cents, effective_payer_id
  );

  UPDATE public.expense_items
  SET name = btrim(p_name),
      amount_cents = p_amount_cents,
      paid_by_member_id = effective_payer_id,
      item_date = coalesce(p_item_date, item_date),
      updated_at = pg_catalog.now()
  WHERE id = p_item_id;
END;
$function$;
