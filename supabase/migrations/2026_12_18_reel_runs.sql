-- CONSOLE-REELS-1 part B (Ledger 12/18 10:45 and 11:12 AM ET): "Assemble today's reels". DRAFT: not applied; applying it is the operator's own word.
-- Needs 2026_12_18_console_reels.sql. Then the functions reel-gate and console-pro, then the console.
--   reel_runs               one row per press. What the run said is kept here, never in the public log.
--   console_reel_run        the newest run as the console shows it, and what is missing today.
--   console_reel_run_start  one at a time. Builds only what today does not have yet: a second build of a reel would wipe its "posted" mark.
--   reel_run_open           the run the gate serves. No open run = the run's key opens nothing.
--   reel_run_mark, reel_run_end   the runner's own two reports.
-- Every function is for the service role alone.

CREATE TABLE IF NOT EXISTS public.reel_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date NOT NULL, lanes text[] NOT NULL, operator_id uuid NOT NULL,
  pressed_at timestamptz NOT NULL DEFAULT now(), began_at timestamptz, ended_at timestamptz,
  ok boolean, stage text, outcomes jsonb NOT NULL DEFAULT '[]'::jsonb, said text);
CREATE INDEX IF NOT EXISTS reel_runs_pressed ON public.reel_runs (pressed_at DESC);
ALTER TABLE public.reel_runs ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.reel_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reel_runs TO service_role;

-- 100 minutes: the job's own limit is 90. A run that never reported its end stops counting as open by itself.
CREATE OR REPLACE FUNCTION public.reel_run_open() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT r.id FROM public.reel_runs r WHERE r.ended_at IS NULL AND r.pressed_at > now() - interval '100 minutes' ORDER BY r.pressed_at DESC LIMIT 1;
$f$;
-- The lanes of scripts/run-daily-reels.sh that today does not have. Match and Record reels are dated the day they grade: yesterday.
CREATE OR REPLACE FUNCTION public.reel_lanes_missing(p_day date) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(array_agg(l.lane ORDER BY l.nth), '{}') FROM (VALUES (1, 'verify', ARRAY['verify'], 1), (2, 'allday', ARRAY['allday_pro', 'allday_free'], 0), (3, 'midday', ARRAY['midday_pro', 'midday_free'], 0),
      (4, 'evening', ARRAY['evening_pro', 'evening_free'], 0), (5, 'record', ARRAY['record_public'], 1)) l(nth, lane, kinds, back)
   WHERE (SELECT count(*) FROM public.marketing_reels r WHERE r.kind = ANY (l.kinds) AND r.reel_date = p_day - l.back) < cardinality(l.kinds);
$f$;

CREATE OR REPLACE FUNCTION public.console_reel_run(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_open uuid := public.reel_run_open();
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('missing', public.reel_lanes_missing((now() AT TIME ZONE 'America/New_York')::date),
    'minutes', (SELECT ceil(extract(epoch FROM r.ended_at - r.pressed_at) / 60) FROM public.reel_runs r WHERE r.ok AND cardinality(r.lanes) = 5 ORDER BY r.pressed_at DESC LIMIT 1),
    'run', (SELECT jsonb_build_object('state', CASE WHEN r.ended_at IS NOT NULL THEN CASE WHEN r.ok THEN 'done' ELSE 'failed' END WHEN r.id IS DISTINCT FROM v_open THEN 'failed' WHEN r.began_at IS NULL THEN 'started' ELSE 'running' END,
        'pressed_at', r.pressed_at, 'ended_at', r.ended_at, 'stage', CASE WHEN r.ended_at IS NULL AND r.id IS DISTINCT FROM v_open THEN 'silent' ELSE r.stage END, 'outcomes', r.outcomes, 'said', CASE WHEN r.ok THEN NULL ELSE r.said END)
      FROM public.reel_runs r ORDER BY r.pressed_at DESC LIMIT 1));
END $f$;

CREATE OR REPLACE FUNCTION public.console_reel_run_start(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_lanes text[]; v_id uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM pg_advisory_xact_lock(hashtextextended('reel_runs', 0));
  IF public.reel_run_open() IS NOT NULL THEN RAISE EXCEPTION 'A run is already going. Wait for it to finish.'; END IF;
  v_lanes := public.reel_lanes_missing(v_day);
  IF cardinality(v_lanes) = 0 THEN RAISE EXCEPTION 'Today''s reels are already made.'; END IF;
  INSERT INTO public.reel_runs (day_et, lanes, operator_id) VALUES (v_day, v_lanes, p_operator) RETURNING id INTO v_id;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'reel_run_start', NULL, NULL, jsonb_build_object('lanes', v_lanes));
  RETURN jsonb_build_object('id', v_id, 'lanes', v_lanes);
END $f$;

CREATE OR REPLACE FUNCTION public.reel_run_mark(p_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  UPDATE public.reel_runs SET began_at = coalesce(began_at, now()) WHERE id = p_id AND ended_at IS NULL;
$f$;
CREATE OR REPLACE FUNCTION public.reel_run_end(p_id uuid, p_ok boolean, p_stage text, p_outcomes jsonb, p_said text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  UPDATE public.reel_runs SET ended_at = now(), ok = p_ok, stage = left(p_stage, 40), outcomes = coalesce(p_outcomes, '[]'::jsonb), said = right(p_said, 6000) WHERE id = p_id AND ended_at IS NULL;
$f$;

REVOKE ALL ON FUNCTION public.reel_run_open(), public.reel_lanes_missing(date), public.console_reel_run(uuid), public.console_reel_run_start(uuid), public.reel_run_mark(uuid), public.reel_run_end(uuid, boolean, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reel_run_open(), public.reel_lanes_missing(date), public.console_reel_run(uuid), public.console_reel_run_start(uuid), public.reel_run_mark(uuid), public.reel_run_end(uuid, boolean, text, jsonb, text) TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: DROP FUNCTION the six above; DROP TABLE public.reel_runs.
