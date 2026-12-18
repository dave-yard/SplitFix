CREATE OR REPLACE FUNCTION public.create_virtual_group_member(p_group_id uuid, p_display_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_member_id uuid;
begin
  if not public.is_group_admin(p_group_id) then
    raise exception 'Only group admins can add members.';
  end if;

  if char_length(btrim(coalesce(p_display_name, ''))) not between 1 and 80 then
    raise exception 'Member name must contain between 1 and 80 characters.';
  end if;

  insert into public.group_members (group_id, display_name)
  values (p_group_id, btrim(p_display_name))
  returning id into new_member_id;

  return new_member_id;
end;
$function$;
