-- ORDER IMPORT-INC-1 (Ledger 12/16 11:18 PM): partial results imports, in increments, safe to repeat. Console IMPORT tab (OPS-15 D2).
-- Replaces only console_import_write (same signature; privileges kept by CREATE OR REPLACE):
--   1. a draw that already has rows takes new states without "This is a correction" (an increment is not a correction);
--   2. a stored row is never written again (ON CONFLICT DO NOTHING, was DO UPDATE), in histories and page_only_results;
--   3. a paste with nothing new is not an error: no rows and no holds = nothing recorded, zeros returned; holds alone are recorded.
-- A different value for a stored draw never reaches here: console-pro's guard (or, with the typo guard off, its key rule) holds it.
-- Local check: sh scripts/sqlcheck/run.sh supabase/tests/import_inc_local_stubs.sql supabase/migrations/2026_12_17_ops15d2_import_write_correct.sql \
--   supabase/migrations/2026_12_17_import_inc_1.sql supabase/tests/import_inc_local_check.sql
-- ROLLBACK: run the console_import_write block of 2026_12_17_ops15d2_import_write_correct.sql again.

CREATE OR REPLACE FUNCTION public.console_import_write(p_operator uuid, p_date date, p_session text, p_rows jsonb, p_held jsonb, p_page jsonb,
                                                       p_count int, p_correction boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_import uuid; v_had int; v_written int := 0; v_page int := 0;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF NOT public.console_write_on() THEN RAISE EXCEPTION 'The import write switch is off. Nothing was written.'; END IF;
  IF p_session NOT IN ('midday', 'evening') OR p_date IS NULL OR p_date > (now() AT TIME ZONE 'America/New_York')::date THEN RAISE EXCEPTION 'Choose a draw up to today.'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_held) IS DISTINCT FROM 'array' OR jsonb_typeof(p_page) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Nothing to write.'; END IF;
  -- IMPORT-INC-1: a paste with nothing new is not an error. Nothing at all to write or hold: nothing is recorded.
  IF jsonb_array_length(p_rows) = 0 AND jsonb_array_length(p_held) = 0 AND jsonb_array_length(p_page) = 0 THEN
    RETURN jsonb_build_object('import_id', NULL, 'written', 0, 'held', 0, 'page_only', 0);
  END IF;
  IF jsonb_array_length(p_rows) > 500 THEN RAISE EXCEPTION 'Too many rows for one draw. Nothing was written.'; END IF;
  IF p_count IS DISTINCT FROM jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'The count changed since the preview. Preview again. Nothing was written.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE (x->>'date_et') IS DISTINCT FROM p_date::text OR (x->>'session') IS DISTINCT FROM p_session
               OR coalesce(x->>'result_digits', '') !~ '^[0-9]{3}$' OR coalesce(x->>'jurisdiction', '') = '' OR coalesce(x->>'game', '') = '') THEN
    RAISE EXCEPTION 'A row is not for this draw or is not a result. Nothing was written.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('console_import_write|' || p_date || '|' || p_session, 0));
  SELECT count(*) INTO v_had FROM public.histories h WHERE h.date_et = p_date AND h.session = p_session AND h.jurisdiction IS NOT NULL;
  -- IMPORT-INC-1: adding states to a draw that already has some is an increment, not a correction: no gate. The rows here
  -- are only the new ones (the edge function's guard split them from repeats and conflicts); a stored row is never changed
  -- here (DO NOTHING below). A stored value changes only through console_result_correct (D3). p_correction is kept for the
  -- log only.

  INSERT INTO public.imports (type, scope, counts, status, created_by) VALUES ('ledger', p_session, jsonb_array_length(p_rows), 'processing', NULL) RETURNING id INTO v_import;
  INSERT INTO public.histories (jurisdiction, game, date_et, session, result_digits, comboset_sorted, source, import_id)
    SELECT DISTINCT ON (x->>'jurisdiction', x->>'game', x->>'result_digits')
           x->>'jurisdiction', x->>'game', p_date, p_session, x->>'result_digits',
           '{' || array_to_string(ARRAY(SELECT unnest(string_to_array(x->>'result_digits', NULL)) ORDER BY 1), ',') || '}', 'lotterypost_manual', v_import
      FROM jsonb_array_elements(p_rows) x
    ON CONFLICT (jurisdiction, game, date_et, session, result_digits) DO NOTHING;   -- IMPORT-INC-1: never a second write
  GET DIAGNOSTICS v_written = ROW_COUNT;
  INSERT INTO public.audit_logs (actor_id, action, target, payload_meta)
    SELECT NULL, 'result_held', (h->'row'->>'jurisdiction') || '|' || (h->'row'->>'date_et') || '|' || (h->'row'->>'session') || '|' || (h->'row'->>'result_digits'),
           jsonb_build_object('row', h->'row', 'reason', h->>'reason', 'detail', h->>'detail', 'action', h->'action', 'import_id', v_import, 'source', 'console import')
      FROM jsonb_array_elements(p_held) h;
  IF jsonb_array_length(p_page) > 0 AND to_regclass('public.page_only_results') IS NOT NULL THEN
    EXECUTE $q$INSERT INTO public.page_only_results (jurisdiction, game, date_et, session, result_digits, comboset_sorted, source, import_id)
               SELECT x->>'jurisdiction', x->>'game', (x->>'date_et')::date, x->>'session', x->>'result_digits',
                      '{' || array_to_string(ARRAY(SELECT unnest(string_to_array(x->>'result_digits', NULL)) ORDER BY 1), ',') || '}', 'lotterypost_manual', $1
                 FROM jsonb_array_elements($2) x WHERE x->>'jurisdiction' = 'MD' AND x->>'result_digits' ~ '^[0-9]{3}$'
               ON CONFLICT (jurisdiction, game, date_et, session, result_digits) DO NOTHING$q$ USING v_import, p_page;
    GET DIAGNOSTICS v_page = ROW_COUNT;
  END IF;
  UPDATE public.imports SET status = 'completed' WHERE id = v_import;
  INSERT INTO public.audit_logs (actor_id, action, target, payload_meta) VALUES (NULL, 'import_ledger', p_session,
    jsonb_build_object('entryCount', jsonb_array_length(p_rows) + jsonb_array_length(p_held), 'accepted', v_written, 'rejected', 0, 'errors', '[]'::jsonb,
                       'guard', 'on', 'guard_checked', jsonb_array_length(p_rows) + jsonb_array_length(p_held), 'guard_held', jsonb_array_length(p_held), 'source', 'console'));
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, 'results_imported', p_date || '|' || p_session, nullif(trim(coalesce(p_reason, '')), ''),
            jsonb_build_object('rows', v_written, 'held', jsonb_array_length(p_held), 'page_only', v_page, 'correction', coalesce(p_correction, false), 'had', v_had, 'import_id', v_import));
  RETURN jsonb_build_object('import_id', v_import, 'written', v_written, 'held', jsonb_array_length(p_held), 'page_only', v_page);
END $f$;
