-- PRO-WEEK-1, Ledger 12/16 11:57 PM (PRO2 Q2): the Pro week is 7 CALENDAR days in Eastern time, ending 11:59 PM ET on day 7
-- (day 1 = the day of the first sign-in). Replaces 7 x 24 h. Only member_trial_grant changes; privileges are kept by
-- CREATE OR REPLACE. Pro weeks already granted keep their own end (there are none: the window has not opened).
-- Local check: sh scripts/sqlcheck/run.sh supabase/tests/pro_week_local_stubs.sql supabase/migrations/2026_12_17_pro_week_1.sql \
--   supabase/migrations/2026_12_17_pro_week_calendar_days.sql supabase/tests/pro_week_local_check.sql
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
      VALUES (me, 'trial', now(),
              ((((now() AT TIME ZONE 'America/New_York')::date + 6) + time '23:59') AT TIME ZONE 'America/New_York'),   -- day 7, 11:59 PM ET
              'active', 'Pro week (launch offer)', 'pro_week')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;                                         -- once per account, ever
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;
