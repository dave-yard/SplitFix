CREATE OR REPLACE FUNCTION public.delete_list(p_list_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_group_id uuid;
  v_archived_at timestamptz;
  v_old_purge_flag text;
  v_rows_deleted integer;
BEGIN
  SELECT l.group_id INTO v_group_id
  FROM public.expense_lists AS l
  WHERE l.id = p_list_id;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT g.archived_at INTO v_archived_at
  FROM public.groups AS g
  WHERE g.id = v_group_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  PERFORM 1
  FROM public.expense_lists AS l
  WHERE l.id = p_list_id AND l.group_id = v_group_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF COALESCE(auth.role(), '') <> 'service_role'
     AND NOT public.is_group_admin(v_group_id) THEN
    RAISE EXCEPTION 'Only a group admin may delete this list.' USING ERRCODE = '42501';
  END IF;
  IF v_archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'The group is archived; use delete_archived_list.';
  END IF;

  v_old_purge_flag := pg_catalog.current_setting('kostenteiler.purge_expired_groups', true);
  PERFORM pg_catalog.set_config('kostenteiler.purge_expired_groups', 'true', true);
  BEGIN
    DELETE FROM public.item_split AS s
    USING public.expense_items AS i
    WHERE s.item_id = i.id AND i.list_id = p_list_id;

    DELETE FROM public.expense_list_member_names WHERE list_id = p_list_id;

    LOOP
      DELETE FROM public.expense_items AS i
      WHERE i.list_id = p_list_id
        AND NOT EXISTS (
          SELECT 1 FROM public.expense_items AS child
          WHERE child.parent_item_id = i.id
        );
      GET DIAGNOSTICS v_rows_deleted = ROW_COUNT;
      EXIT WHEN v_rows_deleted = 0;
    END LOOP;

    IF EXISTS (SELECT 1 FROM public.expense_items WHERE list_id = p_list_id) THEN
      RAISE EXCEPTION 'List cannot be deleted: expense items still have child references.';
    END IF;

    DELETE FROM public.expense_lists WHERE id = p_list_id;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_catalog.set_config('kostenteiler.purge_expired_groups', COALESCE(v_old_purge_flag, ''), true);
    RAISE;
  END;
  PERFORM pg_catalog.set_config('kostenteiler.purge_expired_groups', COALESCE(v_old_purge_flag, ''), true);
  RETURN true;
END;
$function$;
