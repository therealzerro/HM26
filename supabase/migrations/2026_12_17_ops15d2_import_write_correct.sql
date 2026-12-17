-- OPS-15 D2 + D3 (Ledger 12/16 9:53 AM, Part 3 D2 and D3): the console results import WRITE, and CORRECT A RESULT.
-- DRAFT: not applied; the operator applies it. Needs 2026_12_17_ops15c_switches.sql (switch_on) and ..._ops15d1_import_preview.sql first.
--
-- Both write only while the console switch `import_write` is ON (it is OFF, and its launch check needs three proven
-- preview days). Same write as the app's import (useDataIngestion.importLedgerMutation): an imports row, the histories
-- upsert on (jurisdiction, game, date_et, session, result_digits) with source 'lotterypost_manual' and import_id, held
-- rows as result_held audit rows, the import_ledger audit row, Maryland to page_only_results. Same correction as the
-- app's Results desk (heldResults.saveCorrection): new digits, the discrepancy note, a result_corrected audit row.
-- Grading after either is console-pro calling the same run-hit-detection the app calls. NEVER a board, here or there.
-- Every write also writes operator_log with the operator's reason (a first import needs none; a second one does).

-- The preview read also says whether writing is on (false until the switches migration is in and the switch is on).
CREATE OR REPLACE FUNCTION public.console_import_stored(p_operator uuid, p_date date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_write boolean := false;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_date IS NULL OR p_date > (now() AT TIME ZONE 'America/New_York')::date + 1 OR p_date < DATE '2020-01-01' THEN
    RAISE EXCEPTION 'Choose a date up to today.';
  END IF;
  IF to_regprocedure('public.switch_on(text)') IS NOT NULL THEN EXECUTE 'SELECT public.switch_on($1)' INTO v_write USING 'import_write'; END IF;
  RETURN jsonb_build_object(
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('jurisdiction', h.jurisdiction, 'game', h.game, 'date_et', h.date_et, 'session', h.session,
                                                          'result_digits', h.result_digits))
                      FROM public.histories h WHERE h.date_et = p_date AND h.jurisdiction IS NOT NULL), '[]'::jsonb),
    'guard_on', coalesce((SELECT (a.payload_meta->>'on')::boolean IS DISTINCT FROM false FROM public.audit_logs a
                           WHERE a.action = 'result_guard_switch' ORDER BY a.created_at DESC LIMIT 1), true),
    'write_on', coalesce(v_write, false));
END $f$;

CREATE OR REPLACE FUNCTION public.console_write_on() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v boolean := false;
BEGIN
  IF to_regprocedure('public.switch_on(text)') IS NOT NULL THEN EXECUTE 'SELECT public.switch_on($1)' INTO v USING 'import_write'; END IF;
  RETURN coalesce(v, false);
END $f$;

-- p_rows: the rows the typo guard ACCEPTED (console-pro runs the guard again on the server before this call).
-- p_held: the rows it held. p_page: Maryland rows. p_count: the count the operator confirmed on screen.
CREATE OR REPLACE FUNCTION public.console_import_write(p_operator uuid, p_date date, p_session text, p_rows jsonb, p_held jsonb, p_page jsonb,
                                                       p_count int, p_correction boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_import uuid; v_had int; v_written int := 0; v_page int := 0;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF NOT public.console_write_on() THEN RAISE EXCEPTION 'The import write switch is off. Nothing was written.'; END IF;
  IF p_session NOT IN ('midday', 'evening') OR p_date IS NULL OR p_date > (now() AT TIME ZONE 'America/New_York')::date THEN RAISE EXCEPTION 'Choose a draw up to today.'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_held) IS DISTINCT FROM 'array' OR jsonb_typeof(p_page) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Nothing to write.'; END IF;
  IF jsonb_array_length(p_rows) = 0 THEN RAISE EXCEPTION 'No new rows to write.'; END IF;
  IF jsonb_array_length(p_rows) > 500 THEN RAISE EXCEPTION 'Too many rows for one draw. Nothing was written.'; END IF;
  IF p_count IS DISTINCT FROM jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'The count changed since the preview. Preview again. Nothing was written.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE (x->>'date_et') IS DISTINCT FROM p_date::text OR (x->>'session') IS DISTINCT FROM p_session
               OR coalesce(x->>'result_digits', '') !~ '^[0-9]{3}$' OR coalesce(x->>'jurisdiction', '') = '' OR coalesce(x->>'game', '') = '') THEN
    RAISE EXCEPTION 'A row is not for this draw or is not a result. Nothing was written.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('console_import_write|' || p_date || '|' || p_session, 0));
  SELECT count(*) INTO v_had FROM public.histories h WHERE h.date_et = p_date AND h.session = p_session AND h.jurisdiction IS NOT NULL;
  IF v_had > 0 AND p_correction IS NOT TRUE THEN
    RAISE EXCEPTION 'Results for this draw are already in (% rows). Tick "This is a correction" and give a reason to import again.', v_had;
  END IF;
  IF (v_had > 0 OR p_correction IS TRUE) AND length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;

  INSERT INTO public.imports (type, scope, counts, status, created_by) VALUES ('ledger', p_session, jsonb_array_length(p_rows), 'processing', NULL) RETURNING id INTO v_import;
  INSERT INTO public.histories (jurisdiction, game, date_et, session, result_digits, comboset_sorted, source, import_id)
    SELECT DISTINCT ON (x->>'jurisdiction', x->>'game', x->>'result_digits')
           x->>'jurisdiction', x->>'game', p_date, p_session, x->>'result_digits',
           '{' || array_to_string(ARRAY(SELECT unnest(string_to_array(x->>'result_digits', NULL)) ORDER BY 1), ',') || '}', 'lotterypost_manual', v_import
      FROM jsonb_array_elements(p_rows) x
    ON CONFLICT (jurisdiction, game, date_et, session, result_digits)
      DO UPDATE SET comboset_sorted = EXCLUDED.comboset_sorted, source = EXCLUDED.source, import_id = EXCLUDED.import_id;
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
               ON CONFLICT (jurisdiction, game, date_et, session, result_digits) DO UPDATE SET import_id = EXCLUDED.import_id$q$ USING v_import, p_page;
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

-- D3. One state, one date: its stored results, the day's results (for grading) and the day's posted boards with their grades.
CREATE OR REPLACE FUNCTION public.console_result_find(p_operator uuid, p_stream text, p_date date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'write_on', public.console_write_on(),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'jurisdiction', h.jurisdiction, 'game', h.game, 'date_et', h.date_et, 'session', h.session,
                         'result_digits', h.result_digits, 'discrepancy', h.discrepancy) ORDER BY h.session DESC, h.created_at, h.id)
                      FROM public.histories h WHERE h.jurisdiction = upper(trim(p_stream)) AND h.date_et = p_date), '[]'::jsonb),
    'day', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'jurisdiction', h.jurisdiction, 'session', h.session, 'result_digits', h.result_digits))
                     FROM public.histories h WHERE h.date_et = p_date AND h.jurisdiction IS NOT NULL), '[]'::jsonb),
    'boards', coalesce((SELECT jsonb_agg(jsonb_build_object('scope', a.scope, 'rank', a.rank, 'posted_order', a.posted_order, 'hit_box', a.hit_box, 'hit_straight', a.hit_straight)
                                         ORDER BY a.scope, a.rank)
                        FROM public.adaptive_tracking a WHERE a.slate_date = p_date AND a.posted_order IS NOT NULL), '[]'::jsonb));
END $f$;

-- D3. The same change as the app's Results desk; p_old must still be what is stored (else someone changed it meanwhile).
CREATE OR REPLACE FUNCTION public.console_result_correct(p_operator uuid, p_id uuid, p_old text, p_new text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v public.histories%ROWTYPE; v_line text;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF NOT public.console_write_on() THEN RAISE EXCEPTION 'The import write switch is off. Nothing was changed.'; END IF;
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF coalesce(p_new, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'A result is exactly three digits, 0 to 9.'; END IF;
  SELECT * INTO v FROM public.histories h WHERE h.id = p_id AND h.jurisdiction IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That result is not stored.'; END IF;
  IF v.result_digits IS DISTINCT FROM p_old THEN RAISE EXCEPTION 'That result changed since you looked. Look it up again. Nothing was changed.'; END IF;
  IF p_new = v.result_digits THEN RAISE EXCEPTION 'That is the result already stored.'; END IF;
  IF EXISTS (SELECT 1 FROM public.histories h WHERE h.id <> v.id AND h.jurisdiction = v.jurisdiction AND h.date_et = v.date_et AND h.session = v.session AND h.result_digits = p_new) THEN
    RAISE EXCEPTION '% is already stored for this draw. Nothing to correct.', p_new;
  END IF;
  v_line := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || ' corrected ' || v.result_digits || ' -> ' || p_new;
  UPDATE public.histories SET result_digits = p_new,
         comboset_sorted = '{' || array_to_string(ARRAY(SELECT unnest(string_to_array(p_new, NULL)) ORDER BY 1), ',') || '}',
         discrepancy = CASE WHEN v.discrepancy IS NOT NULL AND v.discrepancy <> '' THEN v.discrepancy || '; ' || v_line ELSE v_line END
   WHERE id = v.id;
  INSERT INTO public.audit_logs (actor_id, action, target, payload_meta) VALUES (NULL, 'result_corrected', v.jurisdiction || '|' || v.date_et || '|' || v.session,
    jsonb_build_object('history_id', v.id, 'old', v.result_digits, 'new', p_new, 'source', 'console'));
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, 'result_corrected', v.jurisdiction || '|' || v.date_et || '|' || v.session, trim(p_reason), jsonb_build_object('old', v.result_digits, 'new', p_new));
  RETURN jsonb_build_object('date', v.date_et, 'session', v.session, 'stream', v.jurisdiction, 'old', v.result_digits, 'new', p_new);
END $f$;

REVOKE ALL ON FUNCTION public.console_write_on(), public.console_import_write(uuid, date, text, jsonb, jsonb, jsonb, int, boolean, text),
  public.console_result_find(uuid, text, date), public.console_result_correct(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_import_write(uuid, date, text, jsonb, jsonb, jsonb, int, boolean, text),
  public.console_result_find(uuid, text, date), public.console_result_correct(uuid, uuid, text, text, text) TO service_role;

-- ROLLBACK: DROP FUNCTION public.console_result_correct(uuid, uuid, text, text, text), public.console_result_find(uuid, text, date),
--   public.console_import_write(uuid, date, text, jsonb, jsonb, jsonb, int, boolean, text), public.console_write_on();
--   then run console_import_stored from 2026_12_17_ops15d1_import_preview.sql again.
