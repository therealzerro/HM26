-- OPS-13 — operator console: MEMBERS, LIST and LOG (Ledger 2026-12-15 8:57 PM, Q5; plan approved 3:59 PM).
-- APPLIED 2026-12-16 on the operator's yes in the session (2026-12-16, about 11 AM Eastern); history row 20261216150607. It needs 2026_12_15_ops13_console_pro.sql first.
--
-- What it adds:
--   profiles.last_seen_at     the last day a member opened the app, written at most once a day (Ledger answer 2).
--   member_seen()             that one write. It can never stop the app from loading: any error in it is swallowed.
--   member_access()           the same function as in 2026_12_14_mkt108_m5f (compared by a test), plus one first line that
--                             calls member_seen(), and VOLATILE in place of STABLE because it now writes.
--                             BEFORE APPLYING: compare the live member_access() with the m5f file. If it differs, stop.
--   console_members           counts, and a list of 50 at a time, searched by email or account id.
--   console_list              counts of the daily-email list. No address leaves the database through it.
--   console_log               the operator log, 50 at a time.
-- A MEMBER here is an account whose email address was confirmed (the sign-in link was opened). Addresses that asked for
-- a link and never opened it are counted apart. Operator and test accounts are left out of every count and list.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

CREATE OR REPLACE FUNCTION public.member_seen() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  BEGIN
    INSERT INTO public.profiles AS p (user_id, last_seen_at) VALUES (me, now())
    ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()
      WHERE p.last_seen_at IS NULL
         OR (p.last_seen_at AT TIME ZONE 'America/New_York')::date < (now() AT TIME ZONE 'America/New_York')::date;
  EXCEPTION WHEN OTHERS THEN NULL;  -- a count is never worth a member's screen
  END;
END $f$;
REVOKE ALL ON FUNCTION public.member_seen() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_access() RETURNS json
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.member_seen();
  WITH t AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today),
  scopes AS (
    SELECT s.scope FROM (VALUES ('allday'), ('midday'), ('evening')) AS s(scope)
    WHERE public.is_pro() OR s.scope = 'allday'
  ),
  picks AS (
    SELECT a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a, t
    WHERE a.slate_date = t.today AND a.posted_order IS NOT NULL
    GROUP BY a.scope, a.rank, a.posted_order
  ),
  whole AS (
    SELECT p.scope, min(p.first_row_at) AS board_set_at
    FROM picks p GROUP BY p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ),
  said AS (
    SELECT sc.scope,
      CASE
        WHEN EXISTS (
          SELECT 1 FROM whole w, t
          WHERE w.scope = sc.scope
            AND (w.board_set_at AT TIME ZONE 'America/New_York')::date <= t.today
            AND NOT EXISTS (SELECT 1 FROM public.histories h
                            WHERE h.date_et = t.today AND h.jurisdiction IS NOT NULL
                              AND (sc.scope = 'allday' OR h.session = sc.scope)
                              AND h.created_at < w.board_set_at)
        ) THEN 'written'
        WHEN EXISTS (
          SELECT 1 FROM public.histories h, t
          WHERE h.date_et = t.today AND h.jurisdiction IS NOT NULL
            AND (sc.scope = 'allday' OR h.session = sc.scope)
        ) THEN 'closed'
        ELSE 'open'
      END AS word
    FROM scopes sc
  )
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'pro', public.is_pro(),
    'history_from', public.member_history_from(),
    'signal_checks_left', CASE WHEN public.is_pro() THEN NULL ELSE
      GREATEST(0, 1 - COALESCE((SELECT m.used FROM public.member_signal_checks m
                                WHERE m.user_id = auth.uid() AND m.day_et = (now() AT TIME ZONE 'America/New_York')::date), 0)) END,
    'today_et', (SELECT today FROM t),
    'results_from', (SELECT min(h.date_et) FROM public.histories h WHERE h.jurisdiction IS NOT NULL),
    'boards_today', (SELECT json_object_agg(s.scope, s.word) FROM said s)) END;
$$;
-- CREATE OR REPLACE keeps the grants member_access() already has.

-- One row per member, for the two functions below. Service role only.
CREATE OR REPLACE FUNCTION public.console_member_rows()
RETURNS TABLE (user_id uuid, email text, joined timestamptz, seen timestamptz, stream text, tag text, pro boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT u.id, u.email::text, u.created_at, greatest(p.last_seen_at, u.last_sign_in_at), p.home_stream, s.source_tag, public.is_pro(u.id)
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id = u.id
    LEFT JOIN public.member_signup_source s ON s.user_id = u.id
   WHERE u.email_confirmed_at IS NOT NULL AND NOT public.is_internal_account(u.id);
$f$;

CREATE OR REPLACE FUNCTION public.console_members(p_operator uuid, p_q text, p_page int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_from int := greatest(coalesce(p_page, 0), 0) * 50;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH m AS MATERIALIZED (SELECT * FROM public.console_member_rows()),
    hit AS (SELECT * FROM m WHERE v_q = '' OR position(v_q IN lower(m.email)) > 0 OR left(m.user_id::text, 8) = v_q),
    page AS (SELECT * FROM hit ORDER BY hit.joined DESC, hit.user_id LIMIT 50 OFFSET v_from)
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM m), 'pro', (SELECT count(*) FROM m WHERE m.pro), 'free', (SELECT count(*) FROM m WHERE NOT m.pro),
      'active_7', (SELECT count(*) FROM m WHERE m.seen > now() - interval '7 days'),
      'active_30', (SELECT count(*) FROM m WHERE m.seen > now() - interval '30 days'),
      'never_opened', (SELECT count(*) FROM auth.users u WHERE u.email_confirmed_at IS NULL AND NOT public.is_internal_account(u.id)),
      'left_out', (SELECT count(*) FROM public.internal_accounts),
      'by_day', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.k DESC) FROM (
                  SELECT to_char((m.joined AT TIME ZONE 'America/New_York')::date, 'YYYY-MM-DD') AS k, count(*) AS n FROM m WHERE m.joined > now() - interval '30 days' GROUP BY 1) d), '[]'::jsonb),
      'by_stream', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.n DESC, d.k) FROM (
                  SELECT coalesce(m.stream, 'none chosen') AS k, count(*) AS n FROM m GROUP BY 1) d), '[]'::jsonb),
      'by_tag', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.n DESC, d.k) FROM (
                  SELECT coalesce(m.tag, 'no tag') AS k, count(*) AS n FROM m GROUP BY 1) d), '[]'::jsonb),
      'found', (SELECT count(*) FROM hit), 'page', v_from / 50,
      'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'account', upper(left(g.user_id::text, 8)), 'joined', g.joined, 'seen', g.seen,
                  'stream', g.stream, 'tag', g.tag, 'pro', g.pro) ORDER BY g.joined DESC, g.user_id) FROM page g), '[]'::jsonb)));
END $f$;

CREATE OR REPLACE FUNCTION public.console_list(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH l AS MATERIALIZED (
      SELECT w.*, u.id AS member FROM public.web_leads w
        LEFT JOIN auth.users u ON lower(trim(u.email)) = w.email AND u.email_confirmed_at IS NOT NULL
       WHERE u.id IS NULL OR NOT public.is_internal_account(u.id))
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM l), 'on_list', (SELECT count(*) FROM l WHERE l.unsubscribed_at IS NULL),
      'unsubscribed', (SELECT count(*) FROM l WHERE l.unsubscribed_at IS NOT NULL),
      'members', (SELECT count(*) FROM l WHERE l.member IS NOT NULL),
      'by_day', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.k DESC) FROM (
                  SELECT to_char((l.created_at AT TIME ZONE 'America/New_York')::date, 'YYYY-MM-DD') AS k, count(*) AS n FROM l WHERE l.created_at > now() - interval '30 days' GROUP BY 1) d), '[]'::jsonb),
      'by_stream', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.n DESC, d.k) FROM (SELECT coalesce(l.stream, 'none given') AS k, count(*) AS n FROM l GROUP BY 1) d), '[]'::jsonb),
      'by_page', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.n DESC, d.k) FROM (SELECT l.source_page AS k, count(*) AS n FROM l GROUP BY 1) d), '[]'::jsonb),
      'by_tag', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.k, 'n', d.n) ORDER BY d.n DESC, d.k) FROM (SELECT coalesce(l.source_tag, 'no tag') AS k, count(*) AS n FROM l GROUP BY 1) d), '[]'::jsonb)));
END $f$;

-- Newest first, 50 at a time: pass the last id seen to get the next 50. The account is found from what the action touched.
CREATE OR REPLACE FUNCTION public.console_log(p_operator uuid, p_before bigint) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'at', x.at, 'by', upper(left(x.operator_id::text, 8)), 'action', x.action,
                     'account', upper(left(coalesce(c.user_id, e.user_id, u.id)::text, 8)), 'reason', x.reason, 'meta', x.meta) ORDER BY x.id DESC)
    FROM (SELECT * FROM public.operator_log g WHERE p_before IS NULL OR g.id < p_before ORDER BY g.id DESC LIMIT 50) x
    LEFT JOIN public.pro_claims c ON c.id::text = x.target
    LEFT JOIN public.pro_entitlements e ON e.id::text = x.target
    LEFT JOIN auth.users u ON u.id::text = x.target), '[]'::jsonb);
END $f$;

REVOKE ALL ON FUNCTION public.console_member_rows(), public.console_members(uuid, text, int), public.console_list(uuid), public.console_log(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_members(uuid, text, int), public.console_list(uuid), public.console_log(uuid, bigint) TO service_role;

-- ROLLBACK: run member_access() from 2026_12_14_mkt108_m5f_results_open_boards_today.sql again, then
--   DROP FUNCTION public.console_log(uuid, bigint), public.console_list(uuid), public.console_members(uuid, text, int), public.console_member_rows(), public.member_seen();
--   ALTER TABLE public.profiles DROP COLUMN last_seen_at;
