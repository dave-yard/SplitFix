CREATE OR REPLACE FUNCTION public.snapshot_and_detach_deleted_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.group_members AS gm
    WHERE gm.user_id = OLD.id
      AND gm.membership_status <> 'removed'
  ) THEN
    RAISE EXCEPTION 'Remove this user from every group before deleting the Auth account.';
  END IF;

  INSERT INTO public.group_member_identity_history (
    group_member_id,
    former_auth_user_id,
    group_id,
    display_name
  )
  SELECT gm.id,
         OLD.id,
         gm.group_id,
         gm.display_name
  FROM public.group_members AS gm
  WHERE gm.user_id = OLD.id
    AND NOT EXISTS (
      SELECT 1
      FROM public.group_member_identity_history AS h
      WHERE h.group_member_id = gm.id
        AND h.former_auth_user_id = OLD.id
    );

  UPDATE public.group_members AS gm
  SET user_id = NULL,
      email = NULL
  WHERE gm.user_id = OLD.id;

  UPDATE public.group_members AS gm
  SET email = NULL
  WHERE EXISTS (
      SELECT 1
      FROM public.group_member_identity_history AS h
      WHERE h.group_member_id = gm.id
        AND h.former_auth_user_id = OLD.id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.groups AS g
      WHERE g.id = gm.group_id
        AND g.archived_at IS NOT NULL
    )
    AND gm.email IS NOT NULL;

  RETURN OLD;
END;
$function$;
