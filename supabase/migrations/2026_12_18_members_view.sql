-- MEMBERS-VIEW-1 (Ledger 12/18 12:55 PM ET): "how many members, how many Pro, how many pay". DRAFT: not applied; applying it is the operator's own word.
-- Needs 2026_12_17_console2_members.sql and 2026_12_16_launch1_roster.sql (both live). Then console-pro, then the console.
--
--   console_people        as before, plus `who` (every count at the top of Members), the filters those counts open, and the roster list.
--                         One answer feeds both: each account gets its keys once; a count and its list read the same keys.
--   console_member_test   "This is a test account", on or off. A test account is in no count but its own.
--
-- NO NEW COLUMN: a test account is a row in internal_accounts with kind 'test' (OPS-12), which every other count already leaves out.
-- A test account signs in and keeps its Pro as before. The operator's own account (kind 'operator') cannot be changed here.
-- `left`, `invite` and `other` are Pro that is none of Ledger's three: each is counted by itself, so the split always adds up to `pro`.

CREATE OR REPLACE FUNCTION public.console_people(p_operator uuid, p_q text, p_filter text, p_page int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_from int := greatest(coalesce(p_page, 0), 0) * 50;
        v_today date := (now() AT TIME ZONE 'America/New_York')::date;
        v_keys constant text[] := ARRAY['all', 'signed', 'never', 'pro', 'paying', 'left', 'trial', 'ending', 'given', 'invite', 'other', 'free', 'today', 'week', 'blocked', 'test', 'roster', 'roster_in', 'roster_out'];
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_filter IS NULL OR NOT p_filter = ANY (v_keys) THEN RAISE EXCEPTION 'No such filter.'; END IF;
  RETURN (
    WITH u AS MATERIALIZED (
      SELECT a.id, a.email::text AS email, a.created_at, a.last_sign_in_at, a.last_sign_in_at IS NULL AS never, a.email_confirmed_at IS NULL AND a.last_sign_in_at IS NULL AS unopened,
             coalesce(a.banned_until > now(), false) AS blocked, p.home_stream, CASE WHEN s.source_tag ~ '^inv_[a-z0-9]{8}$' THEN 'invite' ELSE s.source_tag END AS tag,
             public.member_pro_source(a.id) AS src, public.is_internal_account(a.id) AS internal
        FROM auth.users a LEFT JOIN public.profiles p ON p.user_id = a.id LEFT JOIN public.member_signup_source s ON s.user_id = a.id),
    m AS MATERIALIZED (
      SELECT u.*, CASE WHEN u.internal THEN ARRAY['test'] ELSE array_remove(ARRAY['all',
          CASE WHEN u.never THEN 'never' ELSE 'signed' END,
          CASE WHEN u.src IS NOT NULL THEN 'pro' WHEN NOT u.never THEN 'free' END,
          CASE WHEN u.src = 'facebook' THEN CASE WHEN EXISTS (SELECT 1 FROM public.pro_entitlements e JOIN public.pro_subscribers r ON r.id = e.roster_id AND r.status = 'active'
                        WHERE e.user_id = u.id AND e.source = 'facebook' AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())) THEN 'paying' ELSE 'left' END
               WHEN u.src = 'trial' THEN 'trial' WHEN u.src = 'admin' THEN 'given' WHEN u.src = 'invite' THEN 'invite' WHEN u.src IS NOT NULL THEN 'other' END,
          CASE WHEN u.src = 'trial' AND (SELECT max(e.expires_at) FROM public.pro_entitlements e WHERE e.user_id = u.id AND e.source = 'trial' AND e.status = 'active') <= now() + interval '48 hours' THEN 'ending' END,
          CASE WHEN (u.created_at AT TIME ZONE 'America/New_York')::date = v_today THEN 'today' END,
          CASE WHEN u.created_at > now() - interval '7 days' THEN 'week' END,
          CASE WHEN u.blocked THEN 'blocked' END], NULL) END AS keys
        FROM u),
    -- The paid roster. "Signed in" is the rule the Roster section uses: this address has signed in, or an account already has Pro through this row.
    fit AS MATERIALIZED (   -- the accounts behind each roster row: by Pro through the row first, then by address
      SELECT DISTINCT ON (x.roster_id) x.roster_id, x.id, bool_or(x.came) OVER w AS came, bool_or(x.internal) OVER w AS test FROM (
        SELECT e.roster_id, u.id, true AS came, u.internal, 0 AS nth FROM public.pro_entitlements e JOIN u ON u.id = e.user_id
         WHERE e.roster_id IS NOT NULL AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
        UNION ALL
        SELECT s.id, u.id, NOT u.never, u.internal, 1 FROM public.pro_subscribers s JOIN u ON lower(trim(u.email)) = lower(trim(s.email)) WHERE s.status = 'active') x
      WINDOW w AS (PARTITION BY x.roster_id) ORDER BY x.roster_id, x.nth, x.id),
    r AS MATERIALIZED (
      SELECT s.id, s.email::text AS email, s.facebook_name AS name, s.date_subscribed AS since, f.id AS user_id, ARRAY['roster', CASE WHEN f.came THEN 'roster_in' ELSE 'roster_out' END] AS keys
        FROM public.pro_subscribers s LEFT JOIN fit f ON f.roster_id = s.id WHERE s.status = 'active' AND NOT coalesce(f.test, false)),
    hit AS (SELECT * FROM m WHERE p_filter = ANY (m.keys) AND (v_q = '' OR position(v_q IN lower(m.email)) > 0 OR left(m.id::text, 8) = v_q)),
    page AS (SELECT * FROM hit ORDER BY hit.created_at DESC, hit.id LIMIT 50 OFFSET v_from),
    rhit AS (SELECT * FROM r WHERE p_filter = ANY (r.keys) AND (v_q = '' OR position(v_q IN lower(r.email)) > 0 OR position(v_q IN lower(coalesce(r.name, ''))) > 0)),
    rpage AS (SELECT * FROM rhit ORDER BY rhit.since DESC NULLS LAST, rhit.id LIMIT 50 OFFSET v_from)
    SELECT jsonb_build_object(
      'who', (SELECT jsonb_object_agg(k, (SELECT count(*) FROM m WHERE k = ANY (m.keys)) + (SELECT count(*) FROM r WHERE k = ANY (r.keys))) FROM unnest(v_keys) k),
      'new_today', (SELECT count(*) FROM m WHERE 'today' = ANY (m.keys)),
      'never', (SELECT count(*) FROM m WHERE 'never' = ANY (m.keys)),
      'never_old', (SELECT count(*) FROM m WHERE NOT m.internal AND m.unopened AND m.created_at < now() - interval '7 days'),   -- what console_unfinished_erase would delete
      'found', (SELECT count(*) FROM hit) + (SELECT count(*) FROM rhit), 'page', v_from / 50,
      'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'account', upper(left(g.id::text, 8)), 'source', g.src, 'created', g.created_at, 'last_sign_in', g.last_sign_in_at,
                'never', g.never, 'blocked', g.blocked, 'state', g.home_stream, 'tag', g.tag) ORDER BY g.created_at DESC, g.id) FROM page g), '[]'::jsonb),
      'roster_rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'name', g.name, 'since', g.since, 'account', upper(left(g.user_id::text, 8)), 'came', 'roster_in' = ANY (g.keys))
                ORDER BY g.since DESC NULLS LAST, g.id) FROM rpage g), '[]'::jsonb)));
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_test(p_operator uuid, p_q text, p_on boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_reason text;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_reason := public.console_reason(p_reason);
  IF p_on IS NULL THEN RAISE EXCEPTION 'Say test or not.'; END IF;
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RAISE EXCEPTION 'No single account matches that email or account id.'; END IF;
  IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = v_user AND a.kind = 'operator') THEN RAISE EXCEPTION 'That is the operator account. It is not changed here.'; END IF;
  IF p_on THEN INSERT INTO public.internal_accounts (user_id, kind, note) VALUES (v_user, 'test', 'marked in the console') ON CONFLICT (user_id) DO NOTHING;
  ELSE DELETE FROM public.internal_accounts a WHERE a.user_id = v_user AND a.kind = 'test'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'It is already set that way. Nothing was changed.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, CASE WHEN p_on THEN 'test_account_on' ELSE 'test_account_off' END, v_user::text, v_reason);
  RETURN jsonb_build_object('test', p_on);
END $f$;

REVOKE ALL ON FUNCTION public.console_people(uuid, text, text, int), public.console_member_test(uuid, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_people(uuid, text, text, int), public.console_member_test(uuid, text, boolean, text) TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT has_function_privilege('anon', 'public.console_member_test(uuid, text, boolean, text)', 'EXECUTE'); -- f
-- ROLLBACK: re-run console_people from 2026_12_17_console2_members.sql; DROP FUNCTION public.console_member_test(uuid, text, boolean, text). Rows marked 'test' stay marked: DELETE them by note if unwanted.
