CREATE OR REPLACE FUNCTION public.rename_personal_contact(p_contact_id uuid, p_display_name text, p_email text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  trimmed_name text := btrim(coalesce(p_display_name, ''));
  trimmed_email text := nullif(btrim(p_email), '');
  old_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  IF char_length(trimmed_name) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'The display name must have between 1 and 80 characters.';
  END IF;

  IF p_email IS NOT NULL
     AND trimmed_email IS NOT NULL
     AND (
       char_length(trimmed_email) > 254
       OR position('@' IN trimmed_email) <= 1
       OR position('.' IN split_part(trimmed_email, '@', 2)) <= 1
     ) THEN
    RAISE EXCEPTION 'A valid email address is required.';
  END IF;

  SELECT pc.email
  INTO old_email
  FROM public.personal_contacts AS pc
  WHERE pc.id = p_contact_id
    AND pc.owner_user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contact not found.';
  END IF;

  UPDATE public.personal_contacts AS pc
  SET display_name = trimmed_name,
      email = CASE WHEN p_email IS NULL THEN pc.email ELSE trimmed_email END
  WHERE pc.id = p_contact_id
    AND pc.owner_user_id = auth.uid();

  UPDATE public.group_members AS gm
  SET display_name = trimmed_name,
      email = CASE WHEN p_email IS NULL THEN gm.email ELSE trimmed_email END
  FROM public.groups AS g
  WHERE g.id = gm.group_id
    AND g.archived_at IS NULL
    AND gm.user_id IS NULL
    AND (
      gm.contact_id = p_contact_id
      OR lower(coalesce(gm.email, '')) = lower(old_email)
    )
    AND EXISTS (
      SELECT 1
      FROM public.group_members AS me
      WHERE me.group_id = gm.group_id
        AND me.user_id = auth.uid()
        AND me.role = 'admin'
    );
END;
$function$;
