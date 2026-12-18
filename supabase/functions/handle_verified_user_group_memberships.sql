CREATE OR REPLACE FUNCTION public.handle_verified_user_group_memberships()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR nullif(btrim(NEW.email), '') IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.email IS NOT DISTINCT FROM NEW.email
       AND OLD.email_confirmed_at IS NOT DISTINCT FROM NEW.email_confirmed_at THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM public.link_pending_group_memberships_for_user(NEW.id, NEW.email);
  RETURN NEW;
END;
$function$;
