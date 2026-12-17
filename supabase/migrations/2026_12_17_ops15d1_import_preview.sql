-- OPS-15 D1 (Ledger 12/16 9:53 AM, Part 3 D1): the console results import PREVIEW. DRAFT: not applied; the operator applies it.
--
-- PREVIEW ONLY. The console parses the paste itself with the app's own parser and typo guard (lib/importPreview.ts).
-- The guard needs the results already stored for that date and whether the guard is on; this read gives exactly that.
-- Reads only; writes nothing, not even operator_log. Service role only, through console-pro. No generate control exists.

CREATE OR REPLACE FUNCTION public.console_import_stored(p_operator uuid, p_date date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_date IS NULL OR p_date > (now() AT TIME ZONE 'America/New_York')::date + 1 OR p_date < DATE '2020-01-01' THEN
    RAISE EXCEPTION 'Choose a date up to today.';
  END IF;
  RETURN jsonb_build_object(
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('jurisdiction', h.jurisdiction, 'game', h.game, 'date_et', h.date_et, 'session', h.session,
                                                          'result_digits', h.result_digits))
                      FROM public.histories h WHERE h.date_et = p_date AND h.jurisdiction IS NOT NULL), '[]'::jsonb),
    -- the same rule as lib/heldResults.guardEnabled: the newest switch row; no row = ON
    'guard_on', coalesce((SELECT (a.payload_meta->>'on')::boolean IS DISTINCT FROM false FROM public.audit_logs a
                           WHERE a.action = 'result_guard_switch' ORDER BY a.created_at DESC LIMIT 1), true));
END $f$;
REVOKE ALL ON FUNCTION public.console_import_stored(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_import_stored(uuid, date) TO service_role;

-- ROLLBACK: DROP FUNCTION public.console_import_stored(uuid, date);
