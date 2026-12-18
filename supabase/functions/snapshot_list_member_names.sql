CREATE OR REPLACE FUNCTION public.snapshot_list_member_names()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.status::text <> 'open' AND OLD.status::text = 'open' THEN
    INSERT INTO public.expense_list_member_names (list_id, member_id, display_name)
    SELECT NEW.id, gm.id, gm.display_name
    FROM public.group_members AS gm
    WHERE gm.group_id = NEW.group_id
      AND (
        gm.membership_status <> 'removed'
        OR EXISTS (
          SELECT 1
          FROM public.expense_items AS e
          WHERE e.list_id = NEW.id
            AND e.paid_by_member_id = gm.id
        )
        OR EXISTS (
          SELECT 1
          FROM public.expense_list_payments AS p
          WHERE p.list_id = NEW.id
            AND (p.from_member_id = gm.id OR p.to_member_id = gm.id)
        )
      )
    ON CONFLICT DO NOTHING;
  ELSIF NEW.status::text = 'open' AND OLD.status::text <> 'open' THEN
    DELETE FROM public.expense_list_member_names WHERE list_id = NEW.id;
    PERFORM public.reconcile_open_group_splits(NEW.group_id);
  END IF;
  RETURN NEW;
END;
$function$;
