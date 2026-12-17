-- P4 — counting taps in the member app (Ledger 2026-12-15 4:26 PM, P4).
-- DRAFT. NOT APPLIED. Applying it is the operator's own word. Needs 2026_12_15_ops12_operator_preview.sql,
-- 2026_12_15_ops13_console_pro.sql and 2026_12_16_ops13b_console_members_list_log.sql first.
--
--   member_event_days   one row per Eastern day per event name, with a number. No account, address or device.
--   member_count(name)  adds one. Signed-in callers only; a name not on the list, and operator and test accounts, add nothing.
--   console_funnel      the last N days for the console's MEMBERS tab.
-- What it cannot do, on purpose: say who tapped, or how many different people did. These are taps, not people, and a
-- signed-in member could tap many times. The platform keeps its own short-lived request logs, as it does for every call.

CREATE TABLE IF NOT EXISTS public.member_event_days (
  day_et date NOT NULL,
  name   text NOT NULL CHECK (name ~ '^((block_open|door_facebook|door_site|claim)\.(board|pairs|patterns|budget|record|check|pill|account|more|triple|home|howto|log|track|track_state|search_days|search_state)|number_saved|state_picked)$'),
  n      int  NOT NULL DEFAULT 0 CHECK (n >= 0),
  PRIMARY KEY (day_et, name)
);
ALTER TABLE public.member_event_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_event_days FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_count(p_name text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF auth.uid() IS NULL OR public.is_internal_account(auth.uid()) THEN RETURN; END IF;
  BEGIN
    INSERT INTO public.member_event_days AS d (day_et, name, n) VALUES ((now() AT TIME ZONE 'America/New_York')::date, p_name, 1)
    ON CONFLICT (day_et, name) DO UPDATE SET n = d.n + 1;
  EXCEPTION WHEN check_violation OR not_null_violation THEN NULL;  -- a name that is not on the list counts nothing
  END;
END $f$;
REVOKE ALL ON FUNCTION public.member_count(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_count(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.console_funnel(p_operator uuid, p_days int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_days int := least(greatest(coalesce(p_days, 30), 1), 365); v_from date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_from := (now() AT TIME ZONE 'America/New_York')::date - (v_days - 1);
  RETURN (
    WITH e AS (SELECT split_part(d.name, '.', 1) AS ev, split_part(d.name, '.', 2) AS origin, d.n FROM public.member_event_days d WHERE d.day_et >= v_from),
    m AS MATERIALIZED (SELECT * FROM public.console_member_rows())
    SELECT jsonb_build_object(
      'days', v_days,
      'leads', (SELECT count(*) FROM public.web_leads w LEFT JOIN auth.users u ON lower(trim(u.email)) = w.email
                 WHERE (w.created_at AT TIME ZONE 'America/New_York')::date >= v_from AND (u.id IS NULL OR NOT public.is_internal_account(u.id))),
      'accounts', (SELECT count(*) FROM m WHERE (m.joined AT TIME ZONE 'America/New_York')::date >= v_from),
      'active', (SELECT count(*) FROM m WHERE (m.seen AT TIME ZONE 'America/New_York')::date >= v_from),
      'block_opens', (SELECT coalesce(sum(e.n), 0) FROM e WHERE e.ev = 'block_open'),
      'door_taps', (SELECT coalesce(sum(e.n), 0) FROM e WHERE e.ev IN ('door_facebook', 'door_site')),
      'claims', (SELECT coalesce(sum(e.n), 0) FROM e WHERE e.ev = 'claim'),
      'numbers_saved', (SELECT coalesce(sum(e.n), 0) FROM e WHERE e.ev = 'number_saved'),
      'states_picked', (SELECT coalesce(sum(e.n), 0) FROM e WHERE e.ev = 'state_picked'),
      'by_origin', coalesce((SELECT jsonb_agg(jsonb_build_object('origin', o.origin, 'opens', o.opens, 'facebook', o.fb, 'site', o.site, 'claims', o.claims) ORDER BY o.opens DESC, o.origin) FROM (
          SELECT e.origin, coalesce(sum(e.n) FILTER (WHERE e.ev = 'block_open'), 0) AS opens, coalesce(sum(e.n) FILTER (WHERE e.ev = 'door_facebook'), 0) AS fb,
                 coalesce(sum(e.n) FILTER (WHERE e.ev = 'door_site'), 0) AS site, coalesce(sum(e.n) FILTER (WHERE e.ev = 'claim'), 0) AS claims
            FROM e WHERE e.origin <> '' GROUP BY e.origin) o), '[]'::jsonb)));
END $f$;
REVOKE ALL ON FUNCTION public.console_funnel(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_funnel(uuid, int) TO service_role;

-- ROLLBACK: DROP FUNCTION public.console_funnel(uuid, int), public.member_count(text); DROP TABLE public.member_event_days;
