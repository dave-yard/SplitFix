CREATE OR REPLACE FUNCTION public.private_rebalance_open_split_rule(p_group_id uuid, p_split_rule jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_mode text;
  v_field text;
  v_invalid_count integer;
  v_invalid_total bigint;
  v_remaining_count integer;
  v_base bigint;
  v_remainder bigint;
  v_new_shares jsonb;
BEGIN
  IF p_split_rule IS NULL OR jsonb_typeof(p_split_rule) IS DISTINCT FROM 'object' THEN
    RETURN p_split_rule;
  END IF;

  v_mode := p_split_rule ->> 'mode';

  IF v_mode = 'complete' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.group_members AS gm
      WHERE gm.group_id = p_group_id
        AND gm.id::text = p_split_rule ->> 'memberId'
        AND gm.membership_status <> 'removed'
    ) THEN
      RETURN '{"mode":"equal"}'::jsonb;
    END IF;
    RETURN p_split_rule;
  END IF;

  IF v_mode NOT IN ('percentage', 'fixed')
     OR jsonb_typeof(p_split_rule -> 'shares') IS DISTINCT FROM 'array' THEN
    RETURN p_split_rule;
  END IF;

  v_field := CASE WHEN v_mode = 'percentage' THEN 'basisPoints' ELSE 'amountCents' END;

  SELECT
    count(*) FILTER (
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.group_members AS gm
        WHERE gm.group_id = p_group_id
          AND gm.id::text = share.value ->> 'memberId'
          AND gm.membership_status <> 'removed'
      )
    )::integer,
    coalesce(
      sum(coalesce((share.value ->> v_field)::bigint, 0)) FILTER (
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.group_members AS gm
          WHERE gm.group_id = p_group_id
            AND gm.id::text = share.value ->> 'memberId'
            AND gm.membership_status <> 'removed'
        )
      ),
      0
    )::bigint
  INTO v_invalid_count, v_invalid_total
  FROM jsonb_array_elements(p_split_rule -> 'shares') AS share(value);

  IF v_invalid_count = 0 THEN
    RETURN p_split_rule;
  END IF;

  SELECT count(*)::integer
  INTO v_remaining_count
  FROM public.group_members AS gm
  WHERE gm.group_id = p_group_id
    AND gm.membership_status <> 'removed';

  IF v_remaining_count = 0 THEN
    RAISE EXCEPTION 'Cannot redistribute a split without remaining group members.';
  END IF;

  v_base := v_invalid_total / v_remaining_count;
  v_remainder := v_invalid_total % v_remaining_count;

  WITH eligible AS (
    SELECT
      gm.id,
      row_number() OVER (ORDER BY gm.id::text)::bigint AS member_rank,
      coalesce((
        SELECT sum(coalesce((share.value ->> v_field)::bigint, 0))::bigint
        FROM jsonb_array_elements(p_split_rule -> 'shares') AS share(value)
        WHERE share.value ->> 'memberId' = gm.id::text
      ), 0)::bigint AS existing_value
    FROM public.group_members AS gm
    WHERE gm.group_id = p_group_id
      AND gm.membership_status <> 'removed'
  )
  SELECT coalesce(
    jsonb_agg(
      CASE
        WHEN v_mode = 'percentage' THEN jsonb_build_object(
          'memberId', eligible.id::text,
          'basisPoints', eligible.existing_value + v_base
            + CASE WHEN eligible.member_rank <= v_remainder THEN 1 ELSE 0 END
        )
        ELSE jsonb_build_object(
          'memberId', eligible.id::text,
          'amountCents', eligible.existing_value + v_base
            + CASE WHEN eligible.member_rank <= v_remainder THEN 1 ELSE 0 END
        )
      END
      ORDER BY eligible.id::text
    ),
    '[]'::jsonb
  )
  INTO v_new_shares
  FROM eligible;

  RETURN p_split_rule || jsonb_build_object('shares', v_new_shares);
END;
$function$;
