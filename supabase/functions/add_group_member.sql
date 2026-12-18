CREATE OR REPLACE FUNCTION public.add_group_member(p_group_id uuid, p_contact_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  selected_contact public.personal_contacts%rowtype;
  target_member public.group_members%rowtype;
  matched_user_id uuid;
  next_membership_status text;
BEGIN
  IF NOT public.is_group_admin(p_group_id) THEN
    RAISE EXCEPTION 'Only group admins can add members.';
  END IF;

  SELECT pc.*
  INTO selected_contact
  FROM public.personal_contacts AS pc
  WHERE pc.id = p_contact_id
    AND pc.owner_user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected contact does not exist.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_group_id::text || ':' ||
        coalesce(
          lower(btrim(selected_contact.email)),
          'contact:' || p_contact_id::text
        ),
      0
    )
  );

  SELECT gm.*
  INTO target_member
  FROM public.group_members AS gm
  WHERE gm.group_id = p_group_id
    AND (
      gm.contact_id = selected_contact.id
      OR (
        selected_contact.email IS NOT NULL
        AND lower(btrim(gm.email)) = lower(btrim(selected_contact.email))
      )
    )
  ORDER BY (gm.contact_id = selected_contact.id) DESC
  LIMIT 1
  FOR UPDATE;

  IF target_member.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'This person is already a registered group member.';
  END IF;

  IF selected_contact.email IS NOT NULL THEN
    SELECT u.id
    INTO matched_user_id
    FROM auth.users AS u
    WHERE u.email_confirmed_at IS NOT NULL
      AND lower(btrim(u.email)) = lower(btrim(selected_contact.email))
    LIMIT 1;
  END IF;

  IF matched_user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.group_members AS existing_member
    WHERE existing_member.group_id = p_group_id
      AND existing_member.user_id = matched_user_id
      AND existing_member.id IS DISTINCT FROM target_member.id
  ) THEN
    RAISE EXCEPTION 'This person is already a registered group member.';
  END IF;

  next_membership_status := CASE
    WHEN matched_user_id IS NOT NULL THEN 'active'
    ELSE 'pending'
  END;

  IF target_member.id IS NOT NULL THEN
    UPDATE public.group_members AS gm
    SET contact_id = selected_contact.id,
        display_name = selected_contact.display_name,
        email = selected_contact.email,
        user_id = matched_user_id,
        membership_status = next_membership_status,
        invite_token_hash = NULL,
        invite_expires_at = NULL
    WHERE gm.id = target_member.id;
  ELSE
    INSERT INTO public.group_members (
      group_id,
      contact_id,
      display_name,
      email,
      user_id,
      membership_status,
      invite_token_hash,
      invite_expires_at
    )
    VALUES (
      p_group_id,
      selected_contact.id,
      selected_contact.display_name,
      selected_contact.email,
      matched_user_id,
      next_membership_status,
      NULL,
      NULL
    );
  END IF;
END;
$function$;
