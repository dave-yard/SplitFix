CREATE OR REPLACE FUNCTION public.archive_group(p_group_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce(public.is_group_admin(p_group_id), false) then
    raise exception 'Only group admins can archive a group.';
  end if;

  update public.groups
  set archived_at = pg_catalog.now()
  where id = p_group_id
    and archived_at is null;

  if not found then
    raise exception 'The group is already archived or does not exist.';
  end if;
end;
$function$;
