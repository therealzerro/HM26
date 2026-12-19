-- OPS-ALERTS-1 (Ledger 12/19 9:10 AM ET, the operator's word 9:01 AM): emails to the OPERATOR about member events and trouble. DRAFT: applying it is his own word.
-- Then the functions list-mail, site-board, reel-gate and console-pro, then the console. Until this is applied those functions find nothing and send nothing.
--   ops_alert_kinds   one switch a kind, all on.            ops_alert_queue   one row an event; its key makes a repeat impossible. Ids only: no address, no name.
--   ops_alert_mails   one row an email (the 30 a day).      ops_alert_clock   when the checks last ran, and who is sending.
-- Event alerts need no clock: a visitor's page call, or the end of a run, asks ops_alerts_due().
-- ONE SCHEDULED CHECK, the only exception to OPS-01 (no scheduled jobs), for alerts alone: the job ops-alerts, every ten minutes (pg_cron, free). It reads, writes the alert queue and wakes the sender.
--   It never runs the engine, a slate, a reel run or any send to members. Its own switch is in the console's Alerts card (by_clock); off, the job does nothing.
-- An event is written by a trigger inside its own transaction, and a failure here is swallowed: an alert never stands between a person and their account.

CREATE TABLE IF NOT EXISTS public.ops_alert_kinds (
  kind text PRIMARY KEY, nth int NOT NULL, trouble boolean NOT NULL DEFAULT false, is_on boolean NOT NULL DEFAULT true, changed_at timestamptz, since timestamptz NOT NULL DEFAULT now());
INSERT INTO public.ops_alert_kinds (kind, nth, trouble) VALUES ('member', 1, false), ('lead', 2, false), ('pro', 3, false), ('pro_end', 4, false), ('gift', 5, false),
  ('reels', 6, true), ('boards', 7, true), ('mail_failed', 8, true), ('mail_cap', 9, true), ('opening', 10, true), ('digest', 11, false) ON CONFLICT (kind) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.ops_alert_mails (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, day_et date NOT NULL, kind text NOT NULL, n int NOT NULL, test boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'taken' CHECK (state IN ('taken', 'sent', 'failed')), at timestamptz NOT NULL DEFAULT now(), provider_id text);
CREATE TABLE IF NOT EXISTS public.ops_alert_queue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL REFERENCES public.ops_alert_kinds (kind), key text NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users (id) ON DELETE CASCADE, lead_id bigint REFERENCES public.web_leads (id) ON DELETE CASCADE,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb, at timestamptz NOT NULL DEFAULT now(), ready_at timestamptz NOT NULL DEFAULT now(), tries int NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'mailed', 'digest', 'off', 'failed')), mail_id bigint REFERENCES public.ops_alert_mails (id));
CREATE INDEX IF NOT EXISTS ops_alert_queue_waiting ON public.ops_alert_queue (kind, at) WHERE state = 'waiting';
CREATE TABLE IF NOT EXISTS public.ops_alert_clock (one boolean PRIMARY KEY DEFAULT true CHECK (one), looked_at timestamptz NOT NULL DEFAULT '-infinity', ticket uuid, busy_until timestamptz NOT NULL DEFAULT '-infinity', by_clock boolean NOT NULL DEFAULT true);
INSERT INTO public.ops_alert_clock DEFAULT VALUES ON CONFLICT DO NOTHING;
ALTER TABLE public.ops_alert_kinds ENABLE ROW LEVEL SECURITY; ALTER TABLE public.ops_alert_mails ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes any of them
ALTER TABLE public.ops_alert_queue ENABLE ROW LEVEL SECURITY; ALTER TABLE public.ops_alert_clock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ops_alert_kinds, public.ops_alert_mails, public.ops_alert_queue, public.ops_alert_clock FROM PUBLIC, anon, authenticated;

-- One event, once. Never raises. p_wait: a new account gets 90 seconds to choose its state before the email is written.
CREATE OR REPLACE FUNCTION public.ops_alert_put(p_kind text, p_key text, p_user uuid, p_lead bigint, p_detail jsonb, p_wait interval DEFAULT '0') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF p_user IS NOT NULL AND public.is_internal_account(p_user) THEN RETURN; END IF;
  INSERT INTO public.ops_alert_queue (kind, key, user_id, lead_id, detail, ready_at, state)
    SELECT p_kind, p_key, p_user, p_lead, coalesce(p_detail, '{}'::jsonb), now() + p_wait, CASE WHEN k.is_on THEN 'waiting' ELSE 'off' END FROM public.ops_alert_kinds k WHERE k.kind = p_kind
    ON CONFLICT (key) DO NOTHING;
EXCEPTION WHEN OTHERS THEN NULL;
END $f$;

-- Paying = Facebook, a web pass, an app store or crypto. Not a trial, an invite month, a gift, days by hand or the operator's preview.
CREATE OR REPLACE FUNCTION public.ops_paying(p_source text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$ SELECT p_source IN ('facebook', 'pass', 'iap', 'crypto') $f$;

CREATE OR REPLACE FUNCTION public.ops_alert_on_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.email_confirmed_at IS NULL) THEN PERFORM public.ops_alert_put('member', 'member:' || NEW.id, NEW.id, NULL, NULL, '90 seconds'); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;
CREATE OR REPLACE FUNCTION public.ops_alert_on_lead() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN PERFORM public.ops_alert_put('lead', 'lead:' || NEW.id, NULL, NEW.id, NULL, '90 seconds'); RETURN NULL; EXCEPTION WHEN OTHERS THEN RETURN NULL; END $f$;
-- The four ways to paying Pro all add ONE row here; a later roster upload only touches it. The end: an end date set (dropped from the roster), or ended by hand. An end that simply
-- arrives is found by ops_alerts_look() under the same key, so a drop that was told is not told again when its date comes.
CREATE OR REPLACE FUNCTION public.ops_alert_on_pro() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF NOT public.ops_paying(NEW.source) THEN RETURN NULL; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'active' THEN PERFORM public.ops_alert_put('pro', 'pro:' || NEW.id, NEW.user_id, NULL, jsonb_build_object('source', NEW.source, 'how', left(NEW.note, 60),
      'back', EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = NEW.user_id AND e.id <> NEW.id AND public.ops_paying(e.source)))); END IF;
  ELSIF OLD.status = 'active' AND NEW.status = 'revoked' THEN
    PERFORM public.ops_alert_put('pro_end', 'end:' || NEW.id || ':' || coalesce(OLD.expires_at::date::text, 'hand'), NEW.user_id, NULL, jsonb_build_object('source', NEW.source, 'how', 'hand', 'since', NEW.starts_at, 'ends', now()));
  ELSIF NEW.source = 'facebook' AND OLD.expires_at IS NULL AND NEW.expires_at IS NOT NULL THEN
    PERFORM public.ops_alert_put('pro_end', 'end:' || NEW.id || ':' || NEW.expires_at::date, NEW.user_id, NULL, jsonb_build_object('source', NEW.source, 'how', 'roster', 'since', NEW.starts_at, 'ends', NEW.expires_at));
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;
CREATE OR REPLACE FUNCTION public.ops_alert_on_gift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF OLD.claimed_at IS NULL AND NEW.claimed_at IS NOT NULL THEN PERFORM public.ops_alert_put('gift', 'gift:' || NEW.id, NEW.user_id, NULL, jsonb_build_object('gift', NEW.id, 'days', NEW.days)); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;
CREATE OR REPLACE FUNCTION public.ops_alert_on_run() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL AND NEW.ok IS NOT TRUE THEN
    IF TG_TABLE_NAME = 'reel_runs' THEN PERFORM public.ops_alert_put('reels', 'reels:' || NEW.id, NULL, NULL, jsonb_build_object('why', 'failed', 'day', NEW.day_et, 'stage', to_jsonb(NEW) ->> 'stage', 'said', right(to_jsonb(NEW) ->> 'said', 240)));
    ELSE PERFORM public.ops_alert_put('boards', 'workflow:' || NEW.id, NULL, NULL, jsonb_build_object('why', 'failed', 'day', NEW.day_et, 'step', to_jsonb(NEW) -> 'step')); END IF;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;
CREATE OR REPLACE FUNCTION public.ops_alert_on_teaser() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF (NEW.state = 'failed' AND OLD.state <> 'failed') OR (NEW.partly AND NOT OLD.partly) THEN
    PERFORM public.ops_alert_put('mail_failed', 'mail:' || NEW.mail || ':' || NEW.day_et, NULL, NULL, jsonb_build_object('mail', NEW.mail, 'why', NEW.why, 'partly', NEW.partly)); END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS ops_alert_user ON auth.users;              CREATE TRIGGER ops_alert_user AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_user();
DROP TRIGGER IF EXISTS ops_alert_lead ON public.web_leads;        CREATE TRIGGER ops_alert_lead AFTER INSERT ON public.web_leads FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_lead();
DROP TRIGGER IF EXISTS ops_alert_pro ON public.pro_entitlements;  CREATE TRIGGER ops_alert_pro AFTER INSERT OR UPDATE OF status, expires_at ON public.pro_entitlements FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_pro();
DROP TRIGGER IF EXISTS ops_alert_gift ON public.pro_gifts;        CREATE TRIGGER ops_alert_gift AFTER UPDATE OF claimed_at ON public.pro_gifts FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_gift();
DROP TRIGGER IF EXISTS ops_alert_reels ON public.reel_runs;       CREATE TRIGGER ops_alert_reels AFTER UPDATE ON public.reel_runs FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_run();
DROP TRIGGER IF EXISTS ops_alert_workflow ON public.workflow_runs; CREATE TRIGGER ops_alert_workflow AFTER UPDATE ON public.workflow_runs FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_run();
DROP TRIGGER IF EXISTS ops_alert_teaser ON public.list_mail_teasers; CREATE TRIGGER ops_alert_teaser AFTER UPDATE ON public.list_mail_teasers FOR EACH ROW EXECUTE FUNCTION public.ops_alert_on_teaser();

-- The operator's times (Ledger 12/19 9:42 AM), the same as ALERT_TIMES in constants/openTimes.ts; __tests__/opsAlerts.test.ts holds the two equal.
CREATE OR REPLACE FUNCTION public.ops_alert_at(p_what text) RETURNS time LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$
  SELECT CASE p_what WHEN 'boards' THEN time '07:00' WHEN 'reels' THEN time '08:20' WHEN 'digest' THEN time '21:00' END;
$f$;

-- The checks that need a clock. p_now is only ever passed by the local checks.
CREATE OR REPLACE FUNCTION public.ops_alerts_look(p_now timestamptz DEFAULT now()) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_local timestamp := p_now AT TIME ZONE 'America/New_York'; d date := v_local::date; t time := v_local::time; r record; v_n int; v_lanes text[]; v_was text := current_setting('request.jwt.claims', true);
  v_from timestamptz := (SELECT min(k.since) FROM public.ops_alert_kinds k);
BEGIN
  IF t BETWEEN public.ops_alert_at('boards') AND '12:00' AND (d + public.ops_alert_at('boards')) AT TIME ZONE 'America/New_York' > v_from AND public.boards_stored(d) < 3 THEN
    PERFORM public.ops_alert_put('boards', 'boards:' || d, NULL, NULL, jsonb_build_object('why', 'late', 'day', d, 'stored', public.boards_stored(d)));
  END IF;
  IF t BETWEEN public.ops_alert_at('reels') AND '12:00' AND (d + public.ops_alert_at('reels')) AT TIME ZONE 'America/New_York' > v_from AND NOT EXISTS (SELECT 1 FROM public.reel_runs x WHERE x.day_et = d AND x.ended_at IS NOT NULL AND x.ok IS NOT TRUE) THEN
    v_lanes := public.reel_lanes_missing(d);
    IF cardinality(v_lanes) > 0 THEN PERFORM public.ops_alert_put('reels', 'reels_late:' || d, NULL, NULL, jsonb_build_object('why', 'late', 'day', d, 'missing', to_jsonb(v_lanes),
      'pressed', EXISTS (SELECT 1 FROM public.reel_runs x WHERE x.day_et = d))); END IF;
  END IF;
  SELECT count(*) INTO v_n FROM public.list_mail_sends s WHERE s.day_et = d AND s.status IN ('claimed', 'sent', 'test');
  IF v_n >= 160 THEN PERFORM public.ops_alert_put('mail_cap', 'cap:' || d, NULL, NULL, jsonb_build_object('sent', v_n, 'cap', 200)); END IF;
  FOR r IN SELECT e.id, e.user_id, e.source, e.starts_at, e.expires_at FROM public.pro_entitlements e WHERE e.status = 'active' AND public.ops_paying(e.source) AND e.expires_at <= p_now AND e.expires_at > greatest(v_from, p_now - interval '3 days')
      AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements o WHERE o.user_id = e.user_id AND o.id <> e.id AND o.status = 'active' AND public.ops_paying(o.source) AND (o.expires_at IS NULL OR o.expires_at > p_now)) LOOP
    PERFORM public.ops_alert_put('pro_end', 'end:' || r.id || ':' || r.expires_at::date, r.user_id, NULL, jsonb_build_object('source', r.source, 'how', 'ran_out', 'since', r.starts_at, 'ends', r.expires_at));
  END LOOP;
  -- What each tier really gets. A Free member = an account id that exists nowhere; Pro = the operator's own account, when it stands as Pro.
  BEGIN
    FOR r IN SELECT x.day, s.scope, w.tier, w.who, public.board_opens_at(x.day, s.scope, w.tier) AS opens FROM (VALUES (d), (d - 1)) x(day), unnest(ARRAY['allday', 'midday', 'evening']) s(scope),
               (SELECT 'free' AS tier, '00000000-0000-4000-8000-0000000000ee'::uuid AS who UNION ALL
                (SELECT 'pro', a.user_id FROM public.internal_accounts a WHERE a.kind = 'operator' AND public.is_pro(a.user_id) ORDER BY a.added_at LIMIT 1)) w LOOP
      CONTINUE WHEN r.opens < v_from OR (r.opens <= p_now AND r.opens + interval '1 minute' > p_now) OR r.opens + interval '3 hours' < p_now OR (r.opens > p_now AND r.day <> d);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', r.who, 'role', 'authenticated')::text, true);
      SELECT count(*) INTO v_n FROM public.member_boards(r.day, r.day) b WHERE b.scope = r.scope;
      IF r.opens > p_now AND v_n > 0 THEN PERFORM public.ops_alert_put('opening', 'early:' || r.day || r.scope || r.tier, NULL, NULL, jsonb_build_object('why', 'early', 'day', r.day, 'scope', r.scope, 'tier', r.tier, 'at', r.opens));
      ELSIF r.opens <= p_now AND v_n < 6 THEN PERFORM public.ops_alert_put('opening', 'shut:' || r.day || r.scope || r.tier, NULL, NULL, jsonb_build_object('why', 'shut', 'day', r.day, 'scope', r.scope, 'tier', r.tier, 'at', r.opens)); END IF;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  PERFORM set_config('request.jwt.claims', coalesce(v_was, ''), true);
  -- At its time, or at the next check after it, the next morning until 8:00 at the latest.
  IF t >= public.ops_alert_at('digest') THEN PERFORM public.ops_alert_put('digest', 'digest:' || d, NULL, NULL, jsonb_build_object('day', d));
  ELSIF t < '08:00' AND (d - 1 + public.ops_alert_at('digest')) AT TIME ZONE 'America/New_York' > v_from THEN PERFORM public.ops_alert_put('digest', 'digest:' || (d - 1), NULL, NULL, jsonb_build_object('day', d - 1)); END IF;
END $f$;

-- Asked at the end of a page call. The checks run at most every five minutes. A ticket means: there is something to send, and nobody is sending.
CREATE OR REPLACE FUNCTION public.ops_alerts_due() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE c public.ops_alert_clock;
BEGIN
  SELECT * INTO c FROM public.ops_alert_clock FOR UPDATE SKIP LOCKED;
  IF NOT FOUND OR c.busy_until > now() THEN RETURN NULL; END IF;
  IF c.looked_at < now() - interval '5 minutes' THEN UPDATE public.ops_alert_clock SET looked_at = now(); PERFORM public.ops_alerts_look(); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ops_alert_queue q WHERE q.state = 'waiting') THEN RETURN NULL; END IF;
  UPDATE public.ops_alert_clock SET ticket = gen_random_uuid(), busy_until = now() + interval '4 minutes' RETURNING ticket INTO c.ticket;
  RETURN c.ticket;
END $f$;

-- The scheduled check. Most runs end here, with nothing sent anywhere; only when something waits does it knock on site-board, which needs no key and answers nothing.
CREATE OR REPLACE FUNCTION public.ops_alerts_cron() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF NOT (SELECT c.by_clock FROM public.ops_alert_clock c) THEN RETURN; END IF;
  PERFORM public.ops_alerts_look();
  IF EXISTS (SELECT 1 FROM public.ops_alert_queue q WHERE q.state = 'waiting') THEN
    PERFORM net.http_get(url := 'https://tgagarhwqbdcwoqhpapi.supabase.co/functions/v1/site-board?wake=1', timeout_milliseconds := 10000); END IF;
END $f$;

-- The next email, its rows already marked, or how long to wait, or stop. Addresses are read here, at the moment of sending, and go into the email's body only.
--   More than 5 of a kind in 30 minutes become one email. 29 emails a day about members, the digest is the 30th; trouble goes through regardless (20 a day at most).
CREATE OR REPLACE FUNCTION public.ops_alerts_next(p_ticket uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE d date := (now() AT TIME ZONE 'America/New_York')::date; k record; v_ids bigint[]; v_mail bigint; v_recent int; v_to text; v_wait int;
BEGIN
  PERFORM 1 FROM public.ops_alert_clock c WHERE c.ticket = p_ticket FOR UPDATE; IF NOT FOUND THEN RETURN jsonb_build_object('do', 'stop'); END IF;
  UPDATE public.ops_alert_clock SET busy_until = now() + interval '4 minutes';
  SELECT lower(trim(u.email)) INTO v_to FROM public.internal_accounts a JOIN auth.users u ON u.id = a.user_id WHERE a.kind = 'operator' ORDER BY a.added_at LIMIT 1;
  IF v_to IS NULL THEN RETURN jsonb_build_object('do', 'stop'); END IF;
  UPDATE public.ops_alert_queue q SET state = 'off' FROM public.ops_alert_kinds x WHERE x.kind = q.kind AND NOT x.is_on AND q.state = 'waiting';
  -- a sign-up that became an account in the meantime is the member alert, not a second one; an account made internal since is nobody's news
  UPDATE public.ops_alert_queue q SET state = 'off' WHERE q.state = 'waiting' AND ((q.kind = 'lead' AND EXISTS (SELECT 1 FROM public.web_leads l JOIN auth.users u ON lower(trim(u.email)) = lower(trim(l.email)) WHERE l.id = q.lead_id AND u.email_confirmed_at IS NOT NULL))
    OR (q.user_id IS NOT NULL AND public.is_internal_account(q.user_id)));
  FOR k IN SELECT x.kind, x.trouble, count(*)::int AS n, min(q.at) AS first FROM public.ops_alert_queue q JOIN public.ops_alert_kinds x ON x.kind = q.kind
            WHERE q.state = 'waiting' AND q.ready_at <= now() GROUP BY 1, 2, x.nth ORDER BY x.trouble DESC, x.nth LOOP
    IF k.kind <> 'digest' AND NOT k.trouble AND (SELECT count(*) FROM public.ops_alert_mails m JOIN public.ops_alert_kinds x ON x.kind = m.kind WHERE m.day_et = d AND m.state <> 'failed' AND NOT x.trouble AND m.kind <> 'digest') >= 29 THEN
      UPDATE public.ops_alert_queue q SET state = 'digest' WHERE q.kind = k.kind AND q.state = 'waiting'; CONTINUE; END IF;
    IF k.trouble AND (SELECT count(*) FROM public.ops_alert_mails m JOIN public.ops_alert_kinds x ON x.kind = m.kind WHERE m.day_et = d AND m.state <> 'failed' AND x.trouble) >= 20 THEN
      UPDATE public.ops_alert_queue q SET state = 'digest' WHERE q.kind = k.kind AND q.state = 'waiting'; CONTINUE; END IF;
    SELECT coalesce(sum(m.n), 0) INTO v_recent FROM public.ops_alert_mails m WHERE m.kind = k.kind AND NOT m.test AND m.state <> 'failed' AND m.at > now() - interval '30 minutes';
    IF v_recent + k.n > 5 THEN
      CONTINUE WHEN v_recent > 0 AND k.first > now() - interval '30 minutes';   -- some went out already: the rest gather for half an hour
      SELECT array_agg(q.id ORDER BY q.at) INTO v_ids FROM public.ops_alert_queue q WHERE q.kind = k.kind AND q.state = 'waiting' AND q.ready_at <= now();
    ELSE SELECT array_agg(y.id) INTO v_ids FROM (SELECT q.id FROM public.ops_alert_queue q WHERE q.kind = k.kind AND q.state = 'waiting' AND q.ready_at <= now() ORDER BY q.at LIMIT 1) y; END IF;
    INSERT INTO public.ops_alert_mails (day_et, kind, n) VALUES (d, k.kind, cardinality(v_ids)) RETURNING id INTO v_mail;
    UPDATE public.ops_alert_queue q SET state = 'mailed', mail_id = v_mail, tries = q.tries + 1 WHERE q.id = ANY (v_ids);
    RETURN jsonb_build_object('do', 'send', 'id', v_mail, 'to', v_to, 'kind', k.kind, 'items', public.ops_alert_items(v_ids),
      'digest', CASE WHEN k.kind = 'digest' THEN (SELECT public.ops_alert_digest((q.detail ->> 'day')::date) FROM public.ops_alert_queue q WHERE q.id = v_ids[1]) END);
  END LOOP;
  SELECT ceil(extract(epoch FROM min(q.ready_at) - now()))::int INTO v_wait FROM public.ops_alert_queue q WHERE q.state = 'waiting' AND q.ready_at > now() AND q.ready_at < now() + interval '100 seconds';
  IF v_wait IS NOT NULL THEN RETURN jsonb_build_object('do', 'wait', 'seconds', greatest(1, v_wait)); END IF;
  UPDATE public.ops_alert_clock SET ticket = NULL, busy_until = '-infinity';
  RETURN jsonb_build_object('do', 'stop');
END $f$;

-- How many joined the roster on each of the last 62 days: the flash sale's five are counted from it (functions/_shared/proPrice.ts).
CREATE OR REPLACE FUNCTION public.ops_roster_days() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'price', NULL, 'n', x.n)), '[]'::jsonb) FROM (SELECT s.date_subscribed::text AS day, count(*)::int AS n FROM public.pro_subscribers s WHERE s.date_subscribed > current_date - 62 GROUP BY 1) x;
$f$;
CREATE OR REPLACE FUNCTION public.ops_alert_items(p_ids bigint[]) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(jsonb_agg(q.detail || jsonb_build_object('at', q.at, 'email', coalesce(u.email::text, l.email), 'states', coalesce(to_jsonb(p.states), CASE WHEN coalesce(p.home_stream, l.stream) IS NOT NULL THEN jsonb_build_array(coalesce(p.home_stream, l.stream)) END),
      'pro', CASE WHEN q.user_id IS NOT NULL THEN public.is_pro(q.user_id) END, 'code', coalesce(s.source_tag, l.source_tag, wl.source_tag), 'page', coalesce(l.source_page, wl.source_page),
      'note', g.note, 'given', g.days, 'joined_days', CASE WHEN q.kind = 'pro' THEN public.ops_roster_days() END) ORDER BY q.at), '[]'::jsonb)
    FROM public.ops_alert_queue q LEFT JOIN auth.users u ON u.id = q.user_id LEFT JOIN public.profiles p ON p.user_id = q.user_id LEFT JOIN public.member_signup_source s ON s.user_id = q.user_id
    LEFT JOIN public.web_leads l ON l.id = q.lead_id LEFT JOIN LATERAL (SELECT w.source_tag, w.source_page FROM public.web_leads w WHERE lower(trim(w.email)) = lower(trim(u.email)) ORDER BY w.id LIMIT 1) wl ON true
    LEFT JOIN public.pro_gifts g ON g.id = (q.detail ->> 'gift')::uuid WHERE q.id = ANY (p_ids);
$f$;
-- Counts and codes only.
CREATE OR REPLACE FUNCTION public.ops_alert_digest(p_day date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH w AS (SELECT p_day::timestamp AT TIME ZONE 'America/New_York' AS a, (p_day + 1)::timestamp AT TIME ZONE 'America/New_York' AS b),
  m AS (SELECT u.id, u.email, u.email_confirmed_at AS at, coalesce(s.source_tag, '') AS code, p.states FROM auth.users u LEFT JOIN public.member_signup_source s ON s.user_id = u.id LEFT JOIN public.profiles p ON p.user_id = u.id
         WHERE u.email_confirmed_at IS NOT NULL AND NOT public.is_internal_account(u.id)),
  l AS (SELECT x.* FROM public.web_leads x WHERE NOT EXISTS (SELECT 1 FROM m WHERE lower(trim(m.email)) = lower(trim(x.email)))),
  live AS (SELECT e.user_id, bool_or(public.ops_paying(e.source)) AS pays, bool_or(e.source IN ('gift', 'admin')) AS given FROM public.pro_entitlements e
            WHERE e.status = 'active' AND e.starts_at <= now() AND (e.expires_at IS NULL OR e.expires_at > now()) AND e.source <> 'operator_preview' AND NOT public.is_internal_account(e.user_id) GROUP BY 1),
  codes AS (SELECT c.code, count(*)::int AS n FROM (SELECT m.code FROM m, w WHERE m.at >= w.a AND m.at < w.b UNION ALL SELECT coalesce(l.source_tag, '') FROM l, w WHERE l.created_at >= w.a AND l.created_at < w.b) c WHERE c.code <> '' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5)
  SELECT jsonb_build_object('day', p_day,
    'members', (SELECT count(*) FROM m, w WHERE m.at >= w.a AND m.at < w.b),
    'states', coalesce((SELECT jsonb_agg(jsonb_build_object('s', z.s, 'n', z.n) ORDER BY z.n DESC, z.s) FROM (SELECT s.s, count(*)::int AS n FROM m, w, unnest(m.states) s(s) WHERE m.at >= w.a AND m.at < w.b GROUP BY 1) z), '[]'::jsonb),
    'codes', coalesce((SELECT jsonb_agg(to_jsonb(codes)) FROM codes), '[]'::jsonb),
    'leads', (SELECT count(*) FROM l, w WHERE l.created_at >= w.a AND l.created_at < w.b),
    'visits', (SELECT count(DISTINCT v.user_id) FROM public.member_visit_days v WHERE v.day_et = p_day AND NOT public.is_internal_account(v.user_id)),
    'pro_new', (SELECT count(*) FROM public.ops_alert_queue q, w WHERE q.kind = 'pro' AND q.at >= w.a AND q.at < w.b), 'pro_end', (SELECT count(*) FROM public.ops_alert_queue q, w WHERE q.kind = 'pro_end' AND q.at >= w.a AND q.at < w.b),
    'gifts', (SELECT count(*) FROM public.pro_gifts g, w WHERE g.claimed_at >= w.a AND g.claimed_at < w.b), 'stops', (SELECT count(*) FROM public.web_leads x, w WHERE x.unsubscribed_at >= w.a AND x.unsubscribed_at < w.b),
    'roster_new', (SELECT count(*) FROM public.pro_subscribers s, w WHERE s.status = 'active' AND s.created_at >= w.a AND s.created_at < w.b AND NOT EXISTS (SELECT 1 FROM m WHERE lower(trim(m.email)) = lower(trim(s.email)))),
    'total', (SELECT count(*) FROM m), 'pro', (SELECT count(*) FROM live), 'paying', (SELECT count(*) FROM live WHERE pays), 'given', (SELECT count(*) FROM live WHERE given AND NOT pays), 'joined_days', public.ops_roster_days(),
    'mail', coalesce((SELECT jsonb_agg(jsonb_build_object('id', z.mail_id, 'n', z.n) ORDER BY z.mail_id) FROM (SELECT s.mail_id, count(*)::int AS n FROM public.list_mail_sends s WHERE s.day_et = p_day AND s.status IN ('sent', 'test') GROUP BY 1) z), '[]'::jsonb),
    'alerts', (SELECT count(*) FROM public.ops_alert_mails x WHERE x.day_et = p_day AND x.state = 'sent'), 'unsent', (SELECT count(*) FROM public.ops_alert_mails x WHERE x.day_et = p_day AND x.state <> 'sent' AND x.kind <> 'digest'),
    'held', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', z.kind, 'n', z.n)) FROM (SELECT q.kind, count(*)::int AS n FROM public.ops_alert_queue q, w WHERE q.state = 'digest' AND q.at >= w.a AND q.at < w.b GROUP BY 1) z), '[]'::jsonb),
    'reels', (SELECT count(*) FROM public.marketing_reels r, w WHERE r.created_at >= w.a AND r.created_at < w.b), 'posted', (SELECT count(*) FROM public.marketing_reels r, w WHERE r.posted_at >= w.a AND r.posted_at < w.b),
    'claims', (SELECT count(*) FROM public.pro_claims c WHERE c.status = 'pending' AND NOT public.is_internal_account(c.user_id)),
    'trouble', coalesce((SELECT jsonb_agg(DISTINCT q.kind) FROM public.ops_alert_queue q JOIN public.ops_alert_kinds x ON x.kind = q.kind, w WHERE x.trouble AND q.at >= w.a AND q.at < w.b), '[]'::jsonb));
$f$;

-- p_again = the provider certainly did not take it: one more try. No answer at all is never tried again, because it may have arrived.
CREATE OR REPLACE FUNCTION public.ops_alerts_done(p_mail bigint, p_ok boolean, p_again boolean, p_provider text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  UPDATE public.ops_alert_mails SET state = CASE WHEN p_ok THEN 'sent' ELSE 'failed' END, provider_id = left(p_provider, 120) WHERE id = p_mail AND state = 'taken'; IF NOT FOUND OR p_ok THEN RETURN; END IF;
  UPDATE public.ops_alert_queue SET state = CASE WHEN p_again AND tries < 2 THEN 'waiting' ELSE 'failed' END, ready_at = now() + interval '2 minutes' WHERE mail_id = p_mail;
END $f$;
-- The operator's own test of one kind, made-up rows, his address only.
CREATE OR REPLACE FUNCTION public.ops_alerts_test(p_operator uuid, p_kind text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_to text := public.console_list_mail_self(p_operator); v_id bigint;   -- refuses anyone but the operator
BEGIN
  IF (SELECT count(*) FROM public.ops_alert_mails m WHERE m.test AND m.day_et = (now() AT TIME ZONE 'America/New_York')::date) >= 10 THEN RAISE EXCEPTION 'Ten tests today already. Nothing was sent.'; END IF;
  INSERT INTO public.ops_alert_mails (day_et, kind, n, test) SELECT (now() AT TIME ZONE 'America/New_York')::date, k.kind, 1, true FROM public.ops_alert_kinds k WHERE k.kind = p_kind RETURNING id INTO v_id;
  RETURN CASE WHEN v_id IS NULL THEN NULL ELSE jsonb_build_object('id', v_id, 'to', v_to) END;
END $f$;

CREATE OR REPLACE FUNCTION public.console_alerts(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('rows', (SELECT jsonb_agg(jsonb_build_object('kind', k.kind, 'on', k.is_on, 'last', (SELECT max(m.at) FROM public.ops_alert_mails m WHERE m.kind = k.kind AND m.state = 'sent' AND NOT m.test)) ORDER BY k.nth) FROM public.ops_alert_kinds k),
    'today', (SELECT count(*) FROM public.ops_alert_mails m WHERE m.day_et = (now() AT TIME ZONE 'America/New_York')::date AND m.state <> 'failed'), 'by_clock', (SELECT c.by_clock FROM public.ops_alert_clock c));
END $f$;
CREATE OR REPLACE FUNCTION public.console_alert_set(p_operator uuid, p_kind text, p_on boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_kind = 'clock' THEN UPDATE public.ops_alert_clock SET by_clock = p_on WHERE p_on IS NOT NULL;
  ELSE UPDATE public.ops_alert_kinds SET is_on = p_on, changed_at = now() WHERE kind = p_kind AND p_on IS NOT NULL; END IF; IF NOT FOUND THEN RAISE EXCEPTION 'No such alert.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'alert_changed', p_kind, CASE WHEN p_on THEN 'on' ELSE 'off' END, jsonb_build_object('on', p_on));
  RETURN public.console_alerts(p_operator);
END $f$;

DO $g$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND (p.proname LIKE 'ops\_%' OR p.proname IN ('console_alerts', 'console_alert_set')) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f); EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END LOOP; END $g$;
DO $c$ BEGIN IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('ops-alerts', '*/10 * * * *', 'SELECT public.ops_alerts_cron()'); END IF; END $c$;   -- the same name again replaces it
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: SELECT cron.unschedule('ops-alerts'); DROP TRIGGER the seven ops_alert_* above; DROP FUNCTION every ops_* function, console_alerts and console_alert_set; DROP TABLE ops_alert_queue, ops_alert_mails, ops_alert_kinds, ops_alert_clock. No other object was changed.
