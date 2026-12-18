CREATE OR REPLACE FUNCTION public.expense_split_seed_index(p_seed text, p_member_count integer)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
DECLARE
  v_hash bigint := 2166136261;
  v_index integer;
BEGIN
  IF p_member_count <= 0 THEN
    RAISE EXCEPTION 'The split member count is invalid.';
  END IF;

  FOR v_index IN 1..length(coalesce(p_seed, ''))
  LOOP
    v_hash := ((v_hash # ascii(substr(p_seed, v_index, 1)))
      * 16777619) % 4294967296;
  END LOOP;

  RETURN (v_hash % p_member_count)::integer;
END;
$function$;
