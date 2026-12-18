CREATE OR REPLACE FUNCTION public.assign_next_group_sort_nr()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.user_id is not null then
    select coalesce(max(gm.sort_nr) + 1, 0)
    into new.sort_nr
    from public.group_members gm
    where gm.user_id = new.user_id;
  end if;

  return new;
end;
$function$;
