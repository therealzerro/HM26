-- MKT-108 M5, stage 3b — "Check a number" (Signal Check) for a signed-in member.
-- STATUS: APPLIED 2026-12-14 as mkt108_m5c_member_signal_check (operator's yes).
--
-- ADDITIVE ONLY: one new function. No table, view, policy or grant changes.
-- (It replaces the member_signal_check that was drafted inside the stage 2b file;
-- that file now only closes the tables.)
--
-- WHAT IT RETURNS for one three-digit entry (Ledger wording rule B2, 2026-12-14):
--   the ZK6 score, the four readings, and which of TODAY's boards it is on.
--   Nothing else: no advice, no counts.
--
-- WHAT IT WILL NOT GIVE AWAY
--   "On today's {board} board" is answered ONLY from boards this member may already
--   see (member_boards: Free = the release clock, Pro = when written, late-board
--   rule applied). A Free member checking a number that sits on a covered Midday
--   or Evening board is told nothing about that board.
--   The stored score and the four stored readings are returned ONLY for an entry
--   on a board the member may see. For every other entry score and readings are
--   null. Two reasons, both checked on live rows 2026-12-14:
--     (1) a stored reading exists only for the day's ranked entries (scores 73–100
--         that day); returning it for any entry would tell a Free member which
--         numbers were ranked before their boards are released;
--     (2) the app's old fallback for an unranked entry (the any-order row's value
--         divided by 500) is not a score: that value runs 1–59, so every unranked
--         number would read 0–12. It is not carried over.
--
-- WHO GETS WHAT
--   Free: one check per Eastern day, counted by member_signal_check_use().
--   Pro:  not limited, not counted.
--   No signed-in user, or not three digits: refused, nothing counted.
--   EXECUTE: authenticated only.

CREATE FUNCTION public.member_signal_check(p_digits text) RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_use    json;
  v_today  date := (now() AT TIME ZONE 'America/New_York')::date;
  d        text[];
  v_set    text;     -- "{1,2,7}"  (combo_set)
  v_boards text[];
  v_scope  text;
  v_e      integer;  -- stored score and the four stored readings (only for a board the member may see)
  v_b      numeric; v_p numeric; v_c numeric; v_g numeric;
  v_score  integer;
BEGIN
  IF auth.uid() IS NULL OR p_digits IS NULL OR p_digits !~ '^[0-9]{3}$' THEN
    RETURN json_build_object('allowed', false, 'left', 0, 'refused', 'input');
  END IF;
  v_use := public.member_signal_check_use();
  IF NOT (v_use ->> 'allowed')::boolean THEN RETURN v_use; END IF;

  SELECT array_agg(x ORDER BY x) INTO d FROM unnest(string_to_array(p_digits, NULL)) AS x;
  v_set := '{' || array_to_string(d, ',') || '}';

  -- Only boards this member may see today.
  SELECT array_agg(DISTINCT b.scope) INTO v_boards
  FROM public.member_boards(v_today, v_today) b WHERE b.combo_set = v_set;
  v_scope := CASE WHEN 'allday' = ANY (v_boards) THEN 'allday'
                  WHEN 'midday' = ANY (v_boards) THEN 'midday'
                  WHEN 'evening' = ANY (v_boards) THEN 'evening' END;

  IF v_scope IS NOT NULL THEN
    SELECT x.signal_box, x.signal_pburst, x.signal_co, x.signal_dgc, x.energy_score INTO v_b, v_p, v_c, v_g, v_e
    FROM public.daily_intelligence x
    WHERE x.slate_date = v_today AND x.scope = v_scope AND x.combo_set = v_set
    ORDER BY x.created_at DESC LIMIT 1;
  END IF;

  v_score := CASE WHEN v_e IS NOT NULL THEN LEAST(100, v_e) END;

  RETURN json_build_object(
    'allowed', true, 'left', v_use -> 'left',
    'score', v_score,
    'readings', CASE WHEN v_b IS NOT NULL THEN json_build_object('box', v_b, 'pburst', v_p, 'co', v_c, 'dgc', v_g) END,
    'on_boards', COALESCE(to_json(v_boards), '[]'::json));
END;
$$;
REVOKE ALL ON FUNCTION public.member_signal_check(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_signal_check(text) TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_signal_check(text);
