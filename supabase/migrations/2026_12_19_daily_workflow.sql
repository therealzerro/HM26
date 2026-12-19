-- DAILY-WORKFLOW-1 (the operator, 12/19 3:25 AM ET): "Run Daily Workflow" in the console. DRAFT: not applied; applying it is the operator's own word.
-- Needs 2026_12_18_reel_runs.sql (live). Apply BEFORE 2026_12_19_reel_midday.sql.
-- The database keeps one row per press and lets one step go at a time. It computes nothing: each step is one of the functions Admin calls.
--   workflow_runs           one row per press, the steps done and their one-line answers.
--   workflow_open           the run that is going. One that went quiet for 4 minutes (a step ends within 150 seconds) is not going.
--   console_workflow        what the console shows. console_workflow_start: one at a time, and never beside a reel run.
--   console_workflow_step   takes the next step; it cannot be skipped, repeated or taken twice. workflow_step_done: its answer.
-- Every function is for the service role alone. No timer: nothing here starts by itself (OPS-01).
CREATE TABLE IF NOT EXISTS public.workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), day_et date NOT NULL, operator_id uuid NOT NULL, pressed_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(), busy boolean NOT NULL DEFAULT false, step int NOT NULL DEFAULT 0, lines jsonb NOT NULL DEFAULT '[]'::jsonb, ended_at timestamptz, ok boolean);
CREATE INDEX IF NOT EXISTS workflow_runs_pressed ON public.workflow_runs (pressed_at DESC);
ALTER TABLE public.workflow_runs ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.workflow_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.workflow_runs TO service_role;

CREATE OR REPLACE FUNCTION public.workflow_open() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT w.id FROM public.workflow_runs w WHERE w.ended_at IS NULL AND w.last_at > now() - interval '4 minutes' ORDER BY w.pressed_at DESC LIMIT 1;
$f$;
-- How many of the day's three boards are stored and live.
CREATE OR REPLACE FUNCTION public.boards_stored(p_day date) RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT count(DISTINCT s.scope)::int FROM public.slate_snapshots s WHERE s.slate_date = p_day AND s.deleted_at IS NULL AND s.mode = 'balanced' AND s.scope IN ('midday', 'evening', 'allday');
$f$;
CREATE OR REPLACE FUNCTION public.workflow_view(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('id', w.id, 'day', w.day_et, 'pressed_at', w.pressed_at, 'ended_at', w.ended_at, 'step', w.step, 'busy', w.busy, 'lines', w.lines,
      'state', CASE WHEN w.ended_at IS NOT NULL THEN CASE WHEN w.ok THEN 'done' ELSE 'failed' END WHEN w.id = public.workflow_open() THEN 'going' ELSE 'stopped' END)
    FROM public.workflow_runs w WHERE w.id = p_id;
$f$;
CREATE OR REPLACE FUNCTION public.console_workflow(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('boards', public.boards_stored(v_day), 'reels', EXISTS (SELECT 1 FROM public.marketing_reels r WHERE r.reel_date = v_day), 'reel_run', public.reel_run_open() IS NOT NULL,
    'run', (SELECT public.workflow_view(w.id) FROM public.workflow_runs w WHERE w.day_et = v_day ORDER BY w.pressed_at DESC LIMIT 1));
END $f$;
-- p_again: the operator has read that today's boards are already stored.
CREATE OR REPLACE FUNCTION public.console_workflow_start(p_operator uuid, p_again boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_id uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM pg_advisory_xact_lock(hashtextextended('reel_runs', 0));   -- the reel runs' own lock: the two never start side by side
  IF public.workflow_open() IS NOT NULL THEN RAISE EXCEPTION 'The Daily Workflow is already running.'; END IF;
  IF public.reel_run_open() IS NOT NULL THEN RAISE EXCEPTION 'Reels are being made from today''s boards. Wait for that run to finish.'; END IF;
  IF public.boards_stored(v_day) > 0 AND p_again IS NOT TRUE THEN RAISE EXCEPTION 'Today''s boards are already stored. Confirm to make them again.'; END IF;
  UPDATE public.workflow_runs SET ended_at = now(), ok = false, busy = false WHERE ended_at IS NULL;   -- one that went quiet
  INSERT INTO public.workflow_runs (day_et, operator_id) VALUES (v_day, p_operator) RETURNING id INTO v_id;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'workflow_start', NULL, NULL, jsonb_build_object('day', v_day, 'again', coalesce(p_again, false)));
  RETURN public.workflow_view(v_id);
END $f$;
CREATE OR REPLACE FUNCTION public.console_workflow_step(p_operator uuid, p_id uuid, p_step int) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM pg_advisory_xact_lock(hashtextextended('reel_runs', 0));
  IF public.workflow_open() IS DISTINCT FROM p_id THEN RAISE EXCEPTION 'This run has ended. Start it again.'; END IF;
  UPDATE public.workflow_runs SET busy = true, last_at = now() WHERE id = p_id AND NOT busy AND step = p_step - 1 AND p_step BETWEEN 1 AND 5 RETURNING day_et INTO v_day;
  IF v_day IS NULL THEN RAISE EXCEPTION 'That step is already done or running.'; END IF;
  RETURN jsonb_build_object('day', v_day);
END $f$;
-- p_stop: the step that may not fail failed. The run is good only when all five steps were.
CREATE OR REPLACE FUNCTION public.workflow_step_done(p_id uuid, p_step int, p_ok boolean, p_stop boolean, p_line text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  UPDATE public.workflow_runs SET busy = false, step = p_step, last_at = now(), lines = lines || jsonb_build_object('ok', p_ok, 'line', left(p_line, 300)) WHERE id = p_id AND busy AND ended_at IS NULL AND step = p_step - 1;
  UPDATE public.workflow_runs w SET ended_at = now(), ok = NOT EXISTS (SELECT 1 FROM jsonb_array_elements(w.lines) l WHERE NOT (l->>'ok')::boolean) AND w.step = 5
   WHERE w.id = p_id AND w.ended_at IS NULL AND w.step = p_step AND NOT w.busy AND (p_step = 5 OR p_stop);
  RETURN public.workflow_view(p_id);
END $f$;
REVOKE ALL ON FUNCTION public.workflow_open(), public.boards_stored(date), public.workflow_view(uuid), public.console_workflow(uuid), public.console_workflow_start(uuid, boolean), public.console_workflow_step(uuid, uuid, int), public.workflow_step_done(uuid, int, boolean, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workflow_open(), public.boards_stored(date), public.workflow_view(uuid), public.console_workflow(uuid), public.console_workflow_start(uuid, boolean), public.console_workflow_step(uuid, uuid, int), public.workflow_step_done(uuid, int, boolean, boolean, text) TO service_role;
NOTIFY pgrst, 'reload schema';
-- Undo (after undoing 2026_12_19_reel_midday.sql): DROP the seven functions above; DROP TABLE public.workflow_runs.
