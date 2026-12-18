CREATE OR REPLACE FUNCTION public.create_expense_item_hierarchical(p_list_id uuid, p_name text, p_amount_cents bigint, p_paid_by_member_id uuid, p_split_rule jsonb DEFAULT NULL::jsonb, p_is_receipt boolean DEFAULT false, p_parent_item_id uuid DEFAULT NULL::uuid, p_item_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  new_item_id uuid;
  target_group_id uuid;
  effective_payer_id uuid;
BEGIN
  IF p_paid_by_member_id IS NULL
     AND (NOT coalesce(p_is_receipt, false) OR p_parent_item_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Only a top-level receipt may omit the payer.';
  END IF;

  effective_payer_id := p_paid_by_member_id;
  IF effective_payer_id IS NULL THEN
    SELECT l.group_id INTO target_group_id
    FROM public.expense_lists AS l
    WHERE l.id = p_list_id;

    IF target_group_id IS NULL THEN
      RAISE EXCEPTION 'The expense list does not exist.';
    END IF;

    SELECT gm.id INTO effective_payer_id
    FROM public.group_members AS gm
    WHERE gm.group_id = target_group_id
      AND gm.user_id = auth.uid()
      AND gm.membership_status <> 'removed'
    ORDER BY (gm.membership_status = 'active') DESC, gm.sort_nr, gm.id::text
    LIMIT 1;

    IF effective_payer_id IS NULL THEN
      RAISE EXCEPTION 'The current user must be a group member to be set as payer.';
    END IF;
  END IF;

  new_item_id := public.create_expense_item_with_split(
    p_list_id, p_name, p_amount_cents, effective_payer_id, p_split_rule, p_item_date
  );

  PERFORM public.apply_item_hierarchy(
    new_item_id, p_list_id, p_is_receipt, p_parent_item_id
  );

  PERFORM public.reconcile_receipt_payer_allocations(
    coalesce(p_parent_item_id, new_item_id)
  );

  RETURN new_item_id;
END;
$function$;
