-- ORDER PRO-WEEK-1 (Ledger 12/16 10:18 PM ET; migration freeze lifted for this one by the operator): free Pro for 7 days, launch offer.
-- DRAFT: not applied; the operator applies it.
--
--   1. pro_week_offer          ONE row: when the offer window opens and closes. Empty = off. Changed only by the console.
--   2. pro_week_window()       the window, for anyone (the site and join builds read it at publish time; the reel run too).
--   3. source 'trial'          a new entitlement source; ONE per account, ever (unique index, every status counts).
--   4. member_trial_grant()    on sign-in, inside member_access: in the window, no Pro now, not an operator or test account,
--                              never had one → 7 days of Pro from now. No card, nothing to cancel; is_pro() simply stops
--                              counting it at expires_at. Paid Facebook Pro, roster and operator accounts are never touched.
--   5. member_pro_week()       for the member's own screens: { until } while it runs, { ended } after, else null.
--   6. member_access           the live function (12/16) unchanged, plus the grant after the roster step and one key, pro_week.
--   7. console_pro_week / console_pro_week_set   window and counts by day; open (7 days, closes 11:59 PM ET) or close early.
-- Nothing is deleted when a Pro week ends: plays, tracked numbers and settings stay; Pro-only parts pause.

-- 3. The source. Keeps 'pass' (2026_12_16_ops13c_console_payments.sql, not applied yet; that draft now lists 'trial' too).
ALTER TABLE public.pro_entitlements DROP CONSTRAINT IF EXISTS pro_entitlements_source_check;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pro_entitlements_source_check
  CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview', 'pass', 'trial'));
CREATE UNIQUE INDEX IF NOT EXISTS pro_entitlements_one_trial ON public.pro_entitlements (user_id) WHERE source = 'trial';

-- 1. The window.
CREATE TABLE IF NOT EXISTS public.pro_week_offer (
  id         int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  starts_at  timestamptz,
  ends_at    timestamptz,
  changed_at timestamptz,
  changed_by uuid,
  CONSTRAINT pro_week_offer_window CHECK ((starts_at IS NULL) = (ends_at IS NULL) AND (ends_at IS NULL OR ends_at > starts_at))
);
INSERT INTO public.pro_week_offer (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.pro_week_offer ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_week_offer FROM PUBLIC, anon, authenticated;

-- 2. The window as anyone may read it: the offer is public.
CREATE OR REPLACE FUNCTION public.pro_week_window() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT json_build_object('open', o.starts_at IS NOT NULL AND now() >= o.starts_at AND now() < o.ends_at,
                           'starts_at', o.starts_at, 'ends_at', o.ends_at)
  FROM public.pro_week_offer o WHERE o.id = 1;
$f$;

-- 4. The grant. Never raises: a grant is never worth a member's screen.
CREATE OR REPLACE FUNCTION public.member_trial_grant() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RETURN; END IF;
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.pro_week_offer o WHERE o.id = 1 AND now() >= o.starts_at AND now() < o.ends_at) THEN RETURN; END IF;
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = me) THEN RETURN; END IF;   -- operator and test accounts
    IF public.is_pro(me) THEN RETURN; END IF;                                                          -- Facebook, roster, any Pro now
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (me, 'trial', now(), now() + interval '7 days', 'active', 'Pro week (launch offer)', 'pro_week')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;                                         -- once per account, ever
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;

-- 5. What the member's own screens say.
CREATE OR REPLACE FUNCTION public.member_pro_week() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS (SELECT e.expires_at, e.status FROM public.pro_entitlements e WHERE e.user_id = auth.uid() AND e.source = 'trial'),
  other AS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = auth.uid() AND e.source NOT IN ('trial', 'operator_preview')
              AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()))
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM t) THEN NULL
    WHEN EXISTS (SELECT 1 FROM t WHERE t.status = 'active' AND t.expires_at > now()) AND NOT EXISTS (SELECT 1 FROM other)
      THEN json_build_object('until', (SELECT t.expires_at FROM t))
    WHEN EXISTS (SELECT 1 FROM t WHERE t.expires_at <= now()) AND NOT public.is_pro(auth.uid())
      THEN json_build_object('ended', (SELECT t.expires_at FROM t))
    ELSE NULL END;
$f$;

-- 6. member_access: the live definition (read 2026-12-17), plus the grant after the roster step and the key pro_week.
CREATE OR REPLACE FUNCTION public.member_access()
 RETURNS json
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.member_seen();
  SELECT public.member_roster_pro();
  SELECT public.member_trial_grant();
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
    'boards_today', (SELECT json_object_agg(s.scope, s.word) FROM said s),
    'pro_week', public.member_pro_week()) END;
$function$;

-- 7. Console. Counts only: no account, email or name leaves here.
CREATE OR REPLACE FUNCTION public.console_pro_week(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  WITH tr AS (SELECT e.user_id, e.created_at, e.expires_at FROM public.pro_entitlements e WHERE e.source = 'trial'),
  paid AS (  -- a Pro week that became paid Pro: a later Facebook (roster) entitlement on the same account
    SELECT tr.user_id, min(e.created_at) AS paid_at FROM tr JOIN public.pro_entitlements e ON e.user_id = tr.user_id
    WHERE e.source NOT IN ('trial', 'operator_preview') AND e.created_at >= tr.created_at GROUP BY tr.user_id),
  days AS (SELECT generate_series((SELECT min((tr.created_at AT TIME ZONE 'America/New_York')::date) FROM tr),
                                  (now() AT TIME ZONE 'America/New_York')::date, interval '1 day')::date AS d)
  SELECT jsonb_build_object(
    'window', (SELECT to_jsonb(public.pro_week_window())),
    'started', (SELECT count(*) FROM tr), 'running', (SELECT count(*) FROM tr WHERE tr.expires_at > now()),
    'ended', (SELECT count(*) FROM tr WHERE tr.expires_at <= now()), 'paid', (SELECT count(*) FROM paid),
    'by_day', coalesce((SELECT jsonb_agg(jsonb_build_object('day', days.d,
        'started', (SELECT count(*) FROM tr WHERE (tr.created_at AT TIME ZONE 'America/New_York')::date = days.d),
        'ended', (SELECT count(*) FROM tr WHERE tr.expires_at <= now() AND (tr.expires_at AT TIME ZONE 'America/New_York')::date = days.d),
        'paid', (SELECT count(*) FROM paid WHERE (paid.paid_at AT TIME ZONE 'America/New_York')::date = days.d)) ORDER BY days.d DESC)
      FROM days WHERE days.d IS NOT NULL), '[]'::jsonb)) INTO v;
  RETURN v;
END $f$;

-- Open: from now until 7 days later at 11:59 PM ET. Close: ends now (Pro weeks already started keep their own end).
CREATE OR REPLACE FUNCTION public.console_pro_week_set(p_operator uuid, p_on boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE o public.pro_week_offer; v_open boolean;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  SELECT * INTO o FROM public.pro_week_offer WHERE id = 1 FOR UPDATE;
  v_open := o.starts_at IS NOT NULL AND now() >= o.starts_at AND now() < o.ends_at;
  IF p_on THEN
    IF v_open THEN RAISE EXCEPTION 'The Pro week offer is already open.'; END IF;
    UPDATE public.pro_week_offer SET starts_at = now(),
      ends_at = ((((now() AT TIME ZONE 'America/New_York')::date + 7) + time '23:59') AT TIME ZONE 'America/New_York'),
      changed_at = now(), changed_by = p_operator WHERE id = 1;
  ELSE
    IF NOT v_open THEN RAISE EXCEPTION 'The Pro week offer is already closed.'; END IF;
    UPDATE public.pro_week_offer SET ends_at = greatest(now(), starts_at + interval '1 second'), changed_at = now(), changed_by = p_operator WHERE id = 1;
  END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, 'switch_changed', 'pro_week', trim(p_reason), jsonb_build_object('on', p_on, 'window', public.pro_week_window()));
  RETURN (SELECT to_jsonb(public.pro_week_window()));
END $f$;

REVOKE ALL ON FUNCTION public.pro_week_window(), public.member_trial_grant(), public.member_pro_week(), public.console_pro_week(uuid),
  public.console_pro_week_set(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pro_week_window() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.member_trial_grant(), public.member_pro_week() TO authenticated;
GRANT EXECUTE ON FUNCTION public.console_pro_week(uuid), public.console_pro_week_set(uuid, boolean, text) TO service_role;
DO $g$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_build') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.pro_week_window() TO site_build'; END IF;
END $g$;

-- ROLLBACK (in this order): close the offer first (console). Then
--   member_access: re-run its definition from 2026_12_16_launch1_roster.sql (no grant, no pro_week key);
--   DROP FUNCTION public.console_pro_week_set(uuid, boolean, text), public.console_pro_week(uuid), public.member_pro_week(),
--     public.member_trial_grant(), public.pro_week_window(); DROP TABLE public.pro_week_offer;
--   Pro weeks already granted stay until their own end (rows with source 'trial'); to end them at once:
--     UPDATE public.pro_entitlements SET status = 'revoked' WHERE source = 'trial' AND status = 'active';
