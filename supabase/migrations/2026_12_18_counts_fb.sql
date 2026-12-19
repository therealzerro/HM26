-- COUNTS-FB-1 (Ledger 12/18 6:38 PM ET): the Facebook Pro numbers on Growth, Counts. DRAFT: not applied; applying it is the operator's own word.
-- Needs 2026_12_18_members_view.sql and 2026_12_18_roster_mail.sql (both live). Then the console. The function console-pro does not change.
--
--   console_people   as before, plus:
--     roster_since     a count and its list: active roster people whose FIRST sign-in came after the last R1 email went out
--     r1_at, roster_at the time of that send, and of the last roster upload
--
-- The sign-in service keeps only the LATEST sign-in. The first is the moment the address was confirmed: the first link or code used confirms it.
-- With more than one account behind a roster row, the earliest counts. No R1 sent yet = nobody is counted. NO NEW COLUMN, no new function.

CREATE OR REPLACE FUNCTION public.console_people(p_operator uuid, p_q text, p_filter text, p_page int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_from int := greatest(coalesce(p_page, 0), 0) * 50;
        v_today date := (now() AT TIME ZONE 'America/New_York')::date;
        v_keys constant text[] := ARRAY['all', 'signed', 'never', 'pro', 'paying', 'left', 'trial', 'ending', 'given', 'invite', 'other', 'free', 'today', 'week', 'blocked', 'test', 'roster', 'roster_in', 'roster_out', 'roster_since'];
        v_r1 timestamptz := (SELECT max(s.at) FROM public.list_mail_sends s WHERE s.trigger = 'press' AND s.mail_id = 'R1' AND s.status = 'sent');
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_filter IS NULL OR NOT p_filter = ANY (v_keys) THEN RAISE EXCEPTION 'No such filter.'; END IF;
  RETURN (
    WITH u AS MATERIALIZED (
      SELECT a.id, a.email::text AS email, a.created_at, a.last_sign_in_at, a.last_sign_in_at IS NULL AS never, CASE WHEN a.last_sign_in_at IS NOT NULL THEN a.email_confirmed_at END AS first_in, a.email_confirmed_at IS NULL AND a.last_sign_in_at IS NULL AS unopened,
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
      SELECT DISTINCT ON (x.roster_id) x.roster_id, x.id, bool_or(x.came) OVER w AS came, bool_or(x.internal) OVER w AS test, min(x.first_in) OVER w AS first_in FROM (
        SELECT e.roster_id, u.id, true AS came, u.internal, u.first_in, 0 AS nth FROM public.pro_entitlements e JOIN u ON u.id = e.user_id
         WHERE e.roster_id IS NOT NULL AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
        UNION ALL
        SELECT s.id, u.id, NOT u.never, u.internal, u.first_in, 1 FROM public.pro_subscribers s JOIN u ON lower(trim(u.email)) = lower(trim(s.email)) WHERE s.status = 'active') x
      WINDOW w AS (PARTITION BY x.roster_id) ORDER BY x.roster_id, x.nth, x.id),
    r AS MATERIALIZED (
      SELECT s.id, s.email::text AS email, s.facebook_name AS name, s.date_subscribed AS since, f.id AS user_id, array_remove(ARRAY['roster', CASE WHEN f.came THEN 'roster_in' ELSE 'roster_out' END,
             CASE WHEN f.came AND f.first_in > v_r1 THEN 'roster_since' END], NULL) AS keys
        FROM public.pro_subscribers s LEFT JOIN fit f ON f.roster_id = s.id WHERE s.status = 'active' AND NOT coalesce(f.test, false)),
    hit AS (SELECT * FROM m WHERE p_filter = ANY (m.keys) AND (v_q = '' OR position(v_q IN lower(m.email)) > 0 OR left(m.id::text, 8) = v_q)),
    page AS (SELECT * FROM hit ORDER BY hit.created_at DESC, hit.id LIMIT 50 OFFSET v_from),
    rhit AS (SELECT * FROM r WHERE p_filter = ANY (r.keys) AND (v_q = '' OR position(v_q IN lower(r.email)) > 0 OR position(v_q IN lower(coalesce(r.name, ''))) > 0)),
    rpage AS (SELECT * FROM rhit ORDER BY rhit.since DESC NULLS LAST, rhit.id LIMIT 50 OFFSET v_from)
    SELECT jsonb_build_object(
      'who', (SELECT jsonb_object_agg(k, (SELECT count(*) FROM m WHERE k = ANY (m.keys)) + (SELECT count(*) FROM r WHERE k = ANY (r.keys))) FROM unnest(v_keys) k),
      'r1_at', v_r1, 'roster_at', (SELECT max(i.imported_at) FROM public.pro_roster_imports i),
      'new_today', (SELECT count(*) FROM m WHERE 'today' = ANY (m.keys)),
      'never', (SELECT count(*) FROM m WHERE 'never' = ANY (m.keys)),
      'never_old', (SELECT count(*) FROM m WHERE NOT m.internal AND m.unopened AND m.created_at < now() - interval '7 days'),   -- what console_unfinished_erase would delete
      'found', (SELECT count(*) FROM hit) + (SELECT count(*) FROM rhit), 'page', v_from / 50,
      'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'account', upper(left(g.id::text, 8)), 'source', g.src, 'created', g.created_at, 'last_sign_in', g.last_sign_in_at,
                'never', g.never, 'blocked', g.blocked, 'state', g.home_stream, 'tag', g.tag) ORDER BY g.created_at DESC, g.id) FROM page g), '[]'::jsonb),
      'roster_rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'name', g.name, 'since', g.since, 'account', upper(left(g.user_id::text, 8)), 'came', 'roster_in' = ANY (g.keys))
                ORDER BY g.since DESC NULLS LAST, g.id) FROM rpage g), '[]'::jsonb)));
END $f$;

REVOKE ALL ON FUNCTION public.console_people(uuid, text, text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_people(uuid, text, text, int) TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT has_function_privilege('anon', 'public.console_people(uuid, text, text, int)', 'EXECUTE'); -- f
-- ROLLBACK: re-run console_people from 2026_12_18_members_view.sql.
