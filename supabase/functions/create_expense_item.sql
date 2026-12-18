CREATE OR REPLACE FUNCTION public.create_expense_item(p_list_id uuid, p_name text, p_amount_cents bigint, p_paid_by_member_id uuid, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  target_group_id uuid;
  target_status text;
  new_item_id uuid;
  effective_payer_id uuid;
BEGIN
  SELECT el.group_id, el.status
  INTO target_group_id, target_status
  FROM public.expense_lists AS el
  WHERE el.id = p_list_id;

  IF target_group_id IS NULL THEN
    RAISE EXCEPTION 'The expense list does not exist.';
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
    target_group_id, target_status, 'create',
    p_name, p_amount_cents, effective_payer_id
  );

  IF p_item_date IS NULL THEN
    INSERT INTO public.expense_items (
      list_id, name, amount_cents, paid_by_member_id, created_by
    )
    VALUES (
      p_list_id, btrim(p_name), p_amount_cents, effective_payer_id, auth.uid()
    )
    RETURNING id INTO new_item_id;
  ELSE
    INSERT INTO public.expense_items (
      list_id, name, amount_cents, paid_by_member_id, created_by, item_date
    )
    VALUES (
      p_list_id, btrim(p_name), p_amount_cents, effective_payer_id, auth.uid(), p_item_date
    )
    RETURNING id INTO new_item_id;
  END IF;

  RETURN new_item_id;
END;
$function$;
