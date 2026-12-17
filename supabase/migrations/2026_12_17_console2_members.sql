-- CONSOLE-2 part A (Ledger 12/17 12:55 PM ET): the MEMBERS tab. DRAFT: not applied; applying it is the operator's own word.
-- Needs, in this order: 2026_12_17_cta2_ladder.sql, 2026_12_17_cta2_invites.sql. Then this, then the function console-pro, then the console.
--
--   console_people              the list: search, seven filters, where Pro comes from, last sign-in, and the two counts at the top.
--   console_member_page         as before, plus last sign-in, plan, blocked, plays, tracked numbers, photo, their support messages.
--   console_member_link         who a new sign-in link goes to (console-pro then asks the sign-in service to send it).
--   console_member_signout      ends every sign-in session.
--   console_member_email_check / _done    change email by hand; console-pro makes the change itself at the sign-in service between the two.
--   console_member_pro_give     Pro until a date, with a kind (comp, refund, test). Ending Pro stays console_pro_end.
--   console_member_block        blocks or unblocks sign-in.
--   console_member_erase        deletes one member; p_dry true = the checks only (and the photo's name, which console-pro removes first).
--   console_unfinished_erase    deletes accounts that never signed in and are older than 7 days.
-- It REPLACES console_member_delete (OPS-15 E), which asked for the account tag and no fresh code: that function is dropped.
--
-- ROSTER: Pro follows the ACCOUNT. member_roster_pin ties an account to its Facebook roster row, so a new email changes nothing, and
--   nobody who later signs up with the old address gets a second Pro from the same subscription.
-- THE HASH: sha-256 over a random value made here by the database plus the address in lower case. The random value sits in a closed
--   table and is never shown. The hash can answer "is it this address?"; it cannot be turned back into an address.
-- FREE WEEK: an address whose deleted account had its Pro week gets no second one (member_week_used, read by both grants).
-- What a delete removes: every table named in 2026_12_17_ops15e_member_requests.sql, the photo, and the sign-in service's own record
--   rows, which hold the email. What stays: one line (when, operator, hash, whether the week was used, reason) and the LOG line.
--   After the delete the function counts again; one row left anywhere undoes the whole delete.
-- "Signed out" and "blocked" bite when the app next opens (member_seen, the first line of member_access) and at every refresh. A page
--   already open keeps reading for up to an hour, the life of its token.

-- ── Plays go with the account, and a page left open cannot write one for an account that is gone ───────────────
DO $d$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_plays_account') THEN
    ALTER TABLE public.member_plays ADD CONSTRAINT member_plays_account FOREIGN KEY (user_id) REFERENCES auth.users (id) ON DELETE CASCADE NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_play_prefs_account') THEN
    ALTER TABLE public.member_play_prefs ADD CONSTRAINT member_play_prefs_account FOREIGN KEY (user_id) REFERENCES auth.users (id) ON DELETE CASCADE NOT VALID; END IF;
END $d$;

-- ── The hash, and the free week that cannot be claimed twice ────────────────
CREATE TABLE IF NOT EXISTS public.address_hash_salt (
  id   int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  salt text NOT NULL
);
INSERT INTO public.address_hash_salt (id, salt) VALUES (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.member_old_addresses (   -- left behind by a change of email
  email_hash text PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.member_deletions ADD COLUMN IF NOT EXISTS operator_id uuid, ADD COLUMN IF NOT EXISTS email_hash text,
  ADD COLUMN IF NOT EXISTS had_week boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS reason text, ADD COLUMN IF NOT EXISTS code_at timestamptz;
CREATE INDEX IF NOT EXISTS member_deletions_hash ON public.member_deletions (email_hash);
ALTER TABLE public.address_hash_salt ENABLE ROW LEVEL SECURITY; ALTER TABLE public.member_old_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.address_hash_salt, public.member_old_addresses FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.address_hash(p_email text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT encode(sha256(convert_to(s.salt || lower(trim(p_email)), 'UTF8')), 'hex') FROM public.address_hash_salt s WHERE s.id = 1 AND trim(coalesce(p_email, '')) <> '';
$f$;
CREATE OR REPLACE FUNCTION public.member_week_used(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH h AS (SELECT public.address_hash(u.email::text) AS x FROM auth.users u WHERE u.id = p_user)
  SELECT EXISTS (SELECT 1 FROM h JOIN public.member_deletions d ON d.email_hash = h.x AND d.had_week) OR EXISTS (SELECT 1 FROM h JOIN public.member_old_addresses o ON o.email_hash = h.x);
$f$;

-- The two grants, from 2026_12_17_cta2_ladder.sql, each with ONE line added (member_week_used).
CREATE OR REPLACE FUNCTION public.member_trial_grant() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.pro_week_offer o WHERE o.id = 1 AND now() >= o.starts_at AND now() < o.ends_at) THEN RETURN; END IF;
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = me) THEN RETURN; END IF;   -- operator and test accounts
    IF public.is_pro(me) THEN RETURN; END IF;                                                          -- Facebook, roster, any Pro now
    IF public.member_week_used(me) THEN RETURN; END IF;
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (me, 'trial', now(),
              ((((now() AT TIME ZONE 'America/New_York')::date + (public.member_ladder() ->> 'trial_days')::int - 1) + time '23:59') AT TIME ZONE 'America/New_York'),   -- day 7, 11:59 PM ET
              'active', 'Pro week (launch offer)', 'pro_week')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;                                         -- once per account, ever
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;
CREATE OR REPLACE FUNCTION public.member_first_play_grant(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_n int := 0;
BEGIN
  BEGIN
    IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.pro_week_offer o WHERE o.id = 1 AND o.ends_at IS NOT NULL AND now() >= o.ends_at) THEN RETURN false; END IF;
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user) THEN RETURN false; END IF;
    IF public.is_pro(p_user) THEN RETURN false; END IF;
    IF public.member_week_used(p_user) THEN RETURN false; END IF;
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (p_user, 'trial', now(),
              ((((now() AT TIME ZONE 'America/New_York')::date + (public.member_ladder() ->> 'trial_days')::int - 1) + time '23:59') AT TIME ZONE 'America/New_York'),
              'active', 'Pro week (first logged play)', 'first_play')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
  EXCEPTION WHEN OTHERS THEN RETURN false;
  END;
  RETURN v_n = 1;
END $f$;

-- ── Pro follows the account ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.member_roster_pin (
  user_id   uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  roster_id uuid NOT NULL UNIQUE REFERENCES public.pro_subscribers (id) ON DELETE CASCADE,
  at        timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.member_roster_pin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_roster_pin FROM PUBLIC, anon, authenticated;
-- The active roster row of this account: the pinned one first, else the one with the account's own confirmed email, unless that row is pinned to someone else.
CREATE OR REPLACE FUNCTION public.pro_roster_row(p_user uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(
    (SELECT s.id FROM public.member_roster_pin p JOIN public.pro_subscribers s ON s.id = p.roster_id WHERE p.user_id = p_user AND s.status = 'active'),
    (SELECT s.id FROM auth.users u JOIN public.pro_subscribers s ON lower(trim(s.email)) = lower(trim(u.email))
      WHERE u.id = p_user AND u.email_confirmed_at IS NOT NULL AND s.status = 'active'
        AND NOT EXISTS (SELECT 1 FROM public.member_roster_pin p WHERE p.roster_id = s.id AND p.user_id <> p_user) LIMIT 1));
$f$;

-- ── Signed out and blocked, at the app's door ───────────────────────────────
-- member_access() calls this first. PT401 / PT403 reach the app as those two answers. A fault in the write below still never stops the app.
CREATE OR REPLACE FUNCTION public.member_seen() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_session text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = me AND u.banned_until > now()) THEN RAISE EXCEPTION 'account_closed' USING ERRCODE = 'PT403'; END IF;
  IF v_session IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id::text = v_session) THEN RAISE EXCEPTION 'signed_out' USING ERRCODE = 'PT401'; END IF;
  BEGIN
    INSERT INTO public.profiles AS p (user_id, last_seen_at) VALUES (me, now())
    ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()
      WHERE p.last_seen_at IS NULL
         OR (p.last_seen_at AT TIME ZONE 'America/New_York')::date < (now() AT TIME ZONE 'America/New_York')::date;
  EXCEPTION WHEN OTHERS THEN NULL;  -- a count is never worth a member's screen
  END;
END $f$;
-- A photo can be added only to an account that is still there and not blocked.
CREATE OR REPLACE FUNCTION public.member_account_open() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND (u.banned_until IS NULL OR u.banned_until <= now()));
$f$;
DROP POLICY IF EXISTS member_photos_add_own ON storage.objects;
CREATE POLICY member_photos_add_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'member-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text AND (SELECT public.member_account_open()));

-- ── "Delete my account" ─────────────────────────────────────────────────────
ALTER TABLE public.member_support DROP CONSTRAINT IF EXISTS member_support_topic_check;
ALTER TABLE public.member_support ADD CONSTRAINT member_support_topic_check CHECK (topic IN ('signin', 'pro', 'results', 'other', 'email_change', 'delete_account'));
CREATE OR REPLACE FUNCTION public.member_support_send(p_topic text, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_email text; v_n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF p_topic IS NULL OR p_topic NOT IN ('signin', 'pro', 'results', 'other', 'email_change', 'delete_account') THEN RAISE EXCEPTION 'Pick a topic.'; END IF;
  IF char_length(btrim(coalesce(p_body, ''))) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Write a message of up to 1,000 characters.'; END IF;
  SELECT count(*) INTO v_n FROM public.member_support s
   WHERE s.user_id = me AND (s.created_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date;
  IF v_n >= 5 THEN RETURN jsonb_build_object('ok', false, 'limit', true); END IF;
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = me;
  INSERT INTO public.member_support (user_id, topic, body, email) VALUES (me, p_topic, btrim(p_body), coalesce(v_email, ''));
  RETURN jsonb_build_object('ok', true, 'email', v_email);
END $f$;

-- ── What is stored for one account (one table more than 2026_12_17_cta2_invites.sql) ───────────────────────────
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out jsonb := '{}'::jsonb; v_n bigint; v_email text; t text;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user;
  FOREACH t IN ARRAY ARRAY['profiles', 'pro_entitlements', 'pro_claims', 'member_signal_checks', 'member_signup_source', 'orders', 'member_plays', 'member_play_prefs', 'member_support', 'member_tracked',
                           'member_invites', 'member_visit_days', 'member_free_months', 'member_roster_pin'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN v_n := 0;
    ELSE EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; END IF;
    v_out := v_out || jsonb_build_object(t, v_n);
  END LOOP;
  IF to_regclass('public.web_leads') IS NULL THEN v_n := 0;
  ELSE EXECUTE 'SELECT count(*) FROM public.web_leads WHERE email = $1' INTO v_n USING v_email; END IF;
  RETURN v_out || jsonb_build_object('web_leads', v_n);
END $f$;

-- ── Reading ─────────────────────────────────────────────────────────────────
-- Where an account's Pro comes from now. NULL = Free. An operator's preview is not Pro.
CREATE OR REPLACE FUNCTION public.member_pro_source(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT e.source FROM public.pro_entitlements e
   WHERE e.user_id = p_user AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()) AND e.source <> 'operator_preview'
   ORDER BY coalesce(array_position(ARRAY['facebook', 'pass', 'crypto', 'iap', 'admin', 'invite', 'trial'], e.source::text), 99) LIMIT 1;
$f$;
-- "Never signed in" = asked for a link, never opened one.
CREATE OR REPLACE FUNCTION public.console_people(p_operator uuid, p_q text, p_filter text, p_page int) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_from int := greatest(coalesce(p_page, 0), 0) * 50;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_filter NOT IN ('all', 'free', 'trial', 'pro', 'never', 'week', 'blocked') THEN RAISE EXCEPTION 'No such filter.'; END IF;
  RETURN (
    WITH m AS MATERIALIZED (
      SELECT u.id, u.email::text AS email, u.created_at, u.last_sign_in_at, (u.email_confirmed_at IS NULL AND u.last_sign_in_at IS NULL) AS never, coalesce(u.banned_until > now(), false) AS blocked,
             p.home_stream, CASE WHEN s.source_tag ~ '^inv_[a-z0-9]{8}$' THEN 'invite' ELSE s.source_tag END AS tag, public.member_pro_source(u.id) AS src
        FROM auth.users u LEFT JOIN public.profiles p ON p.user_id = u.id LEFT JOIN public.member_signup_source s ON s.user_id = u.id
       WHERE NOT public.is_internal_account(u.id)),
    hit AS (SELECT * FROM m WHERE (v_q = '' OR position(v_q IN lower(m.email)) > 0 OR left(m.id::text, 8) = v_q)
              AND CASE p_filter WHEN 'free' THEN m.src IS NULL WHEN 'trial' THEN m.src = 'trial' WHEN 'pro' THEN m.src <> 'trial' WHEN 'never' THEN m.never
                                WHEN 'week' THEN m.created_at > now() - interval '7 days' WHEN 'blocked' THEN m.blocked ELSE true END),
    page AS (SELECT * FROM hit ORDER BY hit.created_at DESC, hit.id LIMIT 50 OFFSET v_from)
    SELECT jsonb_build_object(
      'new_today', (SELECT count(*) FROM m WHERE (m.created_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date),
      'never', (SELECT count(*) FROM m WHERE m.never), 'never_old', (SELECT count(*) FROM m WHERE m.never AND m.created_at < now() - interval '7 days'),
      'found', (SELECT count(*) FROM hit), 'page', v_from / 50,
      'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('email', g.email, 'account', upper(left(g.id::text, 8)), 'source', g.src, 'created', g.created_at, 'last_sign_in', g.last_sign_in_at,
                'never', g.never, 'blocked', g.blocked, 'state', g.home_stream, 'tag', g.tag) ORDER BY g.created_at DESC, g.id) FROM page g), '[]'::jsonb)));
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_page(p_operator uuid, p_q text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_list jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RETURN jsonb_build_object('found', false); END IF;
  IF to_regclass('public.web_leads') IS NOT NULL THEN
    EXECUTE $q$SELECT jsonb_build_object('id', l.id, 'joined', l.created_at, 'unsubscribed_at', l.unsubscribed_at, 'source_page', l.source_page)
                 FROM public.web_leads l, auth.users u WHERE u.id = $1 AND l.email = lower(trim(u.email))$q$ INTO v_list USING v_user;
  END IF;
  RETURN (SELECT jsonb_build_object('found', true,
    'account', upper(left(u.id::text, 8)), 'email', u.email, 'internal', public.is_internal_account(u.id),
    'tier', CASE WHEN public.is_internal_account(u.id) THEN 'internal' WHEN public.is_pro(u.id) THEN 'pro' ELSE 'free' END,
    'pro_source', public.member_pro_source(u.id), 'pinned', EXISTS (SELECT 1 FROM public.member_roster_pin p WHERE p.user_id = u.id),
    'source', (SELECT s.source_tag FROM public.member_signup_source s WHERE s.user_id = u.id),
    'state', (SELECT p.home_stream FROM public.profiles p WHERE p.user_id = u.id),
    'first_seen', u.created_at, 'last_sign_in', u.last_sign_in_at,
    'never', u.email_confirmed_at IS NULL AND u.last_sign_in_at IS NULL, 'blocked', coalesce(u.banned_until > now(), false),
    'last_seen', greatest((SELECT p.last_seen_at FROM public.profiles p WHERE p.user_id = u.id), u.last_sign_in_at),
    'plays', (SELECT count(*) FROM public.member_plays l WHERE l.user_id = u.id AND l.deleted_at IS NULL),
    'photo', EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'member-photos' AND o.name LIKE u.id::text || '/%'),
    'messages', coalesce((SELECT jsonb_agg(jsonb_build_object('id', s.id, 'topic', s.topic, 'created_at', s.created_at, 'status', s.status) ORDER BY s.created_at DESC)
                          FROM public.member_support s WHERE s.user_id = u.id), '[]'::jsonb),
    'pro_history', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'source', e.source, 'status', e.status, 'starts_at', e.starts_at, 'expires_at', e.expires_at,
                                                                 'created_at', e.created_at, 'note', e.note) ORDER BY e.created_at DESC)
                             FROM public.pro_entitlements e WHERE e.user_id = u.id), '[]'::jsonb),
    'list', v_list,
    'stored', public.member_personal_counts(u.id))
    FROM auth.users u WHERE u.id = v_user);
END $f$;

-- ── Actions ─────────────────────────────────────────────────────────────────
-- A reason is logged, so it may hold no address.
CREATE OR REPLACE FUNCTION public.console_reason(p_reason text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $f$
BEGIN
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF length(p_reason) > 200 THEN RAISE EXCEPTION 'Keep the reason under 200 characters.'; END IF;
  IF position('@' IN p_reason) > 0 THEN RAISE EXCEPTION 'Leave email addresses out of the reason: it is kept in the log.'; END IF;
  RETURN trim(p_reason);
END $f$;
CREATE OR REPLACE FUNCTION public.console_member_target(p_operator uuid, p_q text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RAISE EXCEPTION 'No single account matches that email or account id.'; END IF;
  IF public.is_internal_account(v_user) THEN RAISE EXCEPTION 'That is an operator or test account. It is not changed here.'; END IF;
  RETURN v_user;
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_link(p_operator uuid, p_q text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_email text;
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_user AND u.banned_until > now()) THEN RAISE EXCEPTION 'This account is blocked. Unblock it first.'; END IF;
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = v_user;
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'link_asked', v_user::text, 'new sign-in link');
  RETURN jsonb_build_object('email', v_email);
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_signout(p_operator uuid, p_q text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_reason text := public.console_reason(p_reason); v_n int;
BEGIN
  DELETE FROM auth.sessions s WHERE s.user_id = v_user; GET DIAGNOSTICS v_n = ROW_COUNT;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'signed_out_everywhere', v_user::text, v_reason, jsonb_build_object('sessions', v_n));
  RETURN jsonb_build_object('sessions', v_n);
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_block(p_operator uuid, p_q text, p_on boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_reason text := public.console_reason(p_reason);
BEGIN
  IF p_on IS NULL THEN RAISE EXCEPTION 'Say block or unblock.'; END IF;
  UPDATE auth.users SET banned_until = CASE WHEN p_on THEN now() + interval '100 years' END WHERE id = v_user;
  IF p_on THEN DELETE FROM auth.sessions s WHERE s.user_id = v_user; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, CASE WHEN p_on THEN 'member_blocked' ELSE 'member_unblocked' END, v_user::text, v_reason);
  RETURN jsonb_build_object('blocked', p_on);
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_pro_give(p_operator uuid, p_q text, p_until date, p_kind text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_reason text := public.console_reason(p_reason);
        v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_end timestamptz; v_id uuid;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('comp', 'refund', 'test') THEN RAISE EXCEPTION 'Choose comp, refund or test.'; END IF;
  IF p_until IS NULL OR p_until < v_today OR p_until > v_today + 366 THEN RAISE EXCEPTION 'Choose an end date from today to a year from now.'; END IF;
  v_end := (p_until + time '23:59') AT TIME ZONE 'America/New_York';
  IF v_end <= now() THEN RAISE EXCEPTION 'That day has ended. Choose a later date.'; END IF;
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
    VALUES (v_user, 'admin', now(), v_end, 'active', p_kind || ': ' || v_reason, 'console:' || upper(left(p_operator::text, 8))) RETURNING id INTO v_id;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'pro_granted', v_user::text, p_kind || ': ' || v_reason, jsonb_build_object('until', p_until));
  RETURN jsonb_build_object('until', v_end);
END $f$;

-- Change email, step 1: everything that could refuse, and the pin. Nothing a member can see has changed yet.
CREATE OR REPLACE FUNCTION public.console_member_email_check(p_operator uuid, p_q text, p_new text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_new text := lower(trim(coalesce(p_new, ''))); v_old text; v_row uuid;
BEGIN
  PERFORM public.console_reason(p_reason);
  IF length(v_new) > 254 OR v_new !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$' THEN RAISE EXCEPTION 'Type one full email address.'; END IF;
  SELECT lower(trim(u.email)) INTO v_old FROM auth.users u WHERE u.id = v_user;
  IF v_old = v_new THEN RAISE EXCEPTION 'The account already has that address.'; END IF;
  IF EXISTS (SELECT 1 FROM auth.users u WHERE lower(trim(u.email)) = v_new) THEN RAISE EXCEPTION 'Another account already uses that address. Nothing was changed.'; END IF;
  v_row := coalesce((SELECT e.roster_id FROM public.pro_entitlements e WHERE e.user_id = v_user AND e.source = 'facebook' AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                       AND e.roster_id IS NOT NULL ORDER BY e.created_at DESC LIMIT 1), public.pro_roster_row(v_user));
  IF v_row IS NOT NULL THEN INSERT INTO public.member_roster_pin (user_id, roster_id) VALUES (v_user, v_row) ON CONFLICT DO NOTHING; END IF;
  RETURN jsonb_build_object('user', v_user, 'old', v_old, 'new', v_new, 'pinned', EXISTS (SELECT 1 FROM public.member_roster_pin p WHERE p.user_id = v_user));
END $f$;
-- Step 2, after the sign-in service has the new address: the list address moves with it, the old address keeps its used week, one log line.
CREATE OR REPLACE FUNCTION public.console_member_email_done(p_operator uuid, p_user uuid, p_old text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_new text; v_reason text := public.console_reason(p_reason);
BEGIN
  PERFORM public.console_require_operator(p_operator);
  SELECT lower(trim(u.email)) INTO v_new FROM auth.users u WHERE u.id = p_user;
  IF v_new IS NULL OR v_new = lower(trim(p_old)) THEN RAISE EXCEPTION 'The address did not change.'; END IF;
  IF EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.source = 'trial') THEN
    INSERT INTO public.member_old_addresses (email_hash) VALUES (public.address_hash(p_old)) ON CONFLICT DO NOTHING; END IF;
  IF to_regclass('public.web_leads') IS NOT NULL THEN
    EXECUTE 'UPDATE public.web_leads l SET email = $2 WHERE l.email = $1 AND NOT EXISTS (SELECT 1 FROM public.web_leads x WHERE x.email = $2)' USING lower(trim(p_old)), v_new;
    EXECUTE 'DELETE FROM public.web_leads l WHERE l.email = $1' USING lower(trim(p_old));   -- the new address was on the list already
  END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'email_changed', p_user::text, v_reason);
  RETURN jsonb_build_object('email', v_new);
END $f$;

-- ── Delete ──────────────────────────────────────────────────────────────────
-- One authenticator code opens one delete. console-pro has already refused a code older than two minutes.
CREATE OR REPLACE FUNCTION public.console_code_once(p_operator uuid, p_code_at timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('console_delete:' || p_operator::text, 0));
  IF p_code_at IS NULL OR p_code_at < now() - interval '3 minutes' OR p_code_at > now() + interval '1 minute'
     OR EXISTS (SELECT 1 FROM public.member_deletions d WHERE d.operator_id = p_operator AND d.code_at = p_code_at) THEN RAISE EXCEPTION 'Enter a new authenticator code.'; END IF;
END $f$;
-- The delete itself, for both callers below. Removes, then counts again: anything left raises, and nothing was deleted.
CREATE OR REPLACE FUNCTION public.member_erase(p_user uuid, p_operator uuid, p_reason text, p_code_at timestamptz, p_list boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_email text; v_counts jsonb; v_left jsonb; v_n bigint;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user FOR UPDATE;
  IF EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'member-photos' AND o.name LIKE p_user::text || '/%') THEN RAISE EXCEPTION 'The photo was not removed. Nothing else was deleted. Try again.'; END IF;
  v_counts := public.member_personal_counts(p_user);
  INSERT INTO public.member_deletions (operator_id, email_hash, had_week, reason, code_at) VALUES (p_operator, public.address_hash(v_email),
    EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.source = 'trial') OR public.member_week_used(p_user), p_reason, p_code_at);
  IF p_list AND to_regclass('public.web_leads') IS NOT NULL THEN EXECUTE 'DELETE FROM public.web_leads WHERE email = $1' USING v_email; END IF;
  DELETE FROM auth.users u WHERE u.id = p_user;   -- sessions, sign-in identities and every table with an account go by cascade
  IF to_regclass('auth.audit_log_entries') IS NOT NULL THEN   -- the sign-in service's own record names the address
    EXECUTE $q$DELETE FROM auth.audit_log_entries a WHERE a.payload->>'actor_id' = $1 OR a.payload->'traits'->>'user_id' = $1
                 OR lower(a.payload->>'actor_username') = $2 OR lower(a.payload->'traits'->>'user_email') = $2$q$ USING p_user::text, v_email;
  END IF;
  v_left := public.member_personal_counts(p_user);
  SELECT coalesce(sum(x.value::bigint), 0) INTO v_n FROM jsonb_each_text(v_left) x;
  IF v_n > 0 OR EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_user) THEN RAISE EXCEPTION 'Some rows would be left behind. Nothing was deleted.'; END IF;
  RETURN v_counts;
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_erase(p_operator uuid, p_q text, p_email text, p_reason text, p_code_at timestamptz, p_dry boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid := public.console_member_target(p_operator, p_q); v_reason text := public.console_reason(p_reason); v_removed jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_user AND lower(trim(u.email)) = lower(trim(coalesce(p_email, '')))) THEN RAISE EXCEPTION 'That is not this member''s email. Nothing was deleted.'; END IF;
  PERFORM public.console_code_once(p_operator, p_code_at);
  IF p_dry IS NOT FALSE THEN
    RETURN jsonb_build_object('photos', coalesce((SELECT jsonb_agg(o.name) FROM storage.objects o WHERE o.bucket_id = 'member-photos' AND o.name LIKE v_user::text || '/%'), '[]'::jsonb));
  END IF;
  v_removed := public.member_erase(v_user, p_operator, v_reason, p_code_at, true);
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'member_deleted', NULL, v_reason);
  RETURN jsonb_build_object('removed', v_removed);
END $f$;

-- Typo and test addresses. The count he saw is typed back: if it has changed since, nothing is deleted. An address on the email list stays on it.
CREATE OR REPLACE FUNCTION public.console_unfinished_erase(p_operator uuid, p_count int, p_confirm text, p_reason text, p_code_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_reason text := public.console_reason(p_reason); v_ids uuid[]; v uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM public.console_code_once(p_operator, p_code_at);
  SELECT array_agg(x.id) INTO v_ids FROM (SELECT u.id FROM auth.users u WHERE u.email_confirmed_at IS NULL AND u.last_sign_in_at IS NULL AND u.created_at < now() - interval '7 days'
    AND NOT public.is_internal_account(u.id) ORDER BY u.id FOR UPDATE) x;
  IF v_ids IS NULL THEN RAISE EXCEPTION 'There are none to delete.'; END IF;
  IF p_count IS DISTINCT FROM cardinality(v_ids) OR upper(trim(coalesce(p_confirm, ''))) <> 'DELETE ' || cardinality(v_ids) THEN
    RAISE EXCEPTION 'Type DELETE % to confirm. Nothing was deleted.', cardinality(v_ids); END IF;
  FOREACH v IN ARRAY v_ids LOOP PERFORM public.member_erase(v, p_operator, v_reason, p_code_at, false); END LOOP;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'unfinished_deleted', NULL, v_reason, jsonb_build_object('n', cardinality(v_ids)));
  RETURN jsonb_build_object('deleted', cardinality(v_ids));
END $f$;

DROP FUNCTION IF EXISTS public.console_member_delete(uuid, text, text, text);

REVOKE ALL ON FUNCTION public.address_hash(text), public.member_week_used(uuid), public.member_trial_grant(), public.member_first_play_grant(uuid), public.pro_roster_row(uuid), public.member_seen(),
  public.member_personal_counts(uuid), public.member_pro_source(uuid), public.console_reason(text), public.console_member_target(uuid, text), public.console_code_once(uuid, timestamptz),
  public.member_erase(uuid, uuid, text, timestamptz, boolean), public.member_account_open() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.member_erase(uuid, uuid, text, timestamptz, boolean), public.address_hash(text) FROM service_role;
GRANT EXECUTE ON FUNCTION public.member_account_open() TO authenticated;
REVOKE ALL ON FUNCTION public.member_support_send(text, text) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.member_support_send(text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.console_people(uuid, text, text, int), public.console_member_page(uuid, text), public.console_member_link(uuid, text), public.console_member_signout(uuid, text, text),
  public.console_member_block(uuid, text, boolean, text), public.console_member_pro_give(uuid, text, date, text, text), public.console_member_email_check(uuid, text, text, text),
  public.console_member_email_done(uuid, uuid, text, text), public.console_member_erase(uuid, text, text, text, timestamptz, boolean),
  public.console_unfinished_erase(uuid, int, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_people(uuid, text, text, int), public.console_member_page(uuid, text), public.console_member_link(uuid, text), public.console_member_signout(uuid, text, text),
  public.console_member_block(uuid, text, boolean, text), public.console_member_pro_give(uuid, text, date, text, text), public.console_member_email_check(uuid, text, text, text),
  public.console_member_email_done(uuid, uuid, text, text), public.console_member_erase(uuid, text, text, text, timestamptz, boolean),
  public.console_unfinished_erase(uuid, int, text, text, timestamptz) TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT count(*) FROM public.address_hash_salt; -- 1.  As anon: SELECT public.console_people(gen_random_uuid(), '', 'all', 0); -- permission denied
-- ROLLBACK: member_trial_grant and member_first_play_grant from 2026_12_17_cta2_ladder.sql; pro_roster_row from 2026_12_14_mkt108_m3_pro_entitlements.sql; member_seen from
--   2026_12_16_ops13b_console_members_list_log.sql; member_personal_counts from 2026_12_17_cta2_invites.sql; console_member_page and console_member_delete from
--   2026_12_17_ops15e_member_requests.sql; the policy member_photos_add_own from 2026_12_17_profile1_photo_storage.sql; then DROP the functions this file adds. Keep member_deletions, address_hash_salt and
--   member_old_addresses: without them a used free week could be claimed again. A deleted account cannot be brought back.
