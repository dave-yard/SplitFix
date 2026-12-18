CREATE OR REPLACE FUNCTION public.prevent_archived_group_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_group_id uuid;
  target_archived_at timestamptz;
  touches_archived_group boolean;
  is_group_row boolean := tg_table_name = 'groups';
  is_purge boolean := coalesce(
    pg_catalog.current_setting('kostenteiler.purge_expired_groups', true) = 'true',
    false
  );
begin
  if is_group_row then
    if tg_op = 'DELETE' then
      if is_purge then
        return old;
      end if;
      raise exception 'Groups can only be deleted by the scheduled retention cleanup.';
    end if;

    if old.archived_at is not null then
      raise exception 'Archived groups are read-only.';
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    select exists (
      select 1
      from public.groups g
      where g.id in (old.group_id, new.group_id)
        and g.archived_at is not null
    )
    into touches_archived_group;
  elsif tg_op = 'DELETE' then
    target_group_id := old.group_id;
  else
    target_group_id := new.group_id;
  end if;

  if tg_op <> 'UPDATE' then
    select g.archived_at
    into target_archived_at
    from public.groups g
    where g.id = target_group_id;

    touches_archived_group := target_archived_at is not null;
  end if;

  if touches_archived_group and not is_purge then
    raise exception 'Archived groups are read-only.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$function$;
