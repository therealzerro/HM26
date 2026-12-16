-- LAUNCH-1 section 6 (Ledger 12/16 12:04 AM): the Pro roster. Email match first, claim link second.
-- STATUS: APPLIED 2026-12-16 on the operator's yes; the check passed. Needs M3 (Pro functions), OPS-12, OPS-13 and OPS-13b.
--
--   member_roster_pro()     runs inside member_access(), which every open of the app calls. An account whose confirmed email is an
--                           active roster row gets Pro from Facebook: no claim, no approval. A grant the operator ended by hand
--                           is never turned back on. A fault here never stops the app from opening.
--   console_roster()        counts for the ROSTER tab, and the claim link's key.
--   console_roster_upload() the operator's export. p_apply false = counts only, nothing written. true = the upload REPLACES the
--                           roster: a row it does not list is marked left, and a member on that row keeps Pro for 7 more days.
--   console_claim_key()     makes a new key for the claim link; the old one stops at once.
--   pro_claim_with_name()   the claim from the Pro room link: the key must be the live one; keeps the Facebook name typed.
--   console_pro_overview(), console_pro_decide()  as before, plus the typed name and whether it fits exactly one roster row;
--                           an approved claim is tied to that row, so the next upload can confirm it.
-- Names and emails stay in pro_subscribers and pro_claims, which no browser role can read (a member reads only their own claim).
-- No count, name or email goes into operator_log or audit_logs. Nothing here sends mail.

ALTER TABLE public.pro_claims ADD COLUMN IF NOT EXISTS facebook_name text CHECK (facebook_name IS NULL OR length(facebook_name) BETWEEN 2 AND 80);

CREATE TABLE IF NOT EXISTS public.pro_claim_keys (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key      text NOT NULL UNIQUE,
  made_at  timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS pro_claim_keys_one_live ON public.pro_claim_keys ((true)) WHERE ended_at IS NULL;
ALTER TABLE public.pro_claim_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_claim_keys FROM PUBLIC, anon, authenticated;

-- ── Automatic Pro ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.member_roster_pro() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_row uuid;
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  BEGIN
    v_row := public.pro_roster_row(me);
    IF v_row IS NULL THEN RETURN; END IF;
    -- Already standing, with no end set: nothing to write. Ended by hand: it stays ended.
    IF EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = me AND e.source = 'facebook'
                 AND (e.status = 'revoked' OR (e.status = 'active' AND e.expires_at IS NULL))) THEN RETURN; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('member_roster_pro:' || me::text, 0));   -- two screens opening at once make one row
    IF EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = me AND e.source = 'facebook' AND e.status = 'active' AND e.expires_at IS NULL) THEN RETURN; END IF;
    PERFORM public.pro_facebook_grant(me, v_row, 'roster', 'roster match at sign-in');
    UPDATE public.pro_claims SET status = 'granted', decided_at = now(), decided_by = 'roster match' WHERE user_id = me AND status = 'pending';
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;

-- member_access(): the live body (md5 7a7ef395d98ea9215bebdc32e1e9bf92, read 2026-12-16) with ONE line added, the second.
CREATE OR REPLACE FUNCTION public.member_access() RETURNS json
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.member_seen();
  SELECT public.member_roster_pro();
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

-- ── The claim link ──────────────────────────────────────────────────────────
-- 'old_link' = the key is not the live one, and nothing is written. Any other answer is the same for everyone.
CREATE OR REPLACE FUNCTION public.pro_claim_with_name(p_user uuid, p_key text, p_name text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_name text := trim(regexp_replace(coalesce(p_name, ''), '[[:space:][:cntrl:]]+', ' ', 'g')); v_out text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pro_claim_keys k WHERE k.key = p_key AND k.ended_at IS NULL) THEN RETURN 'old_link'; END IF;
  IF length(v_name) NOT BETWEEN 2 AND 80 THEN RETURN 'name'; END IF;
  v_out := public.pro_claim_apply(p_user);
  UPDATE public.pro_claims SET facebook_name = v_name WHERE user_id = p_user AND status = 'pending';
  RETURN v_out;
END $f$;

-- The one active roster row that carries this name, ignoring case and spacing. NULL when none does or more than one does.
CREATE OR REPLACE FUNCTION public.pro_roster_by_name(p_name text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE WHEN count(*) = 1 THEN min(s.id::text)::uuid END FROM public.pro_subscribers s
   WHERE s.status = 'active' AND trim(coalesce(p_name, '')) <> ''
     AND lower(regexp_replace(trim(s.facebook_name), '\s+', ' ', 'g')) = lower(regexp_replace(trim(p_name), '\s+', ' ', 'g'));
$f$;

-- ── Console ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.console_roster(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH r AS (SELECT s.id, EXISTS (SELECT 1 FROM auth.users u WHERE lower(trim(u.email)) = lower(trim(s.email)) AND u.last_sign_in_at IS NOT NULL)
                         OR EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.roster_id = s.id AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())) AS came
                 FROM public.pro_subscribers s WHERE s.status = 'active')
    SELECT jsonb_build_object(
      'on_roster', (SELECT count(*) FROM r), 'signed_in', (SELECT count(*) FROM r WHERE r.came), 'not_yet', (SELECT count(*) FROM r WHERE NOT r.came),
      'claims_no_row', (SELECT count(*) FROM public.pro_claims c WHERE c.status = 'pending' AND NOT public.is_internal_account(c.user_id)
                           AND public.pro_roster_row(c.user_id) IS NULL AND public.pro_roster_by_name(c.facebook_name) IS NULL),
      'in_grace', (SELECT count(DISTINCT e.user_id) FROM public.pro_entitlements e WHERE e.source = 'facebook' AND e.status = 'active' AND e.expires_at > now() AND NOT public.is_internal_account(e.user_id)),
      'uploaded_at', (SELECT max(i.imported_at) FROM public.pro_roster_imports i),
      'key', (SELECT k.key FROM public.pro_claim_keys k WHERE k.ended_at IS NULL), 'key_made_at', (SELECT k.made_at FROM public.pro_claim_keys k WHERE k.ended_at IS NULL),
      'by_day', (SELECT jsonb_agg(jsonb_build_object('key', to_char(g.day, 'YYYY-MM-DD'), 'n', (SELECT count(*) FROM auth.users u WHERE (u.created_at AT TIME ZONE 'America/New_York')::date = g.day AND u.last_sign_in_at IS NOT NULL AND NOT public.is_internal_account(u.id))) ORDER BY g.day DESC)
                   FROM (SELECT v_today - i AS day FROM generate_series(0, 13) i) g)));
END $f$;

-- p_rows: [{ "email", "date" (YYYY-MM-DD), "name" }]. Every row must have an email and a date, or nothing is written.
CREATE OR REPLACE FUNCTION public.console_roster_upload(p_operator uuid, p_rows jsonb, p_apply boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_by text := 'console:' || upper(left(p_operator::text, 8)); v_out jsonb; v_emails text[];
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_apply IS TRUE AND length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) = 0 THEN RAISE EXCEPTION 'The file has no subscriber rows. Nothing was changed.'; END IF;
  IF jsonb_array_length(p_rows) > 20000 THEN RAISE EXCEPTION 'The file has too many rows. Nothing was changed.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE lower(trim(coalesce(x->>'email', ''))) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR coalesce(x->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$')
    THEN RAISE EXCEPTION 'A row has no email or no date. Nothing was changed.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('console_roster_upload', 0));
  CREATE TEMP TABLE up ON COMMIT DROP AS
    SELECT DISTINCT ON (1) lower(trim(x->>'email')) AS email, (x->>'date')::date AS since, left(nullif(trim(coalesce(x->>'name', '')), ''), 200) AS name
      FROM jsonb_array_elements(p_rows) x ORDER BY 1, 2;
  SELECT array_agg(u.email) INTO v_emails FROM pg_temp.up u;
  v_out := (SELECT jsonb_build_object('applied', p_apply IS TRUE, 'listed', (SELECT count(*) FROM pg_temp.up),
    'joining', (SELECT count(*) FROM pg_temp.up u WHERE NOT EXISTS (SELECT 1 FROM public.pro_subscribers s WHERE lower(trim(s.email)) = u.email AND s.status = 'active')),
    'staying', (SELECT count(*) FROM pg_temp.up u WHERE EXISTS (SELECT 1 FROM public.pro_subscribers s WHERE lower(trim(s.email)) = u.email AND s.status = 'active')),
    'leaving', (SELECT count(*) FROM public.pro_subscribers s WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM pg_temp.up u WHERE u.email = lower(trim(s.email))))));
  IF p_apply IS TRUE THEN
    UPDATE public.pro_subscribers s SET status = 'active', date_churned = NULL, facebook_name = coalesce(u.name, s.facebook_name),
           status_changed_at = CASE WHEN s.status = 'active' THEN s.status_changed_at ELSE now() END
      FROM pg_temp.up u WHERE lower(trim(s.email)) = u.email AND (s.status <> 'active' OR s.facebook_name IS DISTINCT FROM coalesce(u.name, s.facebook_name));
    INSERT INTO public.pro_subscribers (email, facebook_name, date_subscribed)
      SELECT u.email, u.name, u.since FROM pg_temp.up u WHERE NOT EXISTS (SELECT 1 FROM public.pro_subscribers s WHERE lower(trim(s.email)) = u.email);
    UPDATE public.pro_subscribers s SET status = 'churned', date_churned = (now() AT TIME ZONE 'America/New_York')::date, status_changed_at = now()
      WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM pg_temp.up u WHERE u.email = lower(trim(s.email)));
    PERFORM public.pro_roster_sync(v_emails, true, v_by);   -- confirms, sets the 7 days, grants any waiting claim that now matches
    INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'roster_uploaded', NULL, trim(p_reason));
  END IF;
  DROP TABLE pg_temp.up;
  RETURN v_out;
END $f$;

CREATE OR REPLACE FUNCTION public.console_claim_key(p_operator uuid, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_key text := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 24);
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  UPDATE public.pro_claim_keys SET ended_at = now() WHERE ended_at IS NULL;
  INSERT INTO public.pro_claim_keys (key) VALUES (v_key);
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'claim_link_changed', NULL, trim(p_reason));
  RETURN jsonb_build_object('key', v_key);
END $f$;

-- As OPS-13, with the typed name and what it matches. 'row': email | name | none. No roster email is ever shown.
CREATE OR REPLACE FUNCTION public.console_pro_overview(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'claims', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'email', u.email, 'account', upper(left(u.id::text, 8)), 'name', c.facebook_name,
                          'row', CASE WHEN public.pro_roster_row(c.user_id) IS NOT NULL THEN 'email' WHEN public.pro_roster_by_name(c.facebook_name) IS NOT NULL THEN 'name' ELSE 'none' END) ORDER BY c.created_at)
                        FROM public.pro_claims c JOIN auth.users u ON u.id = c.user_id
                        WHERE c.status = 'pending' AND NOT public.is_internal_account(c.user_id)), '[]'::jsonb),
    'active', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'email', u.email, 'account', upper(left(u.id::text, 8)), 'source', e.source,
                                 'starts_at', e.starts_at, 'expires_at', e.expires_at, 'linked', e.roster_id IS NOT NULL, 'note', e.note)
                                 ORDER BY e.source, e.expires_at NULLS LAST)
                        FROM public.pro_entitlements e JOIN auth.users u ON u.id = e.user_id
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                          AND e.source <> 'operator_preview' AND NOT public.is_internal_account(e.user_id)), '[]'::jsonb),
    'by_source', coalesce((SELECT jsonb_object_agg(x.source, x.n) FROM (
                        SELECT e.source, count(DISTINCT e.user_id) AS n FROM public.pro_entitlements e
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                          AND e.source <> 'operator_preview' AND NOT public.is_internal_account(e.user_id) GROUP BY e.source) x), '{}'::jsonb),
    'left_out', (SELECT count(*) FROM public.internal_accounts));
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_decide(p_operator uuid, p_claim uuid, p_approve boolean, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out text; v_roster text;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  SELECT s.email INTO v_roster FROM public.pro_claims c JOIN public.pro_subscribers s ON s.id = public.pro_roster_by_name(c.facebook_name)
   WHERE c.id = p_claim AND p_approve AND public.pro_roster_row(c.user_id) IS NULL;
  v_out := public.pro_claim_decide(p_claim, p_approve, v_roster, trim(p_reason), 'console:' || upper(left(p_operator::text, 8)));
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, CASE WHEN p_approve THEN 'claim_approved' ELSE 'claim_rejected' END, p_claim::text, trim(p_reason));
  RETURN v_out;
END $f$;

REVOKE ALL ON FUNCTION public.member_roster_pro(), public.pro_claim_with_name(uuid, text, text), public.pro_roster_by_name(text), public.console_roster(uuid),
  public.console_roster_upload(uuid, jsonb, boolean, text), public.console_claim_key(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pro_claim_with_name(uuid, text, text), public.console_roster(uuid),
  public.console_roster_upload(uuid, jsonb, boolean, text), public.console_claim_key(uuid, text) TO service_role;

-- Rollback: re-create member_access() without its second line (the m5r2 / OPS-13b file), console_pro_overview() and console_pro_decide()
--   from 2026_12_15_ops13_console_pro.sql, then DROP FUNCTION the six above, DROP TABLE public.pro_claim_keys, and
--   ALTER TABLE public.pro_claims DROP COLUMN facebook_name.
