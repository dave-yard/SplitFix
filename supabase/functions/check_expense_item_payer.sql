CREATE OR REPLACE FUNCTION public.check_expense_item_payer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_group_id uuid;
BEGIN
  IF NEW.paid_by_member_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT l.group_id INTO v_group_id
  FROM public.expense_lists AS l
  WHERE l.id = NEW.list_id;

  PERFORM 1
  FROM public.group_members AS gm
  WHERE gm.id = NEW.paid_by_member_id
    AND gm.group_id = v_group_id
    AND gm.membership_status <> 'removed'
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The payer must be a non-removed member of this group.';
  END IF;

  RETURN NEW;
END;
$function$;
