CREATE OR REPLACE FUNCTION public.snapshot_removed_group_member_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.membership_status = 'removed'
     AND OLD.membership_status IS DISTINCT FROM 'removed' THEN
    INSERT INTO public.group_member_identity_history (
      group_member_id,
      former_auth_user_id,
      group_id,
      display_name
    )
    VALUES (
      OLD.id,
      OLD.user_id,
      OLD.group_id,
      OLD.display_name
    );
  END IF;

  RETURN NEW;
END;
$function$;
