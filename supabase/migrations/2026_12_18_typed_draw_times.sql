-- DRAW-TIMES-1 (Ledger 12/18 12:40 and 1:20 AM ET): the console place to type draw times. DRAFT: not applied; applying it is the operator's own word.
-- Needs OPS-13 (operator_log, console_require_operator) and console_reason (CONSOLE-2), both live.
--
--   typed_draw_times           one row per state: zone, draws [{name, at 'HH:MM', days}], the day typed, by whom. No browser grant.
--   console_draw_times         the operator reads them (console-pro).
--   console_draw_times_set     he writes one state's times, or takes them away (empty list), with a reason, logged in the same transaction.
--   site_typed_draw_times()    the site's read-only login reads them at build time.
-- SHOWN IN A STATE'S DRAW SCHEDULE ONLY, marked as entered by hand with the date. draw_cutoffs, the on-time rule, the Played log and "next draw" read none of it.
-- The lists below are constants/typedTimes.ts; a test holds them equal.

CREATE TABLE IF NOT EXISTS public.typed_draw_times (
  stream     text PRIMARY KEY CHECK (stream IN ('AZ', 'CA', 'CO', 'CT', 'IL', 'IA', 'KS', 'LA', 'MO', 'NE', 'NY', 'NC', 'OK', 'ON', 'QC', 'TN', 'WV', 'W.Canada')),
  zone       text NOT NULL CHECK (zone IN ('ET', 'CT', 'MT', 'PT')),
  draws      jsonb NOT NULL CHECK (jsonb_typeof(draws) = 'array'),
  typed_on   date NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid
);
ALTER TABLE public.typed_draw_times ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.typed_draw_times FROM PUBLIC, anon, authenticated;

-- The operator's own entry of 12/18, as the site shows it today (HAND_TIMES in site/drawTimes.ts).
INSERT INTO public.typed_draw_times (stream, zone, draws, typed_on) VALUES
  ('NC', 'ET', '[{"name":"Daytime","at":"15:00","days":"daily"},{"name":"Evening","at":"23:22","days":"daily"}]', '2026-12-18'),
  ('TN', 'CT', '[{"name":"Morning","at":"09:28","days":"Monday to Saturday"},{"name":"Midday","at":"12:28","days":"Monday to Saturday"},{"name":"Evening","at":"18:28","days":"daily"}]', '2026-12-18'),
  ('NY', 'ET', '[{"name":"Midday","at":"14:30","days":"daily"},{"name":"Evening","at":"22:30","days":"daily"}]', '2026-12-18')
ON CONFLICT (stream) DO NOTHING;

CREATE OR REPLACE FUNCTION public.site_typed_draw_times() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(jsonb_agg(jsonb_build_object('stream', t.stream, 'zone', t.zone, 'draws', t.draws, 'typed_on', t.typed_on) ORDER BY t.stream), '[]'::jsonb) FROM public.typed_draw_times t;
$f$;

CREATE OR REPLACE FUNCTION public.console_draw_times(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN public.site_typed_draw_times();
END $f$;

CREATE OR REPLACE FUNCTION public.console_draw_times_set(p_operator uuid, p_stream text, p_zone text, p_draws jsonb, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_reason text; v_draws jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_reason := public.console_reason(p_reason);
  IF jsonb_typeof(p_draws) IS DISTINCT FROM 'array' OR jsonb_array_length(p_draws) > 5 THEN RAISE EXCEPTION 'At most 5 draws.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_draws) d WHERE coalesce(d->>'name', '') NOT IN ('Morning', 'Midday', 'Day', 'Daytime', 'Evening', 'Night', 'Daily draw')
       OR coalesce(d->>'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(d->>'days', '') NOT IN ('daily', 'Monday to Saturday', 'Monday to Friday', 'Sunday'))
    THEN RAISE EXCEPTION 'A draw has no name, no time or no days. Nothing was changed.'; END IF;
  IF (SELECT count(*) <> count(DISTINCT (d->>'name', d->>'days')) FROM jsonb_array_elements(p_draws) d) THEN RAISE EXCEPTION 'Two draws have the same name and the same days.'; END IF;
  IF p_stream IS NULL OR p_stream NOT IN ('AZ', 'CA', 'CO', 'CT', 'IL', 'IA', 'KS', 'LA', 'MO', 'NE', 'NY', 'NC', 'OK', 'ON', 'QC', 'TN', 'WV', 'W.Canada') THEN RAISE EXCEPTION 'That state is not typed here.'; END IF;
  IF p_zone IS NULL OR p_zone NOT IN ('ET', 'CT', 'MT', 'PT') THEN RAISE EXCEPTION 'Choose the time zone.'; END IF;
  IF jsonb_array_length(p_draws) = 0 THEN
    DELETE FROM public.typed_draw_times t WHERE t.stream = p_stream;
    IF NOT FOUND THEN RAISE EXCEPTION 'There are no times to take away. Nothing was changed.'; END IF;
  ELSE
    -- only the three known fields are kept, in the order of the day
    SELECT jsonb_agg(jsonb_build_object('name', d->>'name', 'at', d->>'at', 'days', d->>'days') ORDER BY d->>'at') INTO v_draws FROM jsonb_array_elements(p_draws) d;
    INSERT INTO public.typed_draw_times AS t (stream, zone, draws, typed_on, changed_at, changed_by) VALUES (p_stream, p_zone, v_draws, (now() AT TIME ZONE 'America/New_York')::date, now(), p_operator)
      ON CONFLICT (stream) DO UPDATE SET zone = EXCLUDED.zone, draws = EXCLUDED.draws, typed_on = EXCLUDED.typed_on, changed_at = now(), changed_by = EXCLUDED.changed_by;
  END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'draw_times_typed', NULL, v_reason, jsonb_build_object('state', p_stream, 'zone', p_zone, 'draws', coalesce(v_draws, '[]'::jsonb)));
  RETURN public.site_typed_draw_times();
END $f$;

REVOKE ALL ON FUNCTION public.site_typed_draw_times(), public.console_draw_times(uuid), public.console_draw_times_set(uuid, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_typed_draw_times(), public.console_draw_times(uuid), public.console_draw_times_set(uuid, text, text, jsonb, text) TO service_role;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_build') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.site_typed_draw_times() TO site_build'; END IF; END $$;

-- CHECK AFTER APPLYING (read-only): SELECT stream, zone, typed_on FROM public.typed_draw_times ORDER BY 1; -- NC, NY, TN.  SELECT has_function_privilege('anon', 'public.site_typed_draw_times()', 'EXECUTE'); -- f
-- ROLLBACK: DROP FUNCTION public.console_draw_times_set(uuid, text, text, jsonb, text), public.console_draw_times(uuid), public.site_typed_draw_times(); DROP TABLE public.typed_draw_times;
--   The site then shows the three states written in site/drawTimes.ts again.
