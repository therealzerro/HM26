-- MAIL-2 (Ledger 12/17 9:50 PM ET, the operator's three answers): list email, built to the gates. DRAFT: not applied; applying it is the
-- operator's own word. Needs 2026_12_15_mkt109_web_leads.sql, 2026_12_15_mkt110_c1_lead_unsubscribe.sql and 2026_12_17_console2_members.sql
-- (address_hash). Then the functions list-mail and lead-unsubscribe, then console-pro, then the console.
--
-- WHO MAY BE MAILED: a row of web_leads that is not unsubscribed. Nobody else. A row exists only because a person typed the address
--   into one of our forms under a consent sentence (the list forms, or the log-in page's unticked box). A member who never asked has no row.
-- WHAT IS ADDED
--   web_leads.cadence                daily | weekly (Sunday). "Stop" is unsubscribed_at, as before.
--   web_leads.last_click_at, next_l, farewell_sent, next_b, last_benefit_at     each recipient's place in the rotation.
--   web_leads.cadence_chosen_at      when the person picked daily or weekly themselves (a "tell me when it starts" sign-up gets one email until then).
--   web_lead_clicked                 a link in an email was opened: the day is noted, nothing else.
--   list_mail_stops                  a one-way hash of every address that said stop. A stop is kept even if the address is deleted and signs up again.
--   list_mail_sends                  one row per email asked for: claimed, sent, failed, refused (the cap) or test. No address is in it.
--   list_mail_claim / list_mail_done  the caps, in the database, under one lock: 200 a day for list mail, two a day to one address, one of a kind a day.
--   list_mail_run_data               everything one run reads: today's and yesterday's All-Day board as the PUBLIC sees them, and the recipients.
--   web_lead_cadence                 the email-settings page: daily, weekly or stop.
--   console_list_mail                the console panel: counts only.
-- Every function is for the service role alone. No browser role reads or writes any of it.

ALTER TABLE public.web_leads
  ADD COLUMN IF NOT EXISTS cadence text NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS last_click_at timestamptz,
  ADD COLUMN IF NOT EXISTS next_l int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS farewell_sent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS next_b int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_benefit_at timestamptz,
  ADD COLUMN IF NOT EXISTS cadence_chosen_at timestamptz;   -- set when the person picks daily or weekly on the settings page
DO $d$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'web_leads_cadence') THEN
    ALTER TABLE public.web_leads ADD CONSTRAINT web_leads_cadence CHECK (cadence IN ('daily', 'weekly')); END IF;
END $d$;

CREATE TABLE IF NOT EXISTS public.list_mail_stops (
  email_hash text PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.list_mail_sends (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lead_id     bigint REFERENCES public.web_leads (id) ON DELETE SET NULL,   -- a deleted address leaves the count and loses the link
  mail_id     text NOT NULL CHECK (mail_id ~ '^[A-Z][0-9]$'),
  day_et      date NOT NULL,
  trigger     text NOT NULL CHECK (trigger IN ('pro_post', 'allday_post', 'evening_import', 'sunday_import', 'test')),
  status      text NOT NULL CHECK (status IN ('claimed', 'sent', 'failed', 'refused', 'test')),
  at          timestamptz NOT NULL DEFAULT now(),
  provider_id text
);
CREATE UNIQUE INDEX IF NOT EXISTS list_mail_sends_once ON public.list_mail_sends (lead_id, day_et, mail_id) WHERE lead_id IS NOT NULL AND status IN ('claimed', 'sent');
CREATE INDEX IF NOT EXISTS list_mail_sends_day ON public.list_mail_sends (day_et, status);
ALTER TABLE public.list_mail_stops ENABLE ROW LEVEL SECURITY; ALTER TABLE public.list_mail_sends ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes them
REVOKE ALL ON public.list_mail_stops, public.list_mail_sends FROM PUBLIC, anon, authenticated;

-- ── Stop is kept ────────────────────────────────────────────────────────────
-- The three functions below are the ones already applied, each with the stop hash added. Same arguments, same answers.
CREATE OR REPLACE FUNCTION public.web_lead_unsubscribe(p_id bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO list_mail_stops (email_hash) SELECT public.address_hash(l.email) FROM web_leads l WHERE l.id = p_id AND public.address_hash(l.email) IS NOT NULL ON CONFLICT DO NOTHING;
  UPDATE web_leads SET unsubscribed_at = coalesce(unsubscribed_at, now()) WHERE id = p_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 1 THEN 'done' ELSE 'none' END;
END $$;
-- A delete of an address that had said stop keeps the hash, so the stop outlives the row. An address that never said stop leaves nothing.
CREATE OR REPLACE FUNCTION public.web_lead_delete(p_id bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO list_mail_stops (email_hash) SELECT public.address_hash(l.email) FROM web_leads l
   WHERE l.id = p_id AND l.unsubscribed_at IS NOT NULL AND public.address_hash(l.email) IS NOT NULL ON CONFLICT DO NOTHING;
  DELETE FROM web_leads WHERE id = p_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 1 THEN 'done' ELSE 'none' END;
END $$;
-- A new sign-up of an address that said stop is stored as stopped. Its own settings link (web_lead_cadence) is the way back.
CREATE OR REPLACE FUNCTION public.web_lead_add(
  p_email text, p_stream text, p_source_page text, p_source_tag text, p_consent text, p_email_key text, p_net_key text
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n_addr int; n_net int; v_id bigint;
BEGIN
  DELETE FROM web_lead_attempts WHERE at < now() - interval '1 day';
  SELECT count(*) INTO n_addr FROM web_lead_attempts WHERE bucket = p_email_key AND at > now() - interval '1 hour';
  SELECT count(*) INTO n_net  FROM web_lead_attempts WHERE p_net_key IS NOT NULL AND bucket = p_net_key AND at > now() - interval '1 hour';
  IF n_addr >= 3 OR n_net >= 10 THEN RETURN 'limited'; END IF;      -- mirrors LIMITS in _shared/webLead.ts
  INSERT INTO web_lead_attempts (bucket) VALUES (p_email_key);
  IF p_net_key IS NOT NULL THEN INSERT INTO web_lead_attempts (bucket) VALUES (p_net_key); END IF;
  INSERT INTO web_leads (email, stream, source_page, source_tag, consent_text_version, unsubscribed_at)
  VALUES (lower(p_email), p_stream, p_source_page, p_source_tag, p_consent,
          CASE WHEN EXISTS (SELECT 1 FROM list_mail_stops s WHERE s.email_hash = public.address_hash(lower(p_email))) THEN now() END)
  ON CONFLICT (email) DO NOTHING
  RETURNING id INTO v_id;
  RETURN CASE WHEN v_id IS NULL THEN 'already' ELSE 'added' END;    -- an address already listed is left as it was
END $$;

-- The email-settings page. daily or weekly is the person's own choice by their own signed link, so it also lifts a stop.
CREATE OR REPLACE FUNCTION public.web_lead_cadence(p_id bigint, p_cadence text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF p_cadence = 'stop' THEN RETURN public.web_lead_unsubscribe(p_id); END IF;
  IF p_cadence IS NULL OR p_cadence NOT IN ('daily', 'weekly') THEN RETURN 'none'; END IF;
  DELETE FROM list_mail_stops s USING web_leads l WHERE l.id = p_id AND s.email_hash = public.address_hash(l.email);
  UPDATE web_leads SET cadence = p_cadence, unsubscribed_at = NULL, cadence_chosen_at = now() WHERE id = p_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 1 THEN 'done' ELSE 'none' END;
END $$;
CREATE OR REPLACE FUNCTION public.web_lead_setting(p_id bigint) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN l.unsubscribed_at IS NOT NULL THEN 'stop' ELSE l.cadence END FROM web_leads l WHERE l.id = p_id;
$$;

-- ── The caps ────────────────────────────────────────────────────────────────
-- Asked BEFORE the mail provider is called. One lock, so two runs at once cannot both pass the cap.
--   ok:<row>   go on and send, then call list_mail_done
--   cap        200 list emails already today (a 'refused' row is kept, so the console can count them)
--   two        this address already has two today
--   dup        this address already has this email today
--   stopped    the address is unsubscribed or gone
--   not_today  the day asked for is not today (Eastern): a missed day is never sent late
-- A test (p_lead null) goes to the operator's own address; it counts toward the 200, because the provider counts it.
CREATE OR REPLACE FUNCTION public.list_mail_claim(p_lead bigint, p_mail text, p_day date, p_trigger text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_id bigint; v_test boolean := p_trigger = 'test';
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  IF v_test IS DISTINCT FROM (p_lead IS NULL) THEN RETURN 'stopped'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  IF NOT v_test AND NOT EXISTS (SELECT 1 FROM web_leads l WHERE l.id = p_lead AND l.unsubscribed_at IS NULL) THEN RETURN 'stopped'; END IF;
  IF (SELECT count(*) FROM list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO list_mail_sends (lead_id, mail_id, day_et, trigger, status) VALUES (p_lead, p_mail, v_today, p_trigger, 'refused');
    RETURN 'cap';
  END IF;
  IF NOT v_test THEN
    IF EXISTS (SELECT 1 FROM list_mail_sends s WHERE s.lead_id = p_lead AND s.day_et = v_today AND s.mail_id = p_mail AND s.status IN ('claimed', 'sent')) THEN RETURN 'dup'; END IF;
    IF (SELECT count(*) FROM list_mail_sends s WHERE s.lead_id = p_lead AND s.day_et = v_today AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  END IF;
  INSERT INTO list_mail_sends (lead_id, mail_id, day_et, trigger, status) VALUES (p_lead, p_mail, v_today, p_trigger, CASE WHEN v_test THEN 'test' ELSE 'claimed' END) RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $$;

-- After the provider answered. A sent email moves the recipient's place in the rotation; a failed one frees its place under the caps.
CREATE OR REPLACE FUNCTION public.list_mail_done(p_id bigint, p_ok boolean, p_provider text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.list_mail_sends%ROWTYPE; v_n int;
BEGIN
  SELECT * INTO r FROM list_mail_sends WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR r.status NOT IN ('claimed', 'test') THEN RETURN; END IF;
  IF r.status = 'test' THEN UPDATE list_mail_sends SET provider_id = left(p_provider, 120), status = CASE WHEN p_ok THEN 'test' ELSE 'failed' END WHERE id = p_id; RETURN; END IF;
  UPDATE list_mail_sends SET status = CASE WHEN p_ok THEN 'sent' ELSE 'failed' END, provider_id = left(p_provider, 120) WHERE id = p_id;
  IF NOT p_ok OR r.lead_id IS NULL THEN RETURN; END IF;
  v_n := substr(r.mail_id, 2, 1)::int;
  IF r.mail_id ~ '^L[1-7]$' THEN
    -- L7 sent to someone already past the first seven is the farewell of the taper
    UPDATE web_leads SET farewell_sent = farewell_sent OR (r.mail_id = 'L7' AND next_l > 7), next_l = greatest(next_l, v_n + 1) WHERE id = r.lead_id;
  ELSIF r.mail_id ~ '^B[1-6]$' THEN
    UPDATE web_leads SET next_b = CASE WHEN v_n >= 6 THEN 1 ELSE v_n + 1 END, last_benefit_at = now() WHERE id = r.lead_id;
  END IF;
END $$;

-- A day's board with each number's stamp, as the public record shows it (null until that board is public).
CREATE OR REPLACE FUNCTION public.list_mail_stamped(p_day date, p_scope text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_agg(jsonb_build_object('n', b.posted_order, 'match',
           (SELECT jsonb_build_object('j', m.jurisdiction, 'session', m.session, 'exact', m.match_type = 'straight') FROM site_public_matches m
             WHERE m.slate_date = b.slate_date AND m.scope = b.scope AND m.rank = b.rank ORDER BY (m.match_type = 'straight') DESC, m.jurisdiction, m.session LIMIT 1)) ORDER BY b.rank)
    FROM site_public_boards b WHERE b.slate_date = p_day AND b.scope = p_scope;
$$;
-- A board as stored, whole or not at all: six ranks, in posted order.
CREATE OR REPLACE FUNCTION public.list_mail_pro_board(p_day date, p_scope text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN count(*) = 6 AND min(x.rank) = 1 AND max(x.rank) = 6 THEN jsonb_agg(x.posted_order ORDER BY x.rank) END
    FROM (SELECT DISTINCT a.rank, a.posted_order FROM adaptive_tracking a WHERE a.slate_date = p_day AND a.scope = p_scope AND a.posted_order IS NOT NULL) x;
$$;
-- A link in an email was opened. The day is all that is kept.
CREATE OR REPLACE FUNCTION public.web_lead_clicked(p_id bigint) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE web_leads SET last_click_at = now() WHERE id = p_id AND unsubscribed_at IS NULL;
$$;

-- ── What one run reads ──────────────────────────────────────────────────────
-- Boards come from site_public_boards: the same rows, under the same release clock, as the public site. So no email can carry a
-- board before it is released to Free, and a late board's day is left out as it is on the site.
CREATE OR REPLACE FUNCTION public.list_mail_run_data(p_day date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_set timestamp; v_cut time;
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN jsonb_build_object('today', v_today, 'not_today', true); END IF;
  -- the same test as site_board_today: up before the day's first draw closes
  SELECT min(b.board_set_at) AT TIME ZONE 'America/New_York' INTO v_set FROM site_public_boards b WHERE b.slate_date = v_today AND b.scope = 'allday';
  SELECT min(c.cutoff_et) INTO v_cut FROM draw_cutoffs c WHERE NOT (extract(dow FROM v_today) = 0 AND c.no_sunday);
  RETURN jsonb_build_object(
    'today', v_today,
    'sent_today', (SELECT count(*) FROM list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')),
    'pro_week_open', coalesce((public.pro_week_window() ->> 'open')::boolean, false),
    'board', (SELECT jsonb_agg(b.posted_order ORDER BY b.rank) FROM site_public_boards b WHERE b.slate_date = v_today AND b.scope = 'allday'),
    'board_before', v_set IS NOT NULL AND (v_set::date < v_today OR (v_set::date = v_today AND v_set::time < coalesce(v_cut, time '09:53'))),
    'yesterday', public.list_mail_stamped(v_today - 1, 'allday'),
    'yesterday_midday', public.list_mail_stamped(v_today - 1, 'midday'),
    'yesterday_evening', public.list_mail_stamped(v_today - 1, 'evening'),
    -- Midday and Evening as Pro sees them this morning. The function gives them only to a Pro member or a member in their Pro week.
    'midday_board', public.list_mail_pro_board(v_today, 'midday'),
    'evening_board', public.list_mail_pro_board(v_today, 'evening'),
    -- when Midday and Evening went up to Pro today: Pro sees a board the moment it is stored
    'pro_at', (SELECT max(x.at) FROM (SELECT a.scope, min(a.created_at) AS at FROM adaptive_tracking a
                WHERE a.slate_date = v_today AND a.scope IN ('midday', 'evening') AND a.posted_order IS NOT NULL GROUP BY a.scope HAVING count(DISTINCT a.rank) = 6) x
               HAVING count(*) = 2),
    -- each state's newest midday number of today or yesterday (a drawn number, never one of ours)
    'middays', coalesce((SELECT jsonb_object_agg(r.jurisdiction, jsonb_build_object('number', r.result_digits, 'date', r.date_et))
                 FROM (SELECT DISTINCT ON (s.jurisdiction) s.jurisdiction, s.result_digits, s.date_et FROM site_public_results s
                        WHERE s.session = 'midday' AND s.date_et >= v_today - 1 AND s.date_et <= v_today ORDER BY s.jurisdiction, s.date_et DESC, s.draw_no DESC NULLS LAST) r), '{}'::jsonb),
    'people', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'lead', l.id, 'email', l.email, 'cadence', l.cadence, 'consent', l.consent_text_version, 'chosen', l.cadence_chosen_at IS NOT NULL, 'stream', l.stream,
        'ever', (SELECT count(*) FROM list_mail_sends s WHERE s.lead_id = l.id AND s.status = 'sent'), 'joined', (l.created_at AT TIME ZONE 'America/New_York')::date,
        'last_click', (l.last_click_at AT TIME ZONE 'America/New_York')::date, 'next_l', l.next_l, 'farewell_sent', l.farewell_sent, 'next_b', l.next_b,
        'hours_since_benefit', CASE WHEN l.last_benefit_at IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - l.last_benefit_at) / 3600) END,
        'sent_today', (SELECT count(*) FROM list_mail_sends s WHERE s.lead_id = l.id AND s.day_et = v_today AND s.status IN ('claimed', 'sent')),
        'member', u.id IS NOT NULL, 'home', p.home_stream,
        'pro', u.id IS NOT NULL AND public.is_pro(u.id) AND w.user_id IS NULL,
        'week_start', (w.starts_at AT TIME ZONE 'America/New_York')::date, 'week_end', (w.expires_at AT TIME ZONE 'America/New_York')::date,
        'week_on', w.user_id IS NOT NULL AND w.expires_at > now(),
        'plays', CASE WHEN u.id IS NULL THEN 0 ELSE (SELECT count(*) FROM member_plays m WHERE m.user_id = u.id AND m.deleted_at IS NULL AND m.created_at > now() - interval '7 days') END,
        'tracked', CASE WHEN u.id IS NULL THEN 0 ELSE (SELECT count(*) FROM member_tracked t WHERE t.user_id = u.id) END) ORDER BY l.id)
      FROM web_leads l
      LEFT JOIN auth.users u ON lower(trim(u.email)) = l.email AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until <= now())
      LEFT JOIN profiles p ON p.user_id = u.id
      -- the member's Pro week, if they are in one or it ended yesterday, and no other Pro is running
      LEFT JOIN LATERAL (SELECT e.user_id, e.starts_at, e.expires_at FROM pro_entitlements e
                          WHERE e.user_id = u.id AND e.source = 'trial' AND e.status = 'active' AND e.expires_at > now() - interval '2 days'
                            AND NOT EXISTS (SELECT 1 FROM pro_entitlements o WHERE o.user_id = u.id AND o.source NOT IN ('trial', 'operator_preview') AND o.status = 'active' AND (o.expires_at IS NULL OR o.expires_at > now()))
                          ORDER BY e.expires_at DESC LIMIT 1) w ON true
     WHERE l.unsubscribed_at IS NULL AND (u.id IS NULL OR NOT public.is_internal_account(u.id))), '[]'::jsonb));
END $$;

-- ── The console panel: counts only ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.console_list_mail(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'today', v_today, 'cap', 200,
    'sent', (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status = 'sent'),
    'tests', (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status = 'test'),
    'failed', (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status = 'failed'),
    'refused', (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status = 'refused'),
    'stops', (SELECT count(*) FROM public.list_mail_stops),
    'on_list', (SELECT count(*) FROM public.web_leads l WHERE l.unsubscribed_at IS NULL),
    'weekly', (SELECT count(*) FROM public.web_leads l WHERE l.unsubscribed_at IS NULL AND l.cadence = 'weekly'),
    'by_kind', coalesce((SELECT jsonb_object_agg(x.mail_id, x.n) FROM (SELECT s.mail_id, count(*) AS n FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status = 'sent' GROUP BY 1) x), '{}'::jsonb),
    'days', coalesce((SELECT jsonb_agg(jsonb_build_object('day', d.day, 'sent', d.sent, 'refused', d.refused) ORDER BY d.day DESC)
              FROM (SELECT s.day_et AS day, count(*) FILTER (WHERE s.status = 'sent') AS sent, count(*) FILTER (WHERE s.status = 'refused') AS refused
                      FROM public.list_mail_sends s WHERE s.day_et > v_today - 7 GROUP BY 1) d), '[]'::jsonb));
END $f$;
-- The test button mails only this address: the signed-in operator's own.
CREATE OR REPLACE FUNCTION public.console_list_mail_self(p_operator uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);   -- raises unless this account is the operator, signed in with the code
  RETURN (SELECT lower(trim(u.email)) FROM auth.users u WHERE u.id = p_operator);
END $f$;

REVOKE ALL ON FUNCTION public.web_lead_unsubscribe(bigint), public.web_lead_delete(bigint), public.web_lead_add(text, text, text, text, text, text, text), public.web_lead_cadence(bigint, text),
  public.web_lead_setting(bigint), public.list_mail_claim(bigint, text, date, text), public.list_mail_done(bigint, boolean, text), public.list_mail_run_data(date),
  public.list_mail_stamped(date, text), public.list_mail_pro_board(date, text), public.web_lead_clicked(bigint), public.console_list_mail(uuid), public.console_list_mail_self(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.web_lead_unsubscribe(bigint), public.web_lead_delete(bigint), public.web_lead_add(text, text, text, text, text, text, text), public.web_lead_cadence(bigint, text),
  public.web_lead_setting(bigint), public.list_mail_claim(bigint, text, date, text), public.list_mail_done(bigint, boolean, text), public.list_mail_run_data(date),
  public.list_mail_stamped(date, text), public.list_mail_pro_board(date, text), public.web_lead_clicked(bigint), public.console_list_mail(uuid), public.console_list_mail_self(uuid) TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.list_mail_stops, public.list_mail_sends TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT count(*) FROM public.list_mail_sends; -- 0.  SELECT has_function_privilege('anon', 'public.list_mail_run_data(date)', 'EXECUTE'); -- f
--   SELECT count(*) FROM public.web_leads WHERE cadence <> 'daily'; -- 0
-- ROLLBACK: re-run web_lead_add from 2026_12_15_mkt109_web_leads.sql and web_lead_unsubscribe, web_lead_delete from 2026_12_15_mkt110_c1_lead_unsubscribe.sql; then
--   DROP FUNCTION public.web_lead_cadence(bigint, text), public.web_lead_setting(bigint), public.list_mail_claim(bigint, text, date, text), public.list_mail_done(bigint, boolean, text),
--     public.list_mail_run_data(date), public.list_mail_stamped(date, text), public.list_mail_pro_board(date, text), public.web_lead_clicked(bigint),
--     public.console_list_mail(uuid), public.console_list_mail_self(uuid);
--   DROP TABLE public.list_mail_sends; Keep list_mail_stops: without it a person who said stop could be mailed again. The new web_leads columns may stay; nothing else reads them.
