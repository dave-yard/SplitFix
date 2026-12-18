CREATE OR REPLACE FUNCTION public.get_group_invitation(p_token text)
 RETURNS TABLE(group_id uuid, group_name text, display_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  verified_email text;
begin
  select u.email into verified_email
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null;

  if verified_email is null then
    raise exception 'Sign in with the verified email address from the invitation.';
  end if;

  return query
  select g.id, g.name, gm.display_name
  from public.group_members gm
  join public.groups g on g.id = gm.group_id
  where gm.membership_status = 'pending'
    and gm.invite_token_hash = encode(
      sha256(convert_to(coalesce(p_token, ''), 'UTF8')),
      'hex'
    )
    and gm.invite_expires_at > now()
    and lower(gm.email) = lower(verified_email);

  if not found then
    raise exception 'This invitation is invalid, expired, or belongs to another email address.';
  end if;
end;
$function$;
