CREATE OR REPLACE FUNCTION public.create_group_list(p_group_id uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_list_id uuid;
begin
  if not public.is_group_admin(p_group_id) then
    raise exception 'Only group admins can create lists.';
  end if;

  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'List name must contain between 1 and 80 characters.';
  end if;

  insert into public.group_lists (group_id, name, created_by)
  values (p_group_id, btrim(p_name), auth.uid())
  returning id into new_list_id;

  return new_list_id;
end;
$function$;
