CREATE OR REPLACE FUNCTION public.create_expense_list(p_group_id uuid, p_name text, p_list_type text DEFAULT 'one_off'::text, p_interval text DEFAULT NULL::text, p_day_of_month integer DEFAULT NULL::integer, p_auto_close boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  new_expense_list_id uuid;
  normalized_list_type text := COALESCE(p_list_type, 'one_off');
BEGIN
  IF NOT public.is_group_admin(p_group_id) THEN
    RAISE EXCEPTION 'Only group admins can create expense lists.';
  END IF;

  IF char_length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Expense list name must contain between 1 and 80 characters.';
  END IF;

  IF normalized_list_type NOT IN ('one_off', 'recurring') THEN
    RAISE EXCEPTION 'Invalid expense list type.';
  END IF;

  INSERT INTO public.expense_lists (
    group_id,
    name,
    list_type,
    interval,
    day_of_month,
    auto_close,
    created_by,
    created_by_user_id
  )
  VALUES (
    p_group_id,
    btrim(p_name),
    normalized_list_type,
    CASE WHEN normalized_list_type = 'recurring' THEN p_interval ELSE NULL END,
    CASE WHEN normalized_list_type = 'recurring' THEN p_day_of_month ELSE NULL END,
    CASE WHEN normalized_list_type = 'recurring' THEN COALESCE(p_auto_close, false) ELSE false END,
    auth.uid(),
    auth.uid()
  )
  RETURNING id INTO new_expense_list_id;

  RETURN new_expense_list_id;
END;
$function$;
