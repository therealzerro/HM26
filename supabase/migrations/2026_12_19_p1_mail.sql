-- OPEN-TIMES-1 section 4 (Ledger 12/19 5:25 AM ET): P1, today's three boards by email to the Pro members who turned it on.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_19_open_times.sql and 2026_12_19_open_times_mail.sql first.
-- Then the functions list-mail and console-pro; lead-unsubscribe stays as it is. THE SWITCH mail_p1 STARTS OFF. Safe to run twice; run it as one transaction.
--   member_mail_optins        one row per member who turned it on: the sentence they agreed to, when, and when it stopped. No address. Goes with the account.
--   member_p1 / member_p1_set the switch on the Pro profile. Turning it on needs Pro and the sentence of today; turning it off never needs anything.
--   A stop of ANY list email turns P1 off too (a trigger on the stop list). Turning it on again in the profile is a new consent; it lifts nothing else.
--   list_mail_p1_arm          the end of a Daily Workflow: today's three boards are stored, the switch is on. The wait is list_mail_teasers' own.
--   list_mail_p1_data         today's 18 with their scores, and nothing before all three boards are open to Pro (board_opens_at).
--   list_mail_p1_claim        asked for each member at the moment of sending: once a day, still Pro, still on, both switches, the 200 a day, two a day.
--   list_mail_claim           as before, and while P1 is still going it keeps P1's places under the 200 free: P1 goes before L1.
-- NO TIMER (OPS-01): nothing in the database starts anything.

CREATE TABLE IF NOT EXISTS public.member_mail_optins (
  user_id         uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  mail_id         text NOT NULL DEFAULT 'P1' CHECK (mail_id = 'P1'),
  consent_version text NOT NULL,
  consent_at      timestamptz NOT NULL DEFAULT now(),
  stopped_at      timestamptz,
  PRIMARY KEY (user_id, mail_id)
);
ALTER TABLE public.member_mail_optins ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.member_mail_optins FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_mail_optins TO service_role;

CREATE OR REPLACE FUNCTION public.member_p1() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('pro', public.is_pro(), 'on', EXISTS (SELECT 1 FROM public.member_mail_optins o WHERE o.user_id = auth.uid() AND o.mail_id = 'P1' AND o.stopped_at IS NULL)) WHERE auth.uid() IS NOT NULL;
$f$;
CREATE OR REPLACE FUNCTION public.member_p1_set(p_on boolean, p_consent text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL OR p_on IS NULL THEN RAISE EXCEPTION 'sign in first'; END IF;
  IF NOT p_on THEN UPDATE public.member_mail_optins o SET stopped_at = now() WHERE o.user_id = me AND o.mail_id = 'P1' AND o.stopped_at IS NULL; RETURN public.member_p1(); END IF;
  IF NOT public.is_pro() THEN RAISE EXCEPTION 'pro only'; END IF;
  IF p_consent IS DISTINCT FROM 'p1-2026-12-19a' THEN RAISE EXCEPTION 'consent'; END IF;   -- the sentence of constants/p1Mail.ts; a new sentence is a new version here
  INSERT INTO public.member_mail_optins AS o (user_id, mail_id, consent_version) VALUES (me, 'P1', p_consent)
    ON CONFLICT (user_id, mail_id) DO UPDATE SET consent_version = excluded.consent_version, consent_at = now(), stopped_at = NULL WHERE o.stopped_at IS NOT NULL OR o.consent_version <> excluded.consent_version;
  RETURN public.member_p1();
END $f$;
REVOKE ALL ON FUNCTION public.member_p1(), public.member_p1_set(boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_p1(), public.member_p1_set(boolean, text) TO authenticated, service_role;

-- "No more email will be sent to this address" is said on every stop page, so a stop of any list email is a stop of this one. BEFORE INSERT also runs when the
-- address is on the stop list already.
CREATE OR REPLACE FUNCTION public.member_mail_stopped() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  UPDATE public.member_mail_optins o SET stopped_at = now() FROM auth.users u WHERE u.id = o.user_id AND o.stopped_at IS NULL AND public.address_hash(u.email) = NEW.email_hash;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.member_mail_stopped() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS list_mail_stops_members ON public.list_mail_stops;
CREATE TRIGGER list_mail_stops_members BEFORE INSERT ON public.list_mail_stops FOR EACH ROW EXECUTE FUNCTION public.member_mail_stopped();

-- ── The wait: the teaser's own table and clock, now one row a day for each of the two ──
ALTER TABLE public.list_mail_teasers ADD COLUMN IF NOT EXISTS mail text NOT NULL DEFAULT 'L1' CHECK (mail IN ('L1', 'P1'));
DO $d$ BEGIN
  IF (SELECT array_length(c.conkey, 1) FROM pg_constraint c WHERE c.conrelid = 'public.list_mail_teasers'::regclass AND c.contype = 'p') = 1 THEN
    ALTER TABLE public.list_mail_teasers DROP CONSTRAINT list_mail_teasers_pkey; ALTER TABLE public.list_mail_teasers ADD PRIMARY KEY (day_et, mail); END IF;
END $d$;
CREATE OR REPLACE FUNCTION public.list_mail_teaser_view() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('state', t.state, 'due_at', t.due_at, 'sent_at', t.sent_at, 'again', t.state = 'waiting' AND t.fails > 0, 'partly', t.partly, 'why', t.why)
    FROM public.list_mail_teasers t WHERE t.day_et = (now() AT TIME ZONE 'America/New_York')::date AND t.mail = 'L1';
$f$;
-- One quiet wait at a time, whichever of the two.
CREATE OR REPLACE FUNCTION public.list_mail_teaser_lost() RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  UPDATE public.list_mail_teasers t SET beat_at = now() WHERE t.ticket = (
    SELECT x.ticket FROM public.list_mail_teasers x WHERE x.day_et = (now() AT TIME ZONE 'America/New_York')::date AND x.beat_at < now() - interval '3 minutes'
       AND (x.state = 'waiting' OR (x.state = 'sending' AND x.taken_at < now() - interval '6 minutes')) ORDER BY x.due_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING t.ticket;
$f$;

-- Today's three boards as Pro sees them, with scores and measures. NULL before all three are open to Pro, and unless all three are whole.
CREATE OR REPLACE FUNCTION public.list_mail_p1_open(p_day date) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT greatest(public.board_opens_at(p_day, 'allday', 'pro'), public.board_opens_at(p_day, 'midday', 'pro'), public.board_opens_at(p_day, 'evening', 'pro'));
$f$;
CREATE OR REPLACE FUNCTION public.list_mail_p1_ready(p_day date) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_typeof(t.j -> 'cover') = 'array' AND jsonb_typeof(t.j -> 'midday') = 'array' AND jsonb_typeof(t.j -> 'evening') = 'array' FROM (SELECT public.list_mail_tiles(p_day) AS j) t;
$f$;
CREATE OR REPLACE FUNCTION public.list_mail_p1_data(p_day date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE j jsonb;
BEGIN
  IF p_day IS DISTINCT FROM (now() AT TIME ZONE 'America/New_York')::date OR now() < coalesce(public.list_mail_p1_open(p_day), 'infinity'::timestamptz) THEN RETURN NULL; END IF;
  IF public.list_mail_p1_ready(p_day) IS NOT TRUE THEN RETURN NULL; END IF;
  j := public.list_mail_tiles(p_day);
  RETURN jsonb_build_object('allday', j -> 'cover', 'midday', j -> 'midday', 'evening', j -> 'evening');   -- 'cover' = the All-Day board as stored; 'allday' there waits for Free's time
END $f$;

-- Who gets it: turned on, not stopped, Pro NOW, a confirmed and open account, not the operator's or a test one. When Pro ends this ends; the row stays, so Pro coming back brings it back.
CREATE OR REPLACE FUNCTION public.list_mail_p1_people(p_day date) RETURNS TABLE (who uuid, email text, hash text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT u.id, lower(trim(u.email)), public.address_hash(u.email) FROM public.member_mail_optins o JOIN auth.users u ON u.id = o.user_id
   WHERE o.mail_id = 'P1' AND o.stopped_at IS NULL AND public.is_pro(u.id) AND NOT public.is_internal_account(u.id)
     AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND coalesce(u.banned_until <= now(), true)
     AND lower(trim(u.email)) ~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$' AND public.address_hash(u.email) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.account_id = u.id AND s.day_et = p_day AND s.mail_id = 'P1' AND s.status IN ('claimed', 'sent'))
   ORDER BY o.consent_at, u.id;
$f$;

ALTER TABLE public.list_mail_sends DROP CONSTRAINT IF EXISTS list_mail_sends_trigger_check;
ALTER TABLE public.list_mail_sends ADD CONSTRAINT list_mail_sends_trigger_check CHECK (trigger IN ('pro_post', 'allday_post', 'evening_import', 'sunday_import', 'test', 'press', 'workflow'));
CREATE UNIQUE INDEX IF NOT EXISTS list_mail_sends_p1_once ON public.list_mail_sends (account_id, day_et) WHERE mail_id = 'P1' AND account_id IS NOT NULL AND status IN ('claimed', 'sent');

--   ok:<send> | off | early | not_today | no (not Pro now, turned off, or has it today) | cap | two
CREATE OR REPLACE FUNCTION public.list_mail_p1_claim(p_who uuid, p_day date) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_hash text; v_email text; v_id bigint;
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  IF now() < coalesce(public.list_mail_p1_open(v_today), 'infinity'::timestamptz) THEN RETURN 'early'; END IF;
  IF NOT public.switch_on('list_mail') OR NOT public.switch_on('mail_p1') THEN RETURN 'off'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  SELECT p.hash, p.email INTO v_hash, v_email FROM public.list_mail_p1_people(v_today) p WHERE p.who = p_who;
  IF v_hash IS NULL THEN RETURN 'no'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO public.list_mail_sends (account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (p_who, v_hash, 'P1', v_today, 'workflow', 'refused'); RETURN 'cap';
  END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s LEFT JOIN public.web_leads l ON l.id = s.lead_id
       WHERE (s.addr_hash = v_hash OR lower(trim(l.email)) = v_email) AND s.day_et = v_today AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  INSERT INTO public.list_mail_sends (account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (p_who, v_hash, 'P1', v_today, 'workflow', 'claimed') RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $f$;

-- The places P1 still needs today. Nothing once it has gone or been given up, so L1 is never held back for longer than P1's own hour.
CREATE OR REPLACE FUNCTION public.list_mail_p1_keep() RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE WHEN public.switch_on('list_mail') AND public.switch_on('mail_p1') AND EXISTS (SELECT 1 FROM public.list_mail_teasers t WHERE t.mail = 'P1' AND t.state IN ('waiting', 'sending')
                  AND t.day_et = (now() AT TIME ZONE 'America/New_York')::date AND now() <= t.due_at + interval '1 hour')
              THEN (SELECT count(*)::int FROM public.list_mail_p1_people((now() AT TIME ZONE 'America/New_York')::date)) ELSE 0 END;
$f$;
CREATE OR REPLACE FUNCTION public.list_mail_claim(p_lead bigint, p_mail text, p_day date, p_trigger text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_id bigint; v_test boolean := p_trigger = 'test';
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  IF v_test IS DISTINCT FROM (p_lead IS NULL) THEN RETURN 'stopped'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  IF NOT v_test AND NOT EXISTS (SELECT 1 FROM web_leads l WHERE l.id = p_lead AND l.unsubscribed_at IS NULL) THEN RETURN 'stopped'; END IF;
  IF (SELECT count(*) FROM list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 - (CASE WHEN v_test THEN 0 ELSE public.list_mail_p1_keep() END) THEN
    INSERT INTO list_mail_sends (lead_id, mail_id, day_et, trigger, status) VALUES (p_lead, p_mail, v_today, p_trigger, 'refused');
    RETURN 'cap';
  END IF;
  IF NOT v_test THEN
    IF EXISTS (SELECT 1 FROM list_mail_sends s WHERE s.lead_id = p_lead AND s.day_et = v_today AND s.mail_id = p_mail AND s.status IN ('claimed', 'sent')) THEN RETURN 'dup'; END IF;
    -- P1 went to the member's account, not to a list row: it is counted by its address.
    IF (SELECT count(*) FROM list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent')
          AND (s.lead_id = p_lead OR (s.mail_id = 'P1' AND s.addr_hash = (SELECT public.address_hash(l.email) FROM web_leads l WHERE l.id = p_lead)))) >= 2 THEN RETURN 'two'; END IF;
  END IF;
  INSERT INTO list_mail_sends (lead_id, mail_id, day_et, trigger, status) VALUES (p_lead, p_mail, v_today, p_trigger, CASE WHEN v_test THEN 'test' ELSE 'claimed' END) RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $$;

-- The stop link of one email, now also P1's.
CREATE OR REPLACE FUNCTION public.press_mail_stop(p_send bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_hash text;
BEGIN
  SELECT s.addr_hash INTO v_hash FROM public.list_mail_sends s WHERE s.id = p_send AND s.trigger IN ('press', 'workflow');
  IF v_hash IS NULL THEN RETURN 'none'; END IF;
  INSERT INTO public.list_mail_stops (email_hash) VALUES (v_hash) ON CONFLICT DO NOTHING;
  UPDATE public.web_leads l SET unsubscribed_at = coalesce(l.unsubscribed_at, now()) WHERE public.address_hash(l.email) = v_hash;
  -- the account the email went to, also when its address has changed since
  UPDATE public.member_mail_optins o SET stopped_at = now() FROM public.list_mail_sends s WHERE s.id = p_send AND s.mail_id = 'P1' AND o.user_id = s.account_id AND o.stopped_at IS NULL;
  RETURN 'done';
END $f$;

-- The end of a Daily Workflow. `why`: off (the switch), boards (not all three are stored). A second workflow of the day changes nothing: the boards are read when it is sent.
CREATE OR REPLACE FUNCTION public.list_mail_p1_arm() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_due timestamptz; v_new uuid;
BEGIN
  IF NOT public.switch_on('list_mail') OR NOT public.switch_on('mail_p1') THEN RETURN jsonb_build_object('ticket', NULL, 'why', 'off'); END IF;
  IF public.list_mail_p1_ready(v_day) IS NOT TRUE THEN RETURN jsonb_build_object('ticket', NULL, 'why', 'boards'); END IF;
  v_due := greatest(now(), public.list_mail_p1_open(v_day));
  INSERT INTO public.list_mail_teasers (day_et, mail, due_at, next_at) VALUES (v_day, 'P1', v_due, v_due) ON CONFLICT DO NOTHING RETURNING ticket INTO v_new;
  RETURN jsonb_build_object('ticket', v_new, 'due_at', (SELECT t.due_at FROM public.list_mail_teasers t WHERE t.day_et = v_day AND t.mail = 'P1'));
END $f$;

-- As in 2026_12_19_l1_delay.sql, with two lines more: a send says which email it is, and P1 waits while boards are being made.
CREATE OR REPLACE FUNCTION public.list_mail_teaser_tick(p_ticket uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE t public.list_mail_teasers%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.list_mail_teasers x WHERE x.ticket = p_ticket FOR UPDATE;
  IF NOT FOUND OR t.state IN ('sent', 'none', 'failed') THEN RETURN jsonb_build_object('do', 'stop'); END IF;
  IF t.state = 'sending' THEN
    IF t.taken_at > now() - interval '6 minutes' THEN RETURN jsonb_build_object('do', 'stop'); END IF;   -- somebody is sending it
    IF t.fails >= 1 THEN UPDATE public.list_mail_teasers SET state = CASE WHEN sent_at IS NULL THEN 'failed' ELSE 'sent' END, partly = sent_at IS NOT NULL, fails = 2, why = 'lost' WHERE ticket = p_ticket; RETURN jsonb_build_object('do', 'stop'); END IF;
    UPDATE public.list_mail_teasers SET fails = 1 WHERE ticket = p_ticket;                                -- it broke off: this is the one more try
  END IF;
  IF t.day_et <> (now() AT TIME ZONE 'America/New_York')::date OR now() > t.due_at + interval '1 hour' THEN
    UPDATE public.list_mail_teasers SET state = CASE WHEN sent_at IS NULL THEN 'failed' ELSE 'sent' END, partly = sent_at IS NOT NULL, why = 'late' WHERE ticket = p_ticket; RETURN jsonb_build_object('do', 'stop');
  END IF;
  IF t.state = 'waiting' AND now() < t.next_at THEN
    UPDATE public.list_mail_teasers SET beat_at = now() WHERE ticket = p_ticket;
    RETURN jsonb_build_object('do', 'wait', 'seconds', ceil(extract(epoch FROM t.next_at - now())));
  END IF;
  IF t.mail = 'P1' AND (public.workflow_open() IS NOT NULL OR public.list_mail_p1_ready(t.day_et) IS NOT TRUE) THEN
    UPDATE public.list_mail_teasers SET beat_at = now() WHERE ticket = p_ticket; RETURN jsonb_build_object('do', 'wait', 'seconds', 30);   -- the boards are being made again
  END IF;
  UPDATE public.list_mail_teasers SET state = 'sending', taken_at = now(), beat_at = now() WHERE ticket = p_ticket;
  RETURN jsonb_build_object('do', 'send', 'day', t.day_et, 'mail', t.mail);
END $f$;

-- ── The switch, off ── (mail_g1 is Gift Pro's; naming it here lets the two files be applied in either order)
ALTER TABLE public.operator_switches DROP CONSTRAINT IF EXISTS operator_switches_key_check;
ALTER TABLE public.operator_switches ADD CONSTRAINT operator_switches_key_check CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1', 'import_write'));
INSERT INTO public.operator_switches (key) VALUES ('mail_p1') ON CONFLICT (key) DO NOTHING;
-- One word in two functions that are live: read as they stand, one phrase changed, put back. If a phrase is not there exactly once, the whole file changes nothing.
DO $patch$
DECLARE r record; v_def text; v_at oid;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.member_personal_counts(uuid)', $a$'member_roster_pin'$a$, $b$'member_roster_pin', 'member_mail_optins'$b$),   -- the member page and the delete
    ('public.console_switches(uuid)',       $a$'mail_l1', 'mail_f1'$a$, $b$'mail_p1', 'mail_l1', 'mail_f1'$b$),
    ('public.console_switches(uuid)',       $a$'R1', 'R2'$a$, $b$'P1', 'R1', 'R2'$b$)) t(fn, was, now_) LOOP
    v_at := to_regprocedure(r.fn); IF v_at IS NULL THEN RAISE EXCEPTION 'P1: % is not here. Nothing was changed.', r.fn; END IF;
    v_def := pg_get_functiondef(v_at);
    IF position(r.now_ IN v_def) > 0 THEN CONTINUE; END IF;   -- applied before
    IF (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 THEN RAISE EXCEPTION 'P1: % does not read as expected. Nothing was changed.', r.fn; END IF;
    EXECUTE replace(v_def, r.was, r.now_);
  END LOOP;
END $patch$;

REVOKE ALL ON FUNCTION public.list_mail_teaser_view(), public.list_mail_teaser_lost(), public.list_mail_teaser_tick(uuid), public.list_mail_p1_open(date), public.list_mail_p1_ready(date), public.list_mail_p1_data(date),
  public.list_mail_p1_people(date), public.list_mail_p1_claim(uuid, date), public.list_mail_p1_keep(), public.list_mail_p1_arm(), public.list_mail_claim(bigint, text, date, text), public.press_mail_stop(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_mail_teaser_view(), public.list_mail_teaser_lost(), public.list_mail_teaser_tick(uuid), public.list_mail_p1_open(date), public.list_mail_p1_ready(date), public.list_mail_p1_data(date),
  public.list_mail_p1_people(date), public.list_mail_p1_claim(uuid, date), public.list_mail_p1_keep(), public.list_mail_p1_arm(), public.list_mail_claim(bigint, text, date, text), public.press_mail_stop(bigint) TO service_role;
NOTIFY pgrst, 'reload schema';
-- CHECK AFTER APPLYING (read-only): SELECT is_on FROM public.operator_switches WHERE key = 'mail_p1'; -- f   SELECT count(*) FROM public.member_mail_optins; -- 0
-- ROLLBACK: turn mail_p1 off; nothing is armed or sent then. DROP TRIGGER list_mail_stops_members ON public.list_mail_stops only together with the table member_mail_optins.
