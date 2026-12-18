-- ROSTER-MAIL-1 (Ledger 12/18 12:58 PM ET): one email to Facebook Pro subscribers who have not signed in to the app. DRAFT: not applied;
-- applying it is the operator's own word. Needs 2026_12_18_mail2_list_mail.sql first. Then the functions list-mail and lead-unsubscribe.
--
-- WHO: an ACTIVE row of pro_subscribers whose address has no account that has ever signed in. Never churned, comped, paused or unknown;
--   never an address that said stop to any list email. Worked out at send time, and again for each address under the lock.
-- LIMITS, in the database: once in 7 days and 3 times in all to one address (by its one-way hash, so a re-imported row starts no new count),
--   the 200 a day shared with all list mail, two list emails a day to one address. roster_mail_resets: the operator starts the 3 again;
--   the 7 days still hold.
-- STOP: the link names a SEND, not a person. It puts the hash on list_mail_stops and stops a list row of the same address.
-- Every function is for the service role alone. No browser role reads or writes any of it.

ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS roster_id uuid REFERENCES public.pro_subscribers (id) ON DELETE SET NULL;
ALTER TABLE public.list_mail_sends ADD COLUMN IF NOT EXISTS roster_hash text;   -- the address's one-way hash; never the address
ALTER TABLE public.list_mail_sends DROP CONSTRAINT IF EXISTS list_mail_sends_trigger_check;
ALTER TABLE public.list_mail_sends ADD CONSTRAINT list_mail_sends_trigger_check CHECK (trigger IN ('pro_post', 'allday_post', 'evening_import', 'sunday_import', 'test', 'roster'));
CREATE INDEX IF NOT EXISTS list_mail_sends_roster ON public.list_mail_sends (roster_hash, at) WHERE roster_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.roster_mail_resets (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.roster_mail_resets ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.roster_mail_resets FROM PUBLIC, anon, authenticated;

-- Everyone who has not signed in and has not said stop, with where they stand: 'go', 'wait' (one in the last 7 days) or 'done' (3 already).
CREATE OR REPLACE FUNCTION public.roster_mail_people() RETURNS TABLE (roster_id uuid, email text, name text, hash text, stand text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH r AS (
    SELECT DISTINCT ON (lower(trim(s.email))) s.id, lower(trim(s.email)) AS email, s.facebook_name AS name, public.address_hash(s.email) AS hash
      FROM public.pro_subscribers s
     WHERE s.status = 'active' AND trim(coalesce(s.email, '')) ~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[A-Za-z]{2,}$'
     ORDER BY lower(trim(s.email)), s.created_at
  ), c AS (
    SELECT r.*, (SELECT count(*) FROM public.list_mail_sends m WHERE m.roster_hash = r.hash AND m.status IN ('claimed', 'sent')
                    AND m.at > coalesce((SELECT max(x.at) FROM public.roster_mail_resets x), '-infinity'::timestamptz)) AS had,
           EXISTS (SELECT 1 FROM public.list_mail_sends m WHERE m.roster_hash = r.hash AND m.status IN ('claimed', 'sent') AND m.at > now() - interval '7 days') AS lately
      FROM r
     WHERE r.hash IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE lower(trim(u.email)) = r.email AND u.last_sign_in_at IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM public.list_mail_stops p WHERE p.email_hash = r.hash)
       AND NOT EXISTS (SELECT 1 FROM public.web_leads l WHERE lower(trim(l.email)) = r.email AND l.unsubscribed_at IS NOT NULL)
  )
  SELECT c.id, c.email, c.name, c.hash, CASE WHEN c.had >= 3 THEN 'done' WHEN c.lately THEN 'wait' ELSE 'go' END FROM c;
$f$;

-- Asked BEFORE the mail provider, under the same lock as all list mail:  ok:<send> | cap | two | no (signed in, stopped, churned or at a limit since the list was read) | not_today
CREATE OR REPLACE FUNCTION public.roster_mail_claim(p_roster uuid, p_day date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_hash text; v_email text; v_id bigint;
BEGIN
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  SELECT p.hash, p.email INTO v_hash, v_email FROM public.roster_mail_people() p WHERE p.roster_id = p_roster AND p.stand = 'go';
  IF v_hash IS NULL THEN RETURN 'no'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO public.list_mail_sends (roster_id, roster_hash, mail_id, day_et, trigger, status) VALUES (p_roster, v_hash, 'R1', v_today, 'roster', 'refused');
    RETURN 'cap';
  END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s JOIN public.web_leads l ON l.id = s.lead_id
       WHERE lower(trim(l.email)) = v_email AND s.day_et = v_today AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  INSERT INTO public.list_mail_sends (roster_id, roster_hash, mail_id, day_et, trigger, status) VALUES (p_roster, v_hash, 'R1', v_today, 'roster', 'claimed') RETURNING id INTO v_id;
  RETURN 'ok:' || v_id;
END $f$;

-- The stop link of one email. Kept as a hash, for every list email; the subscription record itself is not touched.
CREATE OR REPLACE FUNCTION public.roster_mail_stop(p_send bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_hash text;
BEGIN
  SELECT s.roster_hash INTO v_hash FROM public.list_mail_sends s WHERE s.id = p_send AND s.trigger = 'roster';
  IF v_hash IS NULL THEN RETURN 'none'; END IF;
  INSERT INTO public.list_mail_stops (email_hash) VALUES (v_hash) ON CONFLICT DO NOTHING;
  UPDATE public.web_leads l SET unsubscribed_at = coalesce(l.unsubscribed_at, now()) WHERE public.address_hash(l.email) = v_hash;
  RETURN 'done';
END $f$;

-- The address the sign-in page fills in, for the holder of that email's own signed link. 30 days, and only while the row is still the same active one.
CREATE OR REPLACE FUNCTION public.roster_mail_address(p_send bigint) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT lower(trim(r.email)) FROM public.list_mail_sends s JOIN public.pro_subscribers r ON r.id = s.roster_id
   WHERE s.id = p_send AND s.trigger = 'roster' AND s.status IN ('claimed', 'sent') AND s.at > now() - interval '30 days'
     AND r.status = 'active' AND public.address_hash(r.email) = s.roster_hash;
$f$;

-- The console card: counts and a day. `tested` = the operator's own test of this email went out in the last 7 days.
CREATE OR REPLACE FUNCTION public.console_roster_mail(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (SELECT jsonb_build_object('go', count(*) FILTER (WHERE p.stand = 'go'), 'wait', count(*) FILTER (WHERE p.stand = 'wait'), 'done', count(*) FILTER (WHERE p.stand = 'done'),
      'left_today', greatest(0, 200 - (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test'))),
      'last_at', (SELECT max(s.at) FROM public.list_mail_sends s WHERE s.trigger = 'roster' AND s.status = 'sent'),
      'tested', EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.mail_id = 'R1' AND s.status = 'test' AND s.provider_id IS NOT NULL AND s.at > now() - interval '7 days'))
    FROM public.roster_mail_people() p);
END $f$;
CREATE OR REPLACE FUNCTION public.console_roster_mail_reset(p_operator uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN PERFORM public.console_require_operator(p_operator); INSERT INTO public.roster_mail_resets DEFAULT VALUES; END $f$;

REVOKE ALL ON FUNCTION public.roster_mail_people(), public.roster_mail_claim(uuid, date), public.roster_mail_stop(bigint), public.roster_mail_address(bigint),
  public.console_roster_mail(uuid), public.console_roster_mail_reset(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.roster_mail_people(), public.roster_mail_claim(uuid, date), public.roster_mail_stop(bigint), public.roster_mail_address(bigint),
  public.console_roster_mail(uuid), public.console_roster_mail_reset(uuid) TO service_role;
GRANT SELECT, INSERT ON public.roster_mail_resets TO service_role;
-- CHECK AFTER APPLYING (read-only): SELECT stand, count(*) FROM public.roster_mail_people() GROUP BY 1;  SELECT has_function_privilege('anon', 'public.roster_mail_people()', 'EXECUTE'); -- f
-- ROLLBACK: DROP FUNCTION public.roster_mail_claim(uuid, date), public.roster_mail_stop(bigint), public.roster_mail_address(bigint), public.console_roster_mail(uuid), public.console_roster_mail_reset(uuid), public.roster_mail_people();
--   DROP TABLE public.roster_mail_resets. Keep list_mail_stops and the two columns: without them a person who said stop could be mailed again.
