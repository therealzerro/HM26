-- CONSOLE-2 part B (Ledger 12/17 12:55 PM ET). DRAFT: not applied; the operator applies it, AFTER 2026_12_17_console2_members.sql.
--
--   console_today_more          the rest of TODAY: reels handed off, accounts made today, unfinished sign-ins with their addresses,
--                               unread messages, and 14 days of counts. Read only. console_today itself is not touched.
--   console_support_list        as before, plus each member's plan (where their Pro comes from now).
--   console_support_done        the same one door, and console_support_undo beside it: both logged.
--   console_import_previews     the last preview of each draw as the console parsed it: rows only, never the pasted text.
--   console_import_preview_log  keeps one. console_import_more reads: days proven toward three, the last preview, the held rows still open.
-- Every function asks the operator check first. Service role only, through console-pro. No client key reads or writes any of it.

CREATE OR REPLACE FUNCTION public.console_today_more(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    -- members only: operator and test accounts are in no count and no list
    WITH u AS (
      SELECT a.id, a.email, a.created_at, (a.created_at AT TIME ZONE 'America/New_York')::date AS day, a.last_sign_in_at,
             greatest(a.confirmation_sent_at, a.recovery_sent_at) AS sent_at
        FROM auth.users a WHERE NOT public.is_internal_account(a.id)
    ), days AS (SELECT v_today - i AS day FROM generate_series(0, 13) i)
    SELECT jsonb_build_object(
      'reels', (SELECT jsonb_build_object('ready', count(*) FILTER (WHERE r.reel_date = v_today),
                  'posted', count(*) FILTER (WHERE (r.posted_at AT TIME ZONE 'America/New_York')::date = v_today),
                  'last_at', max(r.posted_at) FILTER (WHERE (r.posted_at AT TIME ZONE 'America/New_York')::date = v_today)) FROM public.marketing_reels r),
      'accounts', jsonb_build_object('made', (SELECT count(*) FROM u WHERE u.day = v_today),
                  'came', (SELECT count(*) FROM u WHERE (u.last_sign_in_at AT TIME ZONE 'America/New_York')::date = v_today)),
      -- a link went out today and this account has never signed in
      'waiting', coalesce((SELECT jsonb_agg(jsonb_build_object('email', w.email, 'account', upper(left(w.id::text, 8)), 'sent_at', w.sent_at) ORDER BY w.sent_at DESC)
                    FROM (SELECT * FROM u WHERE u.last_sign_in_at IS NULL AND (u.sent_at AT TIME ZONE 'America/New_York')::date = v_today ORDER BY u.sent_at DESC LIMIT 100) w), '[]'::jsonb),
      'unread', (SELECT count(*) FROM public.member_support s WHERE s.status = 'open'),
      -- one row per day of sign-up: of the accounts made that day, how many have come in, taken a free Pro week, and are paying Pro now
      'counts', (SELECT jsonb_agg(jsonb_build_object('day', d.day, 'made', (SELECT count(*) FROM u WHERE u.day = d.day),
                    'came', (SELECT count(*) FROM u WHERE u.day = d.day AND u.last_sign_in_at IS NOT NULL),
                    'week', (SELECT count(*) FROM u WHERE u.day = d.day AND EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = u.id AND e.source = 'trial')),
                    'pro', (SELECT count(*) FROM u WHERE u.day = d.day AND coalesce(public.member_pro_source(u.id), 'trial') NOT IN ('trial', 'invite', 'admin'))) ORDER BY d.day DESC) FROM days d)));
END $f$;

CREATE OR REPLACE FUNCTION public.console_support_list(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  -- every open message, and the newest done ones up to 200 in all; newest first
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) - 'open' ORDER BY x.created_at DESC) FROM (
    SELECT s.id, s.created_at, s.topic, s.body, s.email, upper(left(s.user_id::text, 8)) AS account, s.status, s.done_at,
           public.member_pro_source(s.user_id) AS pro_source, (s.status = 'open') AS open
      FROM public.member_support s ORDER BY (s.status = 'open') DESC, s.created_at DESC LIMIT 200) x), '[]'::jsonb);
END $f$;

CREATE OR REPLACE FUNCTION public.console_support_undo(p_operator uuid, p_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  UPDATE public.member_support SET status = 'open', done_at = NULL WHERE id = p_id AND status = 'done';
  IF NOT FOUND THEN RAISE EXCEPTION 'That message is not done. Nothing was changed.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'support_reopened', 'message #' || p_id, 'done undone', '{}'::jsonb);
  RETURN jsonb_build_object('open', p_id);
END $f$;

-- ── IMPORT ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.console_import_previews (
  date_et    date NOT NULL,
  session    text NOT NULL CHECK (session IN ('midday', 'evening')),
  at         timestamptz NOT NULL DEFAULT now(),
  rows       text[] NOT NULL,          -- 'state|game|digits', the rows the preview kept (new and already stored)
  new_rows   jsonb NOT NULL,           -- rows per state it would have written then
  held       int NOT NULL DEFAULT 0,
  PRIMARY KEY (date_et, session)       -- the last preview of a draw replaces the one before it
);
ALTER TABLE public.console_import_previews ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.console_import_previews FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.console_import_preview_log(p_operator uuid, p_date date, p_session text, p_rows text[], p_new jsonb, p_held int) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_date IS NULL OR p_date > (now() AT TIME ZONE 'America/New_York')::date OR p_session IS NULL OR p_session NOT IN ('midday', 'evening') THEN RAISE EXCEPTION 'A date and a part of the day are needed.'; END IF;
  IF coalesce(cardinality(p_rows), 0) NOT BETWEEN 1 AND 500 OR EXISTS (SELECT 1 FROM unnest(p_rows) r WHERE r IS NULL OR r !~ '^[A-Z,]{2,12}\|[^|]{1,40}\|[0-9]{3}$') THEN RAISE EXCEPTION 'The rows are not in the expected form.'; END IF;
  IF jsonb_typeof(p_new) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'The rows are not in the expected form.'; END IF;
  INSERT INTO public.console_import_previews AS c (date_et, session, at, rows, new_rows, held) VALUES (p_date, p_session, now(), p_rows, p_new, greatest(coalesce(p_held, 0), 0))
    ON CONFLICT (date_et, session) DO UPDATE SET at = now(), rows = EXCLUDED.rows, new_rows = EXCLUDED.new_rows, held = EXCLUDED.held;
  RETURN jsonb_build_object('kept', true);
END $f$;

-- A day is proven when the last preview of BOTH its parts holds exactly the rows stored for them: same states, games and digits, none more, none fewer.
CREATE OR REPLACE FUNCTION public.console_import_more(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH cmp AS (
      SELECT p.date_et, p.session, p.at, s.n AS stored,
             (SELECT count(*) FROM (SELECT DISTINCT unnest(p.rows)) x)::int AS kept,
             (SELECT count(*) FROM (SELECT unnest(p.rows) EXCEPT SELECT unnest(s.rows)) x)::int AS only_preview,
             (SELECT count(*) FROM (SELECT unnest(s.rows) EXCEPT SELECT unnest(p.rows)) x)::int AS only_stored
        FROM public.console_import_previews p
        CROSS JOIN LATERAL (SELECT count(*)::int AS n, coalesce(array_agg(h.jurisdiction || '|' || h.game || '|' || h.result_digits), '{}') AS rows
                              FROM public.histories h WHERE h.date_et = p.date_et AND h.session = p.session AND h.jurisdiction IS NOT NULL) s
       WHERE p.date_et > (now() AT TIME ZONE 'America/New_York')::date - 30
    ), day AS (
      SELECT c.date_et, count(*) = 2 AND bool_and(c.stored > 0 AND c.only_preview = 0 AND c.only_stored = 0) AS proven,
             jsonb_agg(jsonb_build_object('session', c.session, 'kept', c.kept, 'stored', c.stored, 'only_preview', c.only_preview, 'only_stored', c.only_stored) ORDER BY c.session DESC) AS parts
        FROM cmp c GROUP BY 1
    ), closed AS (
      SELECT jsonb_array_elements_text(l.payload_meta->'hold_ids') AS id FROM public.audit_logs l
       WHERE l.action = 'result_hold_closed' AND jsonb_typeof(l.payload_meta->'hold_ids') = 'array'
    ), held AS (   -- the same row held twice shows once, at its newest
      SELECT DISTINCT ON (l.target) l.target, l.created_at, l.payload_meta FROM public.audit_logs l
       WHERE l.action = 'result_held' AND l.payload_meta ? 'row' AND NOT EXISTS (SELECT 1 FROM closed c WHERE c.id = l.id::text) ORDER BY l.target, l.created_at DESC
    )
    SELECT jsonb_build_object(
      'proven', (SELECT count(*) FROM day WHERE proven), 'needed', 3,
      'days', coalesce((SELECT jsonb_agg(jsonb_build_object('day', d.date_et, 'proven', d.proven, 'parts', d.parts) ORDER BY d.date_et DESC) FROM (SELECT * FROM day ORDER BY date_et DESC LIMIT 7) d), '[]'::jsonb),
      'last', (SELECT jsonb_build_object('at', p.at, 'day', p.date_et, 'session', p.session, 'kept', cardinality(p.rows), 'new_rows', p.new_rows, 'held', p.held)
                 FROM public.console_import_previews p ORDER BY p.at DESC LIMIT 1),
      'held_total', (SELECT count(*) FROM held),
      'held', coalesce((SELECT jsonb_agg(jsonb_build_object('at', h.created_at, 'state', h.payload_meta->'row'->>'jurisdiction', 'day', h.payload_meta->'row'->>'date_et', 'session', h.payload_meta->'row'->>'session',
                 'digits', h.payload_meta->'row'->>'result_digits', 'detail', coalesce(h.payload_meta->>'detail', h.payload_meta->>'reason', '')) ORDER BY h.created_at DESC)
                 FROM (SELECT * FROM held ORDER BY created_at DESC LIMIT 100) h), '[]'::jsonb)));
END $f$;

REVOKE ALL ON FUNCTION public.console_today_more(uuid), public.console_support_list(uuid), public.console_support_undo(uuid, bigint), public.console_import_preview_log(uuid, date, text, text[], jsonb, int), public.console_import_more(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_today_more(uuid), public.console_support_list(uuid), public.console_support_undo(uuid, bigint), public.console_import_preview_log(uuid, date, text, text[], jsonb, int), public.console_import_more(uuid) TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT has_function_privilege('anon', 'public.console_today_more(uuid)', 'EXECUTE'); -- f
-- ROLLBACK: re-run console_support_list from 2026_12_17_profile1_support.sql, then
--   DROP FUNCTION public.console_today_more(uuid), public.console_support_undo(uuid, bigint), public.console_import_preview_log(uuid, date, text, text[], jsonb, int), public.console_import_more(uuid); DROP TABLE public.console_import_previews;
