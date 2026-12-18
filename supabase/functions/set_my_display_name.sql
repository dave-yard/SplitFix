CREATE OR REPLACE FUNCTION public.set_my_display_name(p_display_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  trimmed_name text := btrim(coalesce(p_display_name, ''));
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if char_length(trimmed_name) not between 1 and 80 then
    raise exception 'The display name must have between 1 and 80 characters.';
  end if;

  update public.group_members gm
  set display_name = trimmed_name
  from public.groups g
  where g.id = gm.group_id
    and g.archived_at is null
    and gm.user_id = auth.uid()
    and gm.role = 'admin';
end;
$function$;
