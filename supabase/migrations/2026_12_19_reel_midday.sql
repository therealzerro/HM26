-- REEL-MIDDAY-1 (Ledger 12/19 2:20 AM ET): "Assemble Midday verify" in the console. DRAFT: not applied; applying it is the operator's own word.
-- Needs 2026_12_18_reel_runs.sql and 2026_12_18_console_reels_2.sql (both live). Then the functions reel-gate and console-pro, then the console.
--   reel_midday_why            why the same-day Midday match reel cannot be made now; null = it can. The renderer's own conditions, asked first.
--                              Matches are the board's six against the day's stored draws, late draws left out. No stored match flag is read.
--   console_reel_midday_start  one run at a time, this one and the morning's together: same lock, same table. Only ever the lane verify_midday.
--   console_reel_run           as before for the morning run, and the Midday run beside it.
-- No table changes. Every function is for the service role alone.

CREATE OR REPLACE FUNCTION public.reel_midday_why(p_day date) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_mid int; v_usual int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.marketing_reels r WHERE r.kind = 'verify_midday' AND r.reel_date = p_day) THEN RETURN 'made'; END IF;   -- posted or not: never made twice
  SELECT count(*) INTO v_mid FROM public.histories h WHERE h.date_et = p_day AND h.session = 'midday';
  IF v_mid = 0 THEN RETURN 'results'; END IF;
  -- The usual count: the middle one of the same weekday in the last 28 days, else of any day in them. Under 85% of it the import is not whole.
  WITH n AS (SELECT h.date_et, count(*)::int AS c FROM public.histories h WHERE h.date_et >= p_day - 28 AND h.date_et < p_day AND h.session = 'midday' GROUP BY h.date_et)
  SELECT coalesce((SELECT (array_agg(n.c ORDER BY n.c))[count(*) / 2 + 1] FROM n WHERE extract(dow FROM n.date_et) = extract(dow FROM p_day)), (SELECT (array_agg(n.c ORDER BY n.c))[count(*) / 2 + 1] FROM n), v_mid) INTO v_usual;
  IF v_mid < ceil(0.85 * v_usual) THEN RETURN 'partial'; END IF;
  IF EXISTS (SELECT 1 FROM public.histories h WHERE h.date_et = p_day AND h.session = 'evening') THEN RETURN 'evening'; END IF;
  -- The reel shows when both morning boards were posted and when they were graded.
  IF (SELECT count(DISTINCT r.kind) FROM public.marketing_reels r WHERE r.reel_date = p_day AND r.kind IN ('midday_free', 'allday_free') AND r.posted_at IS NOT NULL) < 2 THEN RETURN 'posted'; END IF;
  IF (SELECT count(DISTINCT a.scope) FROM public.adaptive_tracking a WHERE a.slate_date = p_day AND a.scope IN ('midday', 'allday') AND a.mode = 'balanced' AND a.result_at IS NOT NULL) < 2 THEN RETURN 'results'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.adaptive_tracking a
      JOIN public.histories h ON h.date_et = a.slate_date AND h.session = 'midday' AND h.comboset_sorted = a.combo_set
     WHERE a.slate_date = p_day AND a.scope = 'midday' AND a.posted_order IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = h.jurisdiction AND c.cutoff_et < TIME '16:00')
       AND NOT EXISTS (SELECT 1 FROM public.board_after_draw(p_day, p_day) l WHERE l.scope = 'midday' AND (l.after_draw OR l.no_marks OR (h.jurisdiction || '|midday') = ANY (l.late_draws))))
  THEN RETURN 'none'; END IF;
  RETURN NULL;
END $f$;

CREATE OR REPLACE FUNCTION public.reel_run_view(p_midday boolean) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('state', CASE WHEN r.ended_at IS NOT NULL THEN CASE WHEN r.ok THEN 'done' ELSE 'failed' END WHEN r.id IS DISTINCT FROM o.id THEN 'failed' WHEN r.began_at IS NULL THEN 'started' ELSE 'running' END,
      'pressed_at', r.pressed_at, 'ended_at', r.ended_at, 'stage', CASE WHEN r.ended_at IS NULL AND r.id IS DISTINCT FROM o.id THEN 'silent' ELSE r.stage END, 'outcomes', r.outcomes, 'said', CASE WHEN r.ok THEN NULL ELSE r.said END,
      'lanes', to_jsonb(r.lanes), 'made', CASE WHEN r.ended_at IS NOT NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('kind', m.kind, 'at', m.updated_at) ORDER BY m.updated_at)
        FROM public.marketing_reels m WHERE m.updated_at >= r.pressed_at AND m.status = 'ready' AND m.reel_date BETWEEN r.day_et - 1 AND r.day_et
         AND CASE WHEN p_midday THEN m.kind = 'verify_midday' ELSE split_part(m.kind, '_', 1) = ANY (r.lanes) AND m.kind <> 'verify_midday' END), '[]'::jsonb) END)
    FROM public.reel_runs r, (SELECT public.reel_run_open() AS id) o
   WHERE ('verify_midday' = ANY (r.lanes)) = p_midday ORDER BY r.pressed_at DESC LIMIT 1;
$f$;

CREATE OR REPLACE FUNCTION public.console_reel_run(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('missing', public.reel_lanes_missing(v_day),
    'minutes', (SELECT ceil(extract(epoch FROM r.ended_at - r.pressed_at) / 60) FROM public.reel_runs r WHERE r.ok AND cardinality(r.lanes) = 5 ORDER BY r.pressed_at DESC LIMIT 1),
    'run', public.reel_run_view(false),
    'going', (SELECT CASE WHEN 'verify_midday' = ANY (r.lanes) THEN 'midday' ELSE 'day' END FROM public.reel_runs r WHERE r.id = public.reel_run_open()),
    'midday', (SELECT jsonb_build_object('why', public.reel_midday_why(v_day), 'runs', count(*), 'minutes', ceil((array_agg(x.m ORDER BY x.m))[count(*) / 2 + 1]), 'run', public.reel_run_view(true))   -- the middle one of the last five good runs
      FROM (SELECT extract(epoch FROM r.ended_at - r.pressed_at) / 60 AS m FROM public.reel_runs r WHERE r.ok AND 'verify_midday' = ANY (r.lanes) ORDER BY r.pressed_at DESC LIMIT 5) x));
END $f$;

CREATE OR REPLACE FUNCTION public.console_reel_midday_start(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_why text; v_id uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM pg_advisory_xact_lock(hashtextextended('reel_runs', 0));
  IF public.reel_run_open() IS NOT NULL THEN RAISE EXCEPTION 'A run is already going. Wait for it to finish.'; END IF;
  v_why := public.reel_midday_why(v_day);
  IF v_why IS NOT NULL THEN
    RAISE EXCEPTION '%', CASE v_why WHEN 'made' THEN 'Already made today.' WHEN 'results' THEN 'Midday results are not in yet.' WHEN 'partial' THEN 'Some Midday results are still missing.'
      WHEN 'evening' THEN 'Evening results are in. This reel is made before them.' WHEN 'posted' THEN 'First mark today''s All-Day Free and Midday Free reels posted.' ELSE 'No Midday match today. Nothing to make.' END;
  END IF;
  INSERT INTO public.reel_runs (day_et, lanes, operator_id) VALUES (v_day, ARRAY['verify_midday'], p_operator) RETURNING id INTO v_id;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'reel_run_start', NULL, NULL, jsonb_build_object('lanes', ARRAY['verify_midday']));
  RETURN jsonb_build_object('id', v_id, 'lanes', ARRAY['verify_midday']);
END $f$;

REVOKE ALL ON FUNCTION public.reel_midday_why(date), public.reel_run_view(boolean), public.console_reel_run(uuid), public.console_reel_midday_start(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reel_midday_why(date), public.reel_run_view(boolean), public.console_reel_run(uuid), public.console_reel_midday_start(uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
-- Undo: run console_reel_run again from 2026_12_18_console_reels_2.sql; DROP FUNCTION public.console_reel_midday_start(uuid), public.reel_run_view(boolean), public.reel_midday_why(date).
