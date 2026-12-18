CREATE OR REPLACE FUNCTION public.link_pending_group_members()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  current_user_id uuid := auth.uid();
  current_user_email text;
BEGIN
  IF current_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT lower(btrim(u.email))
  INTO current_user_email
  FROM auth.users AS u
  WHERE u.id = current_user_id
    AND u.email_confirmed_at IS NOT NULL;

  IF current_user_email IS NULL THEN
    RETURN;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'link_pending_group_members:' || current_user_id::text,
      0
    )
  );

  WITH pending_members AS (
    SELECT
      gm.id,
      row_number() OVER (
        PARTITION BY gm.group_id
        ORDER BY gm.created_at, gm.id
      ) AS member_order
    FROM public.group_members AS gm
    WHERE gm.user_id IS NULL
      AND gm.membership_status = 'pending'
      AND gm.invite_token_hash IS NULL
      AND gm.invite_expires_at IS NULL
      AND lower(btrim(gm.email)) = current_user_email
      AND NOT EXISTS (
        SELECT 1
        FROM public.group_members AS existing_member
        WHERE existing_member.group_id = gm.group_id
          AND existing_member.user_id = current_user_id
      )
  )
  UPDATE public.group_members AS gm
  SET user_id = current_user_id,
      membership_status = 'active',
      invite_token_hash = NULL,
      invite_expires_at = NULL
  FROM pending_members AS pending
  WHERE pending.id = gm.id
    AND pending.member_order = 1;
END;
$function$;
