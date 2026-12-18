CREATE OR REPLACE FUNCTION public.assert_expense_item_write(p_group_id uuid, p_list_status text, p_permission text, p_name text, p_amount_cents bigint, p_paid_by_member_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
      and (
        gm.role = 'admin'
        or (p_permission = 'create' and gm.can_create_items)
        or (p_permission = 'edit' and gm.can_edit_items)
        or (p_permission = 'delete' and gm.can_delete_items)
      )
  ) then
    raise exception 'You are not allowed to perform this action on items.';
  end if;

  if exists (
    select 1 from public.groups g
    where g.id = p_group_id and g.archived_at is not null
  ) then
    raise exception 'Archived groups are read-only.';
  end if;

  if p_list_status <> 'open' then
    raise exception 'Items can only be changed on open expense lists.';
  end if;

  if p_permission <> 'delete' then
    if char_length(btrim(coalesce(p_name, ''))) not between 1 and 120 then
      raise exception 'Item name must contain between 1 and 120 characters.';
    end if;

  -- Rabatte könnne zu Abzügen führen
  --  if p_amount_cents is null or p_amount_cents <= 0 then
  --    raise exception 'The amount must be greater than zero.';
  --  end if;

    if not exists (
      select 1 from public.group_members gm
      where gm.id = p_paid_by_member_id and gm.group_id = p_group_id
    ) then
      raise exception 'The payer must be a member of this group.';
    end if;
  end if;
end;$function$;
