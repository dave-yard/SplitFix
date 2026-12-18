CREATE OR REPLACE FUNCTION public.set_group_member_admin(p_member_id uuid, p_is_admin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_member public.group_members%rowtype;
  admin_count bigint;
begin
  select gm.* into target_member
  from public.group_members gm
  where gm.id = p_member_id;

  if target_member.id is null
    or not public.is_group_admin(target_member.group_id) then
    raise exception 'Only group admins can change member roles.';
  end if;

  if p_is_admin and target_member.user_id is null then
    raise exception 'Virtual members cannot be group admins.';
  end if;

  if not p_is_admin and target_member.role = 'admin' then
    select count(*) into admin_count
    from public.group_members gm
    where gm.group_id = target_member.group_id
      and gm.role = 'admin';

    if admin_count <= 1 then
      raise exception 'A group must have at least one admin.';
    end if;
  end if;

  update public.group_members
  set role = case when p_is_admin then 'admin' else 'member' end
  where id = p_member_id;
end;
$function$;
