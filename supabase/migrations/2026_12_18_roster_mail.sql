-- ROSTER-MAIL-1 (Ledger 12/18 12:58 PM ET) and R2_finish_signin (1:10 PM ET): the two emails sent only by the operator's own press.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_18_mail2_list_mail.sql first. Then the functions list-mail and lead-unsubscribe.
--
-- R1  Facebook Pro subscribers not in the app: an ACTIVE row of pro_subscribers whose address has no account that has ever signed in,
--     and whose row gives no account Pro under another address.
--     Never churned, comped, paused or unknown.
-- R2  Asked for a link, never signed in: an account never signed in, not blocked, not the operator's or a test one, made AND last mailed a
--     link more than 2 hours ago. An address on the active roster is left to R1: R2 offers a free week to people who may have none to start.
-- BOTH: never an address that said stop to any list email. Worked out at send time, and again for each address under the lock.
-- LIMITS, in the database: each email once in 7 days and 3 times in all to one address (by its one-way hash), the 200 a day shared with all
--   list mail, two list emails a day to one address. press_mail_resets: the operator starts the 3 again; the 7 days still hold.
-- STOP: the link names a SEND, not a person. It puts the hash on list_mail_stops and stops a list row of the same address.
-- Every function is for the service role alone. No browser role reads or writes any of it.

ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS roster_id uuid REFERENCES public.pro_subscribers (id) ON DELETE SET NULL;
ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;
ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS addr_hash text;   -- the address's one-way hash; never the address
ALTER TABLE public.list_mail_sends DROP CONSTRAINT IF EXISTS list_mail_sends_trigger_check;
ALTER TABLE public.list_mail_sends ADD CONSTRAINT list_mail_sends_trigger_check CHECK (trigger IN ('pro_post', 'allday_post', 'evening_import', 'sunday_import', 'test', 'press'));
CREATE INDEX IF NOT EXISTS list_mail_sends_press ON public.list_mail_sends (addr_hash, at) WHERE addr_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.press_mail_resets (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, mail_id text NOT NULL CHECK (mail_id IN ('R1', 'R2')), at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.press_mail_resets ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.press_mail_resets FROM PUBLIC, anon, authenticated;

-- Who one of the two is for, with where they stand: 'go', 'wait' (one in the last 7 days) or 'done' (3 already). `week` = the free week can still be started by this person now.
CREATE OR REPLACE FUNCTION public.press_mail_people(p_mail text) RETURNS TABLE (who uuid, email text, name text, hash text, stand text, week boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH roster AS (
    SELECT DISTINCT ON (lower(trim(s.email))) s.id, lower(trim(s.email)) AS email, s.facebook_name AS name
      FROM public.pro_subscribers s WHERE s.status = 'active' ORDER BY lower(trim(s.email)), s.created_at
  ), r AS (
    SELECT x.id, x.email, x.name, false AS week FROM roster x
     WHERE p_mail = 'R1' AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE lower(trim(u.email)) = x.email AND (u.last_sign_in_at IS NOT NULL OR public.is_internal_account(u.id)))
       -- already in the app under another address: an account tied to this row, or with Pro through it (the Roster section's rule)
       AND NOT EXISTS (SELECT 1 FROM public.member_roster_pin k JOIN auth.users u ON u.id = k.user_id WHERE k.roster_id = x.id AND u.last_sign_in_at IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.roster_id = x.id AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()))
    UNION ALL
    SELECT u.id, lower(trim(u.email)), NULL, coalesce((public.pro_week_window() ->> 'open')::boolean, false) AND NOT public.member_week_used(u.id) FROM auth.users u
     WHERE p_mail = 'R2' AND u.last_sign_in_at IS NULL AND u.deleted_at IS NULL AND coalesce(u.banned_until <= now(), true) AND NOT public.is_internal_account(u.id)
       AND greatest(u.created_at, u.confirmation_sent_at, u.recovery_sent_at) < now() - interval '2 hours'
       AND NOT EXISTS (SELECT 1 FROM roster x WHERE x.email = lower(trim(u.email)))
  ), c AS (
    SELECT r.*, h.hash, (SELECT count(*) FROM public.list_mail_sends m WHERE m.addr_hash = h.hash AND m.mail_id = p_mail AND m.status IN ('claimed', 'sent')
                    AND m.at > coalesce((SELECT max(x.at) FROM public.press_mail_resets x WHERE x.mail_id = p_mail), '-infinity'::timestamptz)) AS had,
           EXISTS (SELECT 1 FROM public.list_mail_sends m WHERE m.addr_hash = h.hash AND m.mail_id = p_mail AND m.status IN ('claimed', 'sent') AND m.at > now() - interval '7 days') AS lately
      FROM r CROSS JOIN LATERAL (SELECT public.address_hash(r.email) AS hash) h
     WHERE h.hash IS NOT NULL AND r.email ~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$'
       AND NOT EXISTS (SELECT 1 FROM public.list_mail_stops p WHERE p.email_hash = h.hash)
       AND NOT EXISTS (SELECT 1 FROM public.web_leads l WHERE lower(trim(l.email)) = r.email AND l.unsubscribed_at IS NOT NULL)
  )
  SELECT c.id, c.email, c.name, c.hash, CASE WHEN c.had >= 3 THEN 'done' WHEN c.lately THEN 'wait' ELSE 'go' END, c.week FROM c;
$f$;

-- Asked BEFORE the mail provider, under the same lock as all list mail:  ok:<send> | cap | two | no (signed in, stopped, churned or at a limit since the list was read) | not_today
CREATE OR REPLACE FUNCTION public.press_mail_claim(p_mail text, p_who uuid, p_day date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_hash text; v_email text; v_id bigint;
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  SELECT p.hash, p.email INTO v_hash, v_email FROM public.press_mail_people(p_mail) p WHERE p.who = p_who AND p.stand = 'go';
  IF v_hash IS NULL THEN RETURN 'no'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO public.list_mail_sends (roster_id, account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (CASE WHEN p_mail = 'R1' THEN p_who END, CASE WHEN p_mail = 'R2' THEN p_who END, v_hash, p_mail, v_today, 'press', 'refused');
    RETURN 'cap';
  END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s LEFT JOIN public.web_leads l ON l.id = s.lead_id
       WHERE (s.addr_hash = v_hash OR lower(trim(l.email)) = v_email) AND s.day_et = v_today AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  INSERT INTO public.list_mail_sends (roster_id, account_id, addr_hash, mail_id, day_et, trigger, status) VALUES (CASE WHEN p_mail = 'R1' THEN p_who END, CASE WHEN p_mail = 'R2' THEN p_who END, v_hash, p_mail, v_today, 'press', 'claimed') RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $f$;

-- The stop link of one email. Kept as a hash, for every list email; the subscription record itself is not touched.
CREATE OR REPLACE FUNCTION public.press_mail_stop(p_send bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_hash text;
BEGIN
  SELECT s.addr_hash INTO v_hash FROM public.list_mail_sends s WHERE s.id = p_send AND s.trigger = 'press';
  IF v_hash IS NULL THEN RETURN 'none'; END IF;
  INSERT INTO public.list_mail_stops (email_hash) VALUES (v_hash) ON CONFLICT DO NOTHING;
  UPDATE public.web_leads l SET unsubscribed_at = coalesce(l.unsubscribed_at, now()) WHERE public.address_hash(l.email) = v_hash;
  RETURN 'done';
END $f$;

-- The address the sign-in page fills in, for the holder of that email's own signed link. 30 days, and only while the row is still the same active one.
CREATE OR REPLACE FUNCTION public.press_mail_address(p_send bigint) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT lower(trim(coalesce(r.email, u.email))) FROM public.list_mail_sends s
    LEFT JOIN public.pro_subscribers r ON r.id = s.roster_id AND r.status = 'active'
    LEFT JOIN auth.users u ON u.id = s.account_id AND u.deleted_at IS NULL
   WHERE s.id = p_send AND s.trigger = 'press' AND s.status IN ('claimed', 'sent') AND s.at > now() - interval '30 days'
     AND public.address_hash(coalesce(r.email, u.email)) = s.addr_hash;
$f$;

-- The console card: counts and a day. `tested` = the operator's own test of this email went out in the last 7 days.
CREATE OR REPLACE FUNCTION public.console_press_mail(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (SELECT jsonb_object_agg(k.id, (SELECT jsonb_build_object('go', count(*) FILTER (WHERE p.stand = 'go'), 'wait', count(*) FILTER (WHERE p.stand = 'wait'), 'done', count(*) FILTER (WHERE p.stand = 'done'),
      'left_today', greatest(0, 200 - (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test'))),
      'last_at', (SELECT max(s.at) FROM public.list_mail_sends s WHERE s.trigger = 'press' AND s.mail_id = k.id AND s.status = 'sent'),
      'tested', EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.mail_id = k.id AND s.status = 'test' AND s.provider_id IS NOT NULL AND s.at > now() - interval '7 days'))
    FROM public.press_mail_people(k.id) p)) FROM (VALUES ('R1'), ('R2')) k(id));
END $f$;
CREATE OR REPLACE FUNCTION public.console_press_mail_reset(p_operator uuid, p_mail text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN PERFORM public.console_require_operator(p_operator); INSERT INTO public.press_mail_resets (mail_id) VALUES (p_mail); END $f$;

REVOKE ALL ON FUNCTION public.press_mail_people(text), public.press_mail_claim(text, uuid, date), public.press_mail_stop(bigint), public.press_mail_address(bigint),
  public.console_press_mail(uuid), public.console_press_mail_reset(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.press_mail_people(text), public.press_mail_claim(text, uuid, date), public.press_mail_stop(bigint), public.press_mail_address(bigint),
  public.console_press_mail(uuid), public.console_press_mail_reset(uuid, text) TO service_role;
GRANT SELECT, INSERT ON public.press_mail_resets TO service_role;
-- CHECK AFTER APPLYING (read-only): SELECT stand, count(*) FROM public.press_mail_people('R1') GROUP BY 1;  SELECT has_function_privilege('anon', 'public.press_mail_people(text)', 'EXECUTE'); -- f
-- ROLLBACK: DROP FUNCTION public.press_mail_claim(text, uuid, date), public.press_mail_stop(bigint), public.press_mail_address(bigint), public.console_press_mail(uuid), public.console_press_mail_reset(uuid, text), public.press_mail_people(text);
--   DROP TABLE public.press_mail_resets. Keep list_mail_stops and the three columns: without them a person who said stop could be mailed again.
