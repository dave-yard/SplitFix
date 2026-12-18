CREATE OR REPLACE FUNCTION public.auto_link_group_member_to_verified_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  matched_user_id uuid;
BEGIN
  IF NEW.user_id IS NOT NULL
     OR NEW.membership_status <> 'pending'
     OR nullif(btrim(NEW.email), '') IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(lower(btrim(NEW.email)), 0)
  );

  SELECT u.id
  INTO matched_user_id
  FROM auth.users AS u
  WHERE u.email_confirmed_at IS NOT NULL
    AND lower(btrim(u.email)) = lower(btrim(NEW.email))
  LIMIT 1;

  IF matched_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.group_members AS existing_member
    WHERE existing_member.group_id = NEW.group_id
      AND existing_member.user_id = matched_user_id
      AND existing_member.id IS DISTINCT FROM NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  NEW.user_id := matched_user_id;
  NEW.membership_status := 'active';
  NEW.invite_token_hash := NULL;
  NEW.invite_expires_at := NULL;

  SELECT coalesce(max(gm.sort_nr) + 1, 0)
  INTO NEW.sort_nr
  FROM public.group_members AS gm
  WHERE gm.user_id = matched_user_id;

  RETURN NEW;
END;
$function$;
