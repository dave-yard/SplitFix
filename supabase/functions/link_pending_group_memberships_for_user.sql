CREATE OR REPLACE FUNCTION public.link_pending_group_memberships_for_user(p_user_id uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF p_user_id IS NULL OR nullif(btrim(p_email), '') IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.users AS u
    WHERE u.id = p_user_id
      AND u.email_confirmed_at IS NOT NULL
      AND lower(btrim(u.email)) = lower(btrim(p_email))
  ) THEN
    RETURN;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(lower(btrim(p_email)), 0)
  );

  UPDATE public.group_members AS gm
  SET user_id = p_user_id,
      membership_status = 'active',
      invite_token_hash = NULL,
      invite_expires_at = NULL
  FROM public.groups AS g
  WHERE g.id = gm.group_id
    AND g.archived_at IS NULL
    AND gm.user_id IS NULL
    AND gm.membership_status = 'pending'
    AND lower(btrim(gm.email)) = lower(btrim(p_email))
    AND NOT EXISTS (
      SELECT 1
      FROM public.group_members AS existing_member
      WHERE existing_member.group_id = gm.group_id
        AND existing_member.user_id = p_user_id
        AND existing_member.id IS DISTINCT FROM gm.id
    );
END;
$function$;
