CREATE OR REPLACE FUNCTION public.reconcile_open_group_splits(p_group_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_default_rows integer := 0;
  v_item_rows integer := 0;
BEGIN
  UPDATE public.group_split_defaults AS d
  SET split_rule = public.private_rebalance_open_split_rule(d.group_id, d.split_rule),
      updated_at = pg_catalog.now()
  WHERE d.group_id = p_group_id
    AND d.split_rule IS DISTINCT FROM
        public.private_rebalance_open_split_rule(d.group_id, d.split_rule);
  GET DIAGNOSTICS v_default_rows = ROW_COUNT;

  UPDATE public.item_split AS s
  SET split_rule = public.private_rebalance_open_split_rule(l.group_id, s.split_rule),
      updated_at = pg_catalog.now()
  FROM public.expense_items AS e
  JOIN public.expense_lists AS l ON l.id = e.list_id
  WHERE s.item_id = e.id
    AND l.group_id = p_group_id
    AND l.status = 'open'
    AND s.split_rule IS DISTINCT FROM
        public.private_rebalance_open_split_rule(l.group_id, s.split_rule);
  GET DIAGNOSTICS v_item_rows = ROW_COUNT;

  RETURN v_default_rows + v_item_rows;
END;
$function$;
