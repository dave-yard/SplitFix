CREATE OR REPLACE FUNCTION public.calculate_expense_split_allocations(p_group_id uuid, p_amount_cents bigint, p_rule jsonb, p_remainder_rule jsonb, p_seed text)
 RETURNS TABLE(member_id uuid, amount_cents bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_mode text;
  v_member_count integer;
  v_base_cents bigint;
  v_remainder_count bigint;
  v_start_index integer;
  v_fixed_total bigint;
  v_remaining_cents bigint;
  v_abs_amount bigint;
  v_sign integer;
BEGIN
  IF p_amount_cents = '-9223372036854775808'::bigint THEN
    RAISE EXCEPTION 'The absolute item amount is outside the supported range.';
  END IF;

  v_abs_amount := abs(p_amount_cents);
  v_sign := CASE WHEN p_amount_cents < 0 THEN -1 ELSE 1 END;

  SELECT count(*)::integer INTO v_member_count
  FROM public.group_members AS gm
  WHERE gm.group_id = p_group_id
    AND gm.membership_status <> 'removed';

  IF v_member_count = 0 THEN
    RAISE EXCEPTION 'No group members are available for the split.';
  END IF;

  v_mode := p_rule ->> 'mode';

  IF v_mode = 'equal' THEN
    v_base_cents := v_abs_amount / v_member_count;
    v_remainder_count := v_abs_amount % v_member_count;
    v_start_index := public.expense_split_seed_index(p_seed, v_member_count);

    RETURN QUERY
    SELECT ordered.id,
           (v_base_cents + CASE
             WHEN mod(ordered.row_number - 1 - v_start_index + v_member_count, v_member_count)
                  < v_remainder_count THEN 1 ELSE 0
           END) * v_sign
    FROM (
      SELECT gm.id,
             row_number() OVER (ORDER BY gm.id::text)::integer AS row_number
      FROM public.group_members AS gm
      WHERE gm.group_id = p_group_id
        AND gm.membership_status <> 'removed'
    ) AS ordered;
    RETURN;
  END IF;

  IF v_mode = 'complete' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.group_members AS gm
      WHERE gm.group_id = p_group_id
        AND gm.id = (p_rule ->> 'memberId')::uuid
        AND gm.membership_status <> 'removed'
    ) THEN
      RAISE EXCEPTION 'The selected person is not a group member.';
    END IF;

    RETURN QUERY
    SELECT gm.id,
           CASE WHEN gm.id = (p_rule ->> 'memberId')::uuid
                THEN p_amount_cents ELSE 0::bigint END
    FROM public.group_members AS gm
    WHERE gm.group_id = p_group_id
      AND gm.membership_status <> 'removed';
    RETURN;
  END IF;

  IF v_mode = 'percentage' THEN
    IF (
      SELECT count(DISTINCT value ->> 'memberId')
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
    ) <> (
      SELECT count(*) FROM jsonb_array_elements(p_rule -> 'shares') AS value
    )
    OR (
      SELECT coalesce(sum((value ->> 'basisPoints')::integer), 0)
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
    ) <> 10000
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
      LEFT JOIN public.group_members AS gm
        ON gm.group_id = p_group_id
       AND gm.id::text = value ->> 'memberId'
       AND gm.membership_status <> 'removed'
      WHERE gm.id IS NULL
         OR (value ->> 'basisPoints')::integer < 0
         OR (value ->> 'basisPoints')::integer > 10000
    ) THEN
      RAISE EXCEPTION 'Percentage shares must total exactly 100 percent.';
    END IF;

    RETURN QUERY
    WITH fractional AS (
      SELECT gm.id,
             floor(v_abs_amount::numeric
               * coalesce(share.value ->> 'basisPoints', '0')::bigint
               / 10000)::bigint AS base_amount,
             ((v_abs_amount::numeric
               * coalesce(share.value ->> 'basisPoints', '0')::bigint)
               % 10000)::bigint AS fractional_remainder
      FROM public.group_members AS gm
      LEFT JOIN LATERAL (
        SELECT value
        FROM jsonb_array_elements(p_rule -> 'shares') AS value
        WHERE value ->> 'memberId' = gm.id::text
      ) AS share ON true
      WHERE gm.group_id = p_group_id
        AND gm.membership_status <> 'removed'
    ), ranked AS (
      SELECT fractional.*,
             row_number() OVER (ORDER BY fractional_remainder DESC, id::text)::integer
               AS remainder_rank
      FROM fractional
    )
    SELECT id,
           (base_amount + CASE
             WHEN remainder_rank <= v_abs_amount - (SELECT sum(base_amount) FROM ranked)
             THEN 1 ELSE 0 END) * v_sign
    FROM ranked;
    RETURN;
  END IF;

  IF v_mode = 'fixed' THEN
    IF (
      SELECT count(DISTINCT value ->> 'memberId')
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
    ) <> (
      SELECT count(*) FROM jsonb_array_elements(p_rule -> 'shares') AS value
    )
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
      LEFT JOIN public.group_members AS gm
        ON gm.group_id = p_group_id
       AND gm.id::text = value ->> 'memberId'
       AND gm.membership_status <> 'removed'
      WHERE gm.id IS NULL OR (value ->> 'amountCents')::bigint < 0
    ) THEN
      RAISE EXCEPTION 'The split shares are invalid.';
    END IF;

    SELECT coalesce(sum((value ->> 'amountCents')::bigint), 0)
    INTO v_fixed_total
    FROM jsonb_array_elements(p_rule -> 'shares') AS value;

    IF v_fixed_total > v_abs_amount THEN
      RAISE EXCEPTION 'Fixed split amounts cannot exceed the absolute item amount.';
    END IF;

    v_remaining_cents := v_abs_amount - v_fixed_total;

    RETURN QUERY
    WITH fixed_amounts AS (
      SELECT (value ->> 'memberId')::uuid AS fixed_member_id,
             (value ->> 'amountCents')::bigint AS fixed_amount
      FROM jsonb_array_elements(p_rule -> 'shares') AS value
    ), remainder_amounts AS (
      SELECT split.member_id, split.amount_cents
      FROM public.calculate_expense_split_allocations(
        p_group_id,
        v_remaining_cents,
        CASE
          WHEN coalesce(p_remainder_rule ->> 'mode', 'equal') = 'fixed'
            THEN '{"mode":"equal"}'::jsonb
          ELSE coalesce(p_remainder_rule, '{"mode":"equal"}'::jsonb)
        END,
        '{"mode":"equal"}'::jsonb,
        p_seed
      ) AS split
      WHERE v_remaining_cents > 0
    )
    SELECT gm.id,
           (coalesce(fixed_amounts.fixed_amount, 0)
             + coalesce(remainder_amounts.amount_cents, 0)) * v_sign
    FROM public.group_members AS gm
    LEFT JOIN fixed_amounts ON fixed_amounts.fixed_member_id = gm.id
    LEFT JOIN remainder_amounts ON remainder_amounts.member_id = gm.id
    WHERE gm.group_id = p_group_id
      AND gm.membership_status <> 'removed';
    RETURN;
  END IF;

  RAISE EXCEPTION 'The split mode is invalid.';
END;
$function$;
