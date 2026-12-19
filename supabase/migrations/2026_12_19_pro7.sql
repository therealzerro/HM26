-- PRO7-1 (Ledger 12/19 11:00 AM ET; the operator, 10:53 AM): "Pro free for 7 days", a public offer at /pro7.
-- DRAFT: not applied; applying it is the operator's own word. Needs the live files up to 2026_12_19_ops_alerts.sql. Safe to run twice; run it as one transaction.
--   switch `pro7`             the offer. Starts ON (the order): nothing reaches it until the pages are published. Off: no new week starts; a running one finishes.
--   switch `mail_t1`          email T1, "your week ends tomorrow". Starts OFF.
--   member_pro7_claim()       the signed-in person asks for the week. 7 x 24 hours from now, source 'trial', created_by 'pro7'. Once per person, ever, with the launch
--                             week and the first-play week: the one-trial-per-account index, and the kept hash of a deleted or changed address (member_week_used).
--   member_trial_grant()      as it was, and: an account MADE through the offer page gets the PRO7 week at its first look, also when the link was opened another way.
--   pro7_visits               how often the offer page was opened, by day and by which link. No person, no address.
--   T1                        once per person, the day before the week ends, to the week's own account; the same stop list, limits and lock as all list mail.
-- NO TIMER (OPS-01): nothing here starts anything.

CREATE OR REPLACE FUNCTION public.pro7_open() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$ SELECT public.switch_on('pro7') $f$;

-- ── The page opens ──
CREATE TABLE IF NOT EXISTS public.pro7_visits (
  day_et date NOT NULL, src text NOT NULL CHECK (src IN ('pro7', 'ig', 'yt', 'other')), n int NOT NULL DEFAULT 0, PRIMARY KEY (day_et, src));
ALTER TABLE public.pro7_visits ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.pro7_visits FROM PUBLIC, anon, authenticated;
-- Asked by the offer page through site-board: is it on? A visit is counted only while it is.
CREATE OR REPLACE FUNCTION public.pro7_visit(p_src text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_on boolean := public.pro7_open();
BEGIN
  IF v_on THEN
    INSERT INTO public.pro7_visits AS v (day_et, src, n) VALUES ((now() AT TIME ZONE 'America/New_York')::date, CASE WHEN p_src IN ('pro7', 'ig', 'yt') THEN p_src WHEN coalesce(p_src, '') = '' THEN 'pro7' ELSE 'other' END, 1)
      ON CONFLICT (day_et, src) DO UPDATE SET n = v.n + 1;
  END IF;
  RETURN jsonb_build_object('on', v_on);
END $f$;

-- ── The week ──
-- One place that gives it. The rules stand here, not in the callers. Returns the answer the screen says: started | pro | used | ended.
CREATE OR REPLACE FUNCTION public.pro7_give(p_user uuid, p_src text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_note text := 'PRO7 from ' || CASE WHEN p_src IN ('ig', 'yt') THEN p_src ELSE 'pro7' END; e public.pro_entitlements;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('pro7:' || p_user::text, 0));   -- two screens opening at once make one week
  SELECT * INTO e FROM public.pro_entitlements x WHERE x.user_id = p_user AND x.source = 'trial';
  IF e.created_by = 'pro7' AND e.status = 'active' AND e.expires_at > now() AND public.member_pro_source(p_user) = 'trial' THEN RETURN jsonb_build_object('state', 'started', 'ends', e.expires_at); END IF;   -- the link opened again
  -- The launch week may have been given seconds before, by the first look at the app: this person came for the offer, so it becomes the offer's.
  IF e.created_by = 'pro_week' AND e.status = 'active' AND e.starts_at > now() - interval '10 minutes' AND public.pro7_open() AND public.member_pro_source(p_user) = 'trial' THEN
    UPDATE public.pro_entitlements SET created_by = 'pro7', note = v_note, expires_at = starts_at + interval '168 hours' WHERE id = e.id RETURNING * INTO e;
    RETURN jsonb_build_object('state', 'started', 'ends', e.expires_at);
  END IF;
  IF public.is_pro(p_user) THEN RETURN jsonb_build_object('state', 'pro'); END IF;
  IF NOT public.pro7_open() THEN RETURN jsonb_build_object('state', 'ended'); END IF;
  IF e.id IS NOT NULL OR public.member_week_used(p_user) THEN RETURN jsonb_build_object('state', 'used'); END IF;
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
    VALUES (p_user, 'trial', now(), now() + interval '168 hours', 'active', v_note, 'pro7') ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING RETURNING * INTO e;
  IF e.id IS NULL THEN RETURN jsonb_build_object('state', 'used'); END IF;
  RETURN jsonb_build_object('state', 'started', 'ends', e.expires_at);
END $f$;

CREATE OR REPLACE FUNCTION public.member_pro7_claim(p_src text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = me AND u.email_confirmed_at IS NOT NULL) THEN RETURN NULL; END IF;
  PERFORM public.member_roster_pro();   -- a paying subscriber's own Pro comes first
  RETURN public.pro7_give(me, p_src);
END $f$;

-- As in 2026_12_17_console2_members.sql, with the one block for the offer.
CREATE OR REPLACE FUNCTION public.member_trial_grant() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_src text;
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  BEGIN
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = me) THEN RETURN; END IF;   -- operator and test accounts
    IF public.is_pro(me) THEN RETURN; END IF;                                                          -- Facebook, roster, any Pro now
    -- PRO7-1: the account was made through the offer page (the mark is on the sign-up itself).
    IF public.pro7_open() THEN
      SELECT coalesce(u.raw_user_meta_data ->> 'src', '') INTO v_src FROM auth.users u WHERE u.id = me AND u.email_confirmed_at IS NOT NULL AND u.raw_user_meta_data ->> 'offer' = 'pro7';
      IF FOUND THEN PERFORM public.pro7_give(me, v_src); RETURN; END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.pro_week_offer o WHERE o.id = 1 AND now() >= o.starts_at AND now() < o.ends_at) THEN RETURN; END IF;
    IF public.member_week_used(me) THEN RETURN; END IF;
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (me, 'trial', now(),
              ((((now() AT TIME ZONE 'America/New_York')::date + (public.member_ladder() ->> 'trial_days')::int - 1) + time '23:59') AT TIME ZONE 'America/New_York'),   -- day 7, 11:59 PM ET
              'active', 'Pro week (launch offer)', 'pro_week')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;                                         -- once per account, ever
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;

-- As live, with one more word while the week is the offer's: the app shows the days left for that one.
CREATE OR REPLACE FUNCTION public.member_pro_week() RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS (SELECT e.expires_at, e.status, e.created_by FROM public.pro_entitlements e WHERE e.user_id = auth.uid() AND e.source = 'trial'),
  other AS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = auth.uid() AND e.source NOT IN ('trial', 'operator_preview')
              AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()))
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM t) THEN NULL
    WHEN EXISTS (SELECT 1 FROM t WHERE t.status = 'active' AND t.expires_at > now()) AND NOT EXISTS (SELECT 1 FROM other)
      THEN (SELECT CASE WHEN t.created_by = 'pro7' THEN json_build_object('until', t.expires_at, 'offer', 'pro7') ELSE json_build_object('until', t.expires_at) END FROM t)
    WHEN EXISTS (SELECT 1 FROM t WHERE t.expires_at <= now()) AND NOT public.is_pro(auth.uid())
      THEN json_build_object('ended', (SELECT t.expires_at FROM t))
    ELSE NULL END;
$f$;

-- ── The console's PRO7 row ── Operator and test accounts are left out. "Became paying" = a paying Pro begun after the week did.
CREATE OR REPLACE FUNCTION public.pro7_rows() RETURNS TABLE (user_id uuid, src text, starts_at timestamptz, expires_at timestamptz, status text, paid_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT e.user_id, coalesce(substring(e.note FROM '^PRO7 from (pro7|ig|yt)\M'), 'pro7'), e.starts_at, e.expires_at, e.status,
         (SELECT min(p.created_at) FROM public.pro_entitlements p WHERE p.user_id = e.user_id AND public.ops_paying(p.source) AND p.created_at >= e.created_at)
    FROM public.pro_entitlements e WHERE e.source = 'trial' AND e.created_by = 'pro7' AND NOT public.is_internal_account(e.user_id);
$f$;
CREATE OR REPLACE FUNCTION public.console_pro7(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (WITH r AS (SELECT x.*, (x.status = 'active' AND x.expires_at > now()) AS live FROM public.pro7_rows() x), s AS (SELECT unnest(ARRAY['pro7', 'ig', 'yt', 'other']) AS src)
    SELECT jsonb_build_object('on', public.pro7_open(),
      'visits', (SELECT coalesce(sum(v.n), 0) FROM public.pro7_visits v), 'started', (SELECT count(*) FROM r), 'active', (SELECT count(*) FROM r WHERE r.live AND r.paid_at IS NULL),
      'ended', (SELECT count(*) FROM r WHERE NOT r.live AND r.paid_at IS NULL), 'paying', (SELECT count(*) FROM r WHERE r.paid_at IS NOT NULL),
      'by_link', (SELECT jsonb_agg(jsonb_build_object('src', s.src, 'visits', (SELECT coalesce(sum(v.n), 0) FROM public.pro7_visits v WHERE v.src = s.src),
        'started', (SELECT count(*) FROM r WHERE r.src = s.src), 'paying', (SELECT count(*) FROM r WHERE r.src = s.src AND r.paid_at IS NOT NULL)) ORDER BY array_position(ARRAY['pro7', 'ig', 'yt', 'other'], s.src)) FROM s)));
END $f$;

-- ── T1 ── the day before the week ends (Eastern), to the week's own account, once ever.
CREATE UNIQUE INDEX IF NOT EXISTS list_mail_sends_t1_once ON public.list_mail_sends (account_id) WHERE mail_id = 'T1' AND account_id IS NOT NULL AND status IN ('claimed', 'sent');
CREATE OR REPLACE FUNCTION public.list_mail_t1_people(p_day date) RETURNS TABLE (who uuid, email text, hash text, ends_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT u.id, lower(trim(u.email)), public.address_hash(u.email), e.expires_at FROM public.pro_entitlements e JOIN auth.users u ON u.id = e.user_id
   WHERE e.source = 'trial' AND e.created_by = 'pro7' AND e.status = 'active' AND e.expires_at > now() AND (e.expires_at AT TIME ZONE 'America/New_York')::date = p_day + 1
     AND public.member_pro_source(u.id) = 'trial'   -- already paying, or given Pro: nothing to keep
     AND NOT public.is_internal_account(u.id) AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND coalesce(u.banned_until <= now(), true)
     AND lower(trim(u.email)) ~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$' AND public.address_hash(u.email) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.list_mail_stops x WHERE x.email_hash = public.address_hash(u.email))
     AND NOT EXISTS (SELECT 1 FROM public.web_leads l WHERE lower(trim(l.email)) = lower(trim(u.email)) AND l.unsubscribed_at IS NOT NULL)
     AND NOT EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.mail_id = 'T1' AND s.status IN ('claimed', 'sent') AND (s.account_id = u.id OR s.addr_hash = public.address_hash(u.email)))
   ORDER BY e.expires_at, u.id;
$f$;
--   ok:<send> | off | early (before 8 AM ET) | not_today | no | cap | two
CREATE OR REPLACE FUNCTION public.list_mail_t1_claim(p_who uuid, p_day date) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_now timestamp := now() AT TIME ZONE 'America/New_York'; v_hash text; v_email text; v_id bigint;
BEGIN
  IF p_day IS DISTINCT FROM v_now::date THEN RETURN 'not_today'; END IF;
  IF v_now::time < time '08:00' THEN RETURN 'early'; END IF;
  IF NOT public.switch_on('list_mail') OR NOT public.switch_on('mail_t1') THEN RETURN 'off'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  SELECT p.hash, p.email INTO v_hash, v_email FROM public.list_mail_t1_people(p_day) p WHERE p.who = p_who;
  IF v_hash IS NULL THEN RETURN 'no'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = p_day AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO public.list_mail_sends (account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (p_who, v_hash, 'T1', p_day, 'workflow', 'refused'); RETURN 'cap';
  END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s LEFT JOIN public.web_leads l ON l.id = s.lead_id
       WHERE (s.addr_hash = v_hash OR lower(trim(l.email)) = v_email) AND s.day_et = p_day AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  INSERT INTO public.list_mail_sends (account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (p_who, v_hash, 'T1', p_day, 'workflow', 'claimed') RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $f$;

-- ── The two switches ──
ALTER TABLE public.operator_switches DROP CONSTRAINT IF EXISTS operator_switches_key_check;
ALTER TABLE public.operator_switches ADD CONSTRAINT operator_switches_key_check CHECK (key IN ('pro7', 'fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1', 'mail_t1', 'import_write'));
INSERT INTO public.operator_switches (key, is_on) VALUES ('pro7', true), ('mail_t1', false) ON CONFLICT (key) DO NOTHING;

-- ── A few words in functions that are already live ── read as they stand, one phrase changed, put back. If a phrase is not there exactly once, the whole file changes nothing.
DO $patch$
DECLARE r record; v_def text; v_at oid;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.console_switches(uuid)', $a$ARRAY['fb_site_link', 'join_link'$a$, $b$ARRAY['pro7', 'fb_site_link', 'join_link'$b$),
    ('public.console_switches(uuid)', $a$'mail_g1', 'import_write'$a$, $b$'mail_g1', 'mail_t1', 'import_write'$b$),
    ('public.console_switches(uuid)', $a$'R1', 'R2', 'G1'$a$, $b$'R1', 'R2', 'G1', 'T1'$b$),
    -- "New paying Pro" says when a PRO7 week came before it
    ('public.ops_alert_on_pro()', $a$'how', left(NEW.note, 60),$a$,
      $b$'how', left(NEW.note, 60), 'offer', (SELECT 'pro7' FROM public.pro_entitlements t WHERE t.user_id = NEW.user_id AND t.source = 'trial' AND t.created_by = 'pro7'),$b$),
    ('public.ops_alert_digest(date)', $a$'claims', (SELECT count(*)$a$,
      $b$'pro7', (SELECT jsonb_build_object('started', count(*) FILTER (WHERE r.starts_at >= w.a AND r.starts_at < w.b), 'ended', count(*) FILTER (WHERE r.paid_at IS NULL AND r.expires_at >= w.a AND r.expires_at < least(w.b, now())),
        'paying', count(*) FILTER (WHERE r.paid_at >= w.a AND r.paid_at < w.b)) FROM w LEFT JOIN public.pro7_rows() r ON true),
    'claims', (SELECT count(*)$b$)) t(fn, was, now_) LOOP
    v_at := to_regprocedure(r.fn); IF v_at IS NULL THEN RAISE EXCEPTION 'PRO7-1: % is not here. Nothing was changed.', r.fn; END IF;
    v_def := pg_get_functiondef(v_at);
    IF position(r.now_ IN v_def) > 0 THEN CONTINUE; END IF;   -- applied before
    IF (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 THEN RAISE EXCEPTION 'PRO7-1: % does not read as expected. Nothing was changed.', r.fn; END IF;
    EXECUTE replace(v_def, r.was, r.now_);
  END LOOP;
END $patch$;

REVOKE ALL ON FUNCTION public.pro7_open(), public.pro7_visit(text), public.pro7_give(uuid, text), public.member_pro7_claim(text), public.pro7_rows(), public.console_pro7(uuid),
  public.list_mail_t1_people(date), public.list_mail_t1_claim(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_pro7_claim(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pro7_open(), public.pro7_visit(text), public.console_pro7(uuid), public.list_mail_t1_people(date), public.list_mail_t1_claim(uuid, date), public.ops_roster_days() TO service_role;
DO $g$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_build') THEN GRANT EXECUTE ON FUNCTION public.pro7_open() TO site_build; END IF; END $g$;   -- the site's build: where /ig and /yt lead
NOTIFY pgrst, 'reload schema';
-- CHECK AFTER APPLYING (read-only): SELECT key, is_on FROM public.operator_switches WHERE key IN ('pro7', 'mail_t1'); -- t, f   SELECT count(*) FROM public.pro7_rows(); -- 0
--   SELECT has_function_privilege('anon', 'public.member_pro7_claim(text)', 'EXECUTE'); -- f
-- ROLLBACK: turn `pro7` off first; that alone stops new weeks. member_trial_grant from 2026_12_17_console2_members.sql, member_pro_week from 2026_12_17_pro_week_1.sql. Weeks already given stay.
