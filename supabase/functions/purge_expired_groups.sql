CREATE OR REPLACE FUNCTION public.purge_expired_groups()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  deleted_group_count integer;
begin
  perform pg_catalog.set_config(
    'kostenteiler.purge_expired_groups',
    'true',
    true
  );

  delete from public.expense_lists
  where group_id in (
    select g.id
    from public.groups g
    where g.archived_at <= pg_catalog.now() - interval '6 months'
  );

  delete from public.group_members
  where group_id in (
    select g.id
    from public.groups g
    where g.archived_at <= pg_catalog.now() - interval '6 months'
  );

  delete from public.groups
  where archived_at <= pg_catalog.now() - interval '6 months';

  get diagnostics deleted_group_count = row_count;
  return deleted_group_count;
end;
$function$;
