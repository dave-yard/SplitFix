CREATE OR REPLACE FUNCTION public.create_group(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_group_id uuid;
  new_display_name text;
  current_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;

  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'Group name must contain between 1 and 80 characters.';
  end if;

  current_email := auth.jwt() ->> 'email';
  new_display_name := coalesce(
    nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
    nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'name'), ''),
    nullif(split_part(current_email, '@', 1), ''),
    'Du'
  );

  insert into public.groups (name, created_by)
  values (btrim(p_name), auth.uid())
  returning id into new_group_id;

  insert into public.group_members (
    group_id,
    user_id,
    display_name,
    email,
    role
  )
  values (
    new_group_id,
    auth.uid(),
    new_display_name,
    current_email,
    'admin'
  );

  return new_group_id;
end;
$function$;
