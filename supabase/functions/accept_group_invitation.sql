CREATE OR REPLACE FUNCTION public.accept_group_invitation(p_token text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  verified_email text;
  target_member public.group_members%rowtype;
begin
  select u.email into verified_email
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null;

  if verified_email is null then
    raise exception 'Sign in with the verified email address from the invitation.';
  end if;

  select gm.* into target_member
  from public.group_members gm
  where gm.membership_status = 'pending'
    and gm.invite_token_hash = encode(
      sha256(convert_to(coalesce(p_token, ''), 'UTF8')),
      'hex'
    )
    and gm.invite_expires_at > now()
    and lower(gm.email) = lower(verified_email)
  for update;

  if target_member.id is null then
    raise exception 'This invitation is invalid, expired, or belongs to another email address.';
  end if;

  if exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_member.group_id
      and gm.user_id = auth.uid()
  ) then
    raise exception 'You are already a member of this group.';
  end if;

  update public.group_members
  set
    user_id = auth.uid(),
    membership_status = 'active',
    invite_token_hash = null,
    invite_expires_at = null
  where id = target_member.id;

  return target_member.group_id;
end;
$function$;
