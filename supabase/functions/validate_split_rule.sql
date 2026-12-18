CREATE OR REPLACE FUNCTION public.validate_split_rule(p_group_id uuid, p_split_rule jsonb, p_amount_cents bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  split_mode text;
  selected_member_id uuid;
  shares jsonb;
  share jsonb;
  member_id uuid;
  share_value bigint;
  share_total bigint := 0;
  seen_member_ids uuid[] := array[]::uuid[];
  member_total integer;
  share_count integer;
BEGIN
  IF p_split_rule IS NULL OR jsonb_typeof(p_split_rule) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'The split rule is invalid.';
  END IF;

  split_mode := p_split_rule ->> 'mode';

  IF split_mode = 'equal' THEN
    RETURN;
  ELSIF split_mode = 'complete' THEN
    BEGIN
      selected_member_id := (p_split_rule ->> 'memberId')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'The selected person must be a member of this group.';
    END;

    IF NOT EXISTS (
      SELECT 1 FROM public.group_members AS gm
      WHERE gm.id = selected_member_id
        AND gm.group_id = p_group_id
        AND gm.membership_status <> 'removed'
    ) THEN
      RAISE EXCEPTION 'The selected person must be a member of this group.';
    END IF;
    RETURN;
  ELSIF split_mode IS NULL OR split_mode NOT IN ('percentage', 'fixed') THEN
    RAISE EXCEPTION 'The split mode is invalid.';
  END IF;

  shares := p_split_rule -> 'shares';
  IF jsonb_typeof(shares) IS DISTINCT FROM 'array' OR jsonb_array_length(shares) = 0 THEN
    RAISE EXCEPTION 'The split shares are invalid.';
  END IF;

  SELECT count(*)::integer INTO member_total
  FROM public.group_members AS gm
  WHERE gm.group_id = p_group_id
    AND gm.membership_status <> 'removed';

  share_count := jsonb_array_length(shares);
  IF share_count > member_total THEN
    RAISE EXCEPTION 'The split contains an unknown or duplicate group member.';
  END IF;

  FOR share IN SELECT value FROM jsonb_array_elements(shares)
  LOOP
    BEGIN
      member_id := (share ->> 'memberId')::uuid;
      share_value := CASE
        WHEN split_mode = 'percentage' THEN (share ->> 'basisPoints')::bigint
        ELSE (share ->> 'amountCents')::bigint
      END;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'The split shares are invalid.';
    END;

    IF NOT EXISTS (
      SELECT 1 FROM public.group_members AS gm
      WHERE gm.id = member_id
        AND gm.group_id = p_group_id
        AND gm.membership_status <> 'removed'
    ) THEN
      RAISE EXCEPTION 'The split contains an unknown or duplicate group member.';
    END IF;

    IF member_id = ANY(seen_member_ids) THEN
      RAISE EXCEPTION 'The split contains an unknown or duplicate group member.';
    END IF;
    seen_member_ids := pg_catalog.array_append(seen_member_ids, member_id);

    IF share_value < 0 OR (split_mode = 'percentage' AND share_value > 10000) THEN
      RAISE EXCEPTION 'The split shares are invalid.';
    END IF;

    share_total := share_total + share_value;
  END LOOP;

  IF split_mode = 'percentage' AND share_total <> 10000 THEN
    RAISE EXCEPTION 'Percentage shares must total exactly 100 percent.';
  END IF;

  IF split_mode = 'fixed'
     AND p_amount_cents IS NOT NULL
     AND share_total::numeric > abs(p_amount_cents::numeric) THEN
    RAISE EXCEPTION 'Fixed split amounts cannot exceed the absolute item amount.';
  END IF;
END;
$function$;
