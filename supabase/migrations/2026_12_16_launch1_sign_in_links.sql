-- LAUNCH-1 section 2 (Ledger 2026-12-15 11:57 PM) — counting the sign-in links we send, against the provider's 300 a day.
-- APPLIED 2026-12-16 on the operator's yes in the session; history row 20261216153051. Needs 2026_12_15_ops13_console_pro.sql first.
--
--   sign_in_link_hours     one row per hour, with a number. No account, address or device.
--   the trigger            the sign-in service writes confirmation_sent_at / recovery_sent_at only AFTER the mail server took
--                          the message, so each new value is one link sent, from the app, the join host or the console alike.
--                          It can never stop a sign-in: any fault inside it is swallowed.
--   sign_in_links_full()   yes or no, nothing else. Asked by the two sign-in pages ONLY after a send has failed, to choose
--                          between "today's links are all sent" and the plain failure line. It never blocks a send.
--   console_links          today (Eastern), the last 24 hours and the last 7 days, for the console's MEMBERS tab.
-- What it cannot see: mail the provider took and then dropped, and mail sent from the provider's own screens.

CREATE TABLE IF NOT EXISTS public.sign_in_link_hours (
  hour timestamptz PRIMARY KEY,
  n    int NOT NULL DEFAULT 0 CHECK (n >= 0)
);
ALTER TABLE public.sign_in_link_hours ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sign_in_link_hours FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sign_in_link_counted() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v int := 0;
BEGIN
  BEGIN
    IF NEW.confirmation_sent_at IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.confirmation_sent_at IS DISTINCT FROM OLD.confirmation_sent_at) THEN v := v + 1; END IF;
    IF NEW.recovery_sent_at IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.recovery_sent_at IS DISTINCT FROM OLD.recovery_sent_at) THEN v := v + 1; END IF;
    IF v > 0 THEN
      INSERT INTO public.sign_in_link_hours AS h (hour, n) VALUES (date_trunc('hour', now()), v)
      ON CONFLICT (hour) DO UPDATE SET n = h.n + EXCLUDED.n;
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;  -- never stand between a person and their account
  END;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.sign_in_link_counted() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sign_in_link_counted ON auth.users;
CREATE TRIGGER sign_in_link_counted AFTER INSERT OR UPDATE OF confirmation_sent_at, recovery_sent_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sign_in_link_counted();

-- 280, not 300: test mails sent from the provider's own screens use the same 300 and are not in our count.
CREATE OR REPLACE FUNCTION public.sign_in_links_full() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce(sum(h.n), 0) >= 280 FROM public.sign_in_link_hours h WHERE h.hour > now() - interval '24 hours'
$f$;
REVOKE ALL ON FUNCTION public.sign_in_links_full() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sign_in_links_full() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.console_links(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH d AS (SELECT (h.hour AT TIME ZONE 'America/New_York')::date AS day, sum(h.n)::int AS n FROM public.sign_in_link_hours h GROUP BY 1)
    SELECT jsonb_build_object('cap', 300,
      'today', coalesce((SELECT d.n FROM d WHERE d.day = v_today), 0),
      'last_24h', (SELECT coalesce(sum(h.n), 0) FROM public.sign_in_link_hours h WHERE h.hour > now() - interval '24 hours'),
      'by_day', (SELECT jsonb_agg(jsonb_build_object('key', to_char(g.day, 'YYYY-MM-DD'), 'n', coalesce(d.n, 0)) ORDER BY g.day DESC)
                   FROM (SELECT v_today - i AS day FROM generate_series(0, 6) i) g LEFT JOIN d ON d.day = g.day)));
END $f$;
REVOKE ALL ON FUNCTION public.console_links(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_links(uuid) TO service_role;

-- ROLLBACK: DROP TRIGGER sign_in_link_counted ON auth.users; DROP FUNCTION public.sign_in_link_counted(), public.sign_in_links_full(), public.console_links(uuid); DROP TABLE public.sign_in_link_hours;
