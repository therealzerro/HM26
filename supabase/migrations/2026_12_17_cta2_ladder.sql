-- CTA-2 items 2, 3 and 4 (Ledger 12/16 11:13 PM ET): the ladder and its limits. DRAFT. NOT APPLIED: applying it is the operator's own word.
-- Needs (all applied): 2026_12_17_web2_s4_played_log.sql, 2026_12_17_pro_week_calendar_days.sql, 2026_12_17_profile1_support.sql.
-- Apply BEFORE the member web build that uses it. Safe under the build that is live now: nothing that build calls is refused.
--
--   member_ladder()            THE limits, one place on the server. constants/ladder.ts is its mirror; __tests__/ladder.test.ts fails when they differ.
--   Played log                 Free may log plays now. Free reads back 7 days (today and the 6 before it); older plays are KEPT, not deleted, and
--                              return with Pro. Every close and grade rule is unchanged.
--   member_tracked             tracked numbers. Free: 3, in the member's own state. Pro: 50, any one state or every state. A number over the
--                              Free limit after Pro ends is kept and paused, never deleted.
--   member_track_add / _remove / member_tracked_list      the member's own rows only. The list carries the draws of the last 7 days that came
--                              out AFTER tracking began (the draw's cutoff must be later than the tracking), exact order marked.
--   member_number_draws(n)     the draws of one number. Free: own state, 45 days. Pro: every state, the full history.
--   member_results             Free: the last 45 days (was 400 for every signed-in member). Pro: unchanged.
--   member_ladder_facts()      the member's own real counts, for the line at the top of the Pro sheet.
--   Pro week                   after the launch window has closed, a member's first logged play starts it (once per account, the same unique row).
--                              Its length is member_ladder().trial_days: 7 now, 14 is the test Ledger plans after 400 Pro weeks.
--
-- LEDGER CHECK: item 2 gives Free "all-state results" and also "search in your own state, 45 days"; the earlier ruling closed member_results to
--   "own state, 45 days". Built: results by DAY stay open for every state for 45 days (the graded record is counted from them); SEARCH by number
--   is own state, 45 days.

CREATE OR REPLACE FUNCTION public.member_ladder() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$
  SELECT '{"log_days": 7, "tracked_free": 3, "tracked_pro": 50, "search_days": 45, "trial_days": 7}'::jsonb;
$f$;

-- The first day of the log this member may read.
CREATE OR REPLACE FUNCTION public.member_log_from() RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE WHEN auth.uid() IS NULL THEN 'infinity'::date WHEN public.is_pro(auth.uid()) THEN '-infinity'::date
              ELSE (now() AT TIME ZONE 'America/New_York')::date - (public.member_ladder() ->> 'log_days')::int + 1 END;
$f$;

-- The Pro week: in the launch window at sign-in (as before); its length now comes from the ladder.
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
              ((((now() AT TIME ZONE 'America/New_York')::date + (public.member_ladder() ->> 'trial_days')::int - 1) + time '23:59') AT TIME ZONE 'America/New_York'),   -- day 7, 11:59 PM ET
              'active', 'Pro week (launch offer)', 'pro_week')
      ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING;                                         -- once per account, ever
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $f$;

-- After the window has closed: the first logged play starts it. True when this play did. Never raises.
CREATE OR REPLACE FUNCTION public.member_first_play_grant(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_n int := 0;
BEGIN
  BEGIN
    IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.pro_week_offer o WHERE o.id = 1 AND o.ends_at IS NOT NULL AND now() >= o.ends_at) THEN RETURN false; END IF;
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user) THEN RETURN false; END IF;
    IF public.is_pro(p_user) THEN RETURN false; END IF;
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

-- Played log: the three functions of 2026_12_17_web2_s4_played_log.sql with the Pro rule taken out and the 7 days put in.
CREATE OR REPLACE FUNCTION public.member_play_save(p_id uuid, p_digits text, p_kind text, p_stream text, p_session text, p_date date, p_source text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE
  v_user uuid := auth.uid(); v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_close timestamptz; v_old public.member_plays; v_no text; v_id uuid; v_week boolean := false;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_digits, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'Enter three digits.'; END IF;
  IF p_kind NOT IN ('straight', 'any_order') THEN RAISE EXCEPTION 'Choose straight or any order.'; END IF;
  IF p_source NOT IN ('signal', 'number_book', 'typed') THEN RAISE EXCEPTION 'bad request'; END IF;
  IF p_date IS NULL OR p_date < v_today OR p_date > v_today + 1 THEN RAISE EXCEPTION 'Choose today or tomorrow.'; END IF;
  v_no := public.play_draw_refusal(p_date, p_stream, p_session);
  IF v_no IS NOT NULL THEN RAISE EXCEPTION '%', v_no; END IF;
  v_close := public.play_close_at(p_date, p_stream, p_session);
  IF now() >= v_close THEN RAISE EXCEPTION 'This draw is closed. Plays close at the draw''s cutoff.'; END IF;
  IF p_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.member_plays WHERE id = p_id AND user_id = v_user AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'That play is not on your log.'; END IF;
    IF now() >= v_old.close_at THEN RAISE EXCEPTION 'This play is closed and can no longer be changed.'; END IF;
  END IF;
  IF (SELECT count(*) FROM public.member_plays WHERE user_id = v_user AND draw_date = p_date AND deleted_at IS NULL AND id IS DISTINCT FROM p_id) >= 100 THEN
    RAISE EXCEPTION 'The log holds 100 plays a day.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.member_plays WHERE user_id = v_user AND digits = p_digits AND kind = p_kind AND jurisdiction = p_stream
             AND session = p_session AND draw_date = p_date AND deleted_at IS NULL AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'That play is already on your log.';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at)
    VALUES (v_user, p_digits, p_kind, p_stream, p_session, p_date, p_source, v_close) RETURNING id INTO v_id;
    v_week := public.member_first_play_grant(v_user);
  ELSE
    UPDATE public.member_plays SET digits = p_digits, kind = p_kind, jurisdiction = p_stream, session = p_session, draw_date = p_date,
           close_at = v_close, updated_at = now() WHERE id = p_id RETURNING id INTO v_id;
  END IF;
  RETURN jsonb_build_object('id', v_id, 'close_at', v_close, 'pro_week', v_week);
END $f$;

CREATE OR REPLACE FUNCTION public.member_play_delete(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_close timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  SELECT close_at INTO v_close FROM public.member_plays WHERE id = p_id AND user_id = auth.uid() AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That play is not on your log.'; END IF;
  IF now() >= v_close THEN RAISE EXCEPTION 'This play is closed and stays on your log.'; END IF;
  UPDATE public.member_plays SET deleted_at = now() WHERE id = p_id;
END $f$;

CREATE OR REPLACE FUNCTION public.member_plays(p_from date, p_to date)
RETURNS TABLE (id uuid, digits text, kind text, jurisdiction text, session text, draw_date date, source text, close_at timestamptz,
               open boolean, grade text, results text[], created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT p.id, p.digits, p.kind, p.jurisdiction, p.session, p.draw_date, p.source, p.close_at, now() < p.close_at,
         public.play_grade(p.digits, p.kind, p.draw_date, p.jurisdiction, p.session),
         ARRAY(SELECT h.result_digits FROM public.histories h WHERE h.date_et = p.draw_date AND h.jurisdiction = p.jurisdiction
               AND h.session = p.session AND h.result_digits ~ '^[0-9]{3}$' ORDER BY h.created_at),
         p.created_at
  FROM public.member_plays p
  WHERE auth.uid() IS NOT NULL AND p.user_id = auth.uid() AND p.deleted_at IS NULL
    AND p.draw_date BETWEEN greatest(p_from, public.member_log_from()) AND p_to AND p_to - p_from <= 400
  ORDER BY p.draw_date DESC, p.session DESC, p.created_at DESC;
$f$;

-- Tracked numbers.
CREATE TABLE IF NOT EXISTS public.member_tracked (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  digits        text NOT NULL CHECK (digits ~ '^[0-9]{3}$'),
  jurisdiction  text,                                    -- null = every state (Pro)
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS member_tracked_one ON public.member_tracked (user_id, digits, coalesce(jurisdiction, '*'));
ALTER TABLE public.member_tracked ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.member_tracked FROM PUBLIC, anon, authenticated;

-- Which rows count now. Pro: all. Free: the first 3 in the member's own state; the rest are kept and paused.
CREATE OR REPLACE FUNCTION public.member_tracked_on(p_user uuid) RETURNS TABLE (id uuid, digits text, jurisdiction text, created_at timestamptz, active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH me AS (SELECT public.is_pro(p_user) AS pro, (SELECT p.home_stream FROM public.profiles p WHERE p.user_id = p_user) AS home)
  SELECT t.id, t.digits, t.jurisdiction, t.created_at,
         me.pro OR (t.jurisdiction IS NOT DISTINCT FROM me.home AND me.home IS NOT NULL
                    AND row_number() OVER (PARTITION BY t.jurisdiction ORDER BY t.created_at, t.id) <= (public.member_ladder() ->> 'tracked_free')::int)
  FROM public.member_tracked t, me WHERE t.user_id = p_user;
$f$;

-- Add one. A limit is an answer, not an error: {ok:false, why:'count'|'state'|'home'}.
CREATE OR REPLACE FUNCTION public.member_track_add(p_digits text, p_stream text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_pro boolean; v_home text; v_n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_digits, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'Enter three digits.'; END IF;
  IF p_stream IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = p_stream)
     AND NOT EXISTS (SELECT 1 FROM public.histories h WHERE h.jurisdiction = p_stream AND h.date_et > (now() AT TIME ZONE 'America/New_York')::date - 30)
    THEN RAISE EXCEPTION 'Choose a state from the list.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('member_tracked:' || me::text));   -- two taps at once may not pass the limit together
  v_pro := public.is_pro(me);
  SELECT p.home_stream INTO v_home FROM public.profiles p WHERE p.user_id = me;
  IF EXISTS (SELECT 1 FROM public.member_tracked t WHERE t.user_id = me AND t.digits = p_digits AND t.jurisdiction IS NOT DISTINCT FROM p_stream) THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  IF NOT v_pro THEN
    IF v_home IS NULL THEN RETURN jsonb_build_object('ok', false, 'why', 'home'); END IF;
    IF p_stream IS DISTINCT FROM v_home THEN RETURN jsonb_build_object('ok', false, 'why', 'state'); END IF;
    SELECT count(*) INTO v_n FROM public.member_tracked t WHERE t.user_id = me AND t.jurisdiction = v_home;
    IF v_n >= (public.member_ladder() ->> 'tracked_free')::int THEN RETURN jsonb_build_object('ok', false, 'why', 'count'); END IF;
  ELSE
    SELECT count(*) INTO v_n FROM public.member_tracked t WHERE t.user_id = me;
    IF v_n >= (public.member_ladder() ->> 'tracked_pro')::int THEN RETURN jsonb_build_object('ok', false, 'why', 'full'); END IF;
  END IF;
  INSERT INTO public.member_tracked (user_id, digits, jurisdiction) VALUES (me, p_digits, p_stream);
  RETURN jsonb_build_object('ok', true);
END $f$;

CREATE OR REPLACE FUNCTION public.member_track_remove(p_id uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  WITH x AS (DELETE FROM public.member_tracked t WHERE t.id = p_id AND t.user_id = auth.uid() RETURNING 1)
  SELECT jsonb_build_object('ok', (SELECT count(*) FROM x) = 1);
$f$;

-- The list, newest first, each with its draws of the last 7 days that were still to come when tracking began. Paused rows carry none.
CREATE OR REPLACE FUNCTION public.member_tracked_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS (SELECT o.*, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(o.digits, '') c) AS mine FROM public.member_tracked_on(auth.uid()) o),
  h AS MATERIALIZED (   -- one pass over the week's draws
    SELECT x.date_et, x.jurisdiction, x.session, x.result_digits, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(x.result_digits, '') c) AS ds
    FROM public.histories x WHERE auth.uid() IS NOT NULL AND x.jurisdiction IS NOT NULL AND x.session IN ('midday', 'evening')
      AND x.date_et > (now() AT TIME ZONE 'America/New_York')::date - 7 AND x.result_digits ~ '^[0-9]{3}$')
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'digits', t.digits, 'jurisdiction', t.jurisdiction, 'since', t.created_at, 'active', t.active,
    'draws', CASE WHEN t.active THEN coalesce((SELECT jsonb_agg(jsonb_build_object('date', h.date_et, 'stream', h.jurisdiction, 'session', h.session, 'digits', h.result_digits)
                                                                ORDER BY h.date_et DESC, h.session, h.jurisdiction)
        FROM h WHERE h.ds = t.mine AND (t.jurisdiction IS NULL OR h.jurisdiction = t.jurisdiction)
          AND public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at), '[]'::jsonb) ELSE '[]'::jsonb END)
    ORDER BY t.created_at DESC, t.id), '[]'::jsonb) FROM t;
$f$;

-- Search by number.
CREATE OR REPLACE FUNCTION public.member_number_draws(p_digits text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_pro boolean; v_home text; v_from date; v_set text; v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_digits, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'Enter three digits.'; END IF;
  v_pro := public.is_pro(me);
  SELECT p.home_stream INTO v_home FROM public.profiles p WHERE p.user_id = me;
  IF NOT v_pro AND v_home IS NULL THEN RETURN jsonb_build_object('pro', false, 'need_state', true); END IF;
  v_from := CASE WHEN v_pro THEN (SELECT min(h.date_et) FROM public.histories h WHERE h.jurisdiction IS NOT NULL) ELSE v_today - (public.member_ladder() ->> 'search_days')::int + 1 END;
  v_set := (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(p_digits, '') c);
  RETURN (WITH d AS (
      SELECT h.date_et, h.jurisdiction, h.session, h.result_digits FROM public.histories h
      WHERE h.jurisdiction IS NOT NULL AND (v_pro OR h.jurisdiction = v_home) AND h.date_et BETWEEN v_from AND v_today AND h.result_digits ~ '^[0-9]{3}$'
        AND (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(h.result_digits, '') c) = v_set)
    SELECT jsonb_build_object('pro', v_pro, 'stream', CASE WHEN v_pro THEN NULL ELSE v_home END, 'from', v_from, 'n', (SELECT count(*) FROM d),
      'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('date_et', x.date_et, 'jurisdiction', x.jurisdiction, 'session', x.session, 'result_digits', x.result_digits)
                                         ORDER BY x.date_et DESC, x.session, x.jurisdiction)
                        FROM (SELECT * FROM d ORDER BY d.date_et DESC, d.session, d.jurisdiction LIMIT 300) x), '[]'::jsonb)));
END $f$;

-- Results by day: Free 45 days, Pro as before. Same name, arguments and grants.
CREATE OR REPLACE FUNCTION public.member_results(p_from date, p_to date, p_stream text DEFAULT NULL)
RETURNS TABLE (date_et date, jurisdiction text, game text, session text, result_digits text, comboset_sorted text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
  SELECT h.date_et, h.jurisdiction, h.game, h.session, h.result_digits, h.comboset_sorted
  FROM public.histories h
  WHERE auth.uid() IS NOT NULL
    AND h.jurisdiction IS NOT NULL
    AND h.date_et BETWEEN p_from AND p_to
    AND p_to - p_from <= 400
    AND (public.is_pro(auth.uid()) OR h.date_et >= (now() AT TIME ZONE 'America/New_York')::date - (public.member_ladder() ->> 'search_days')::int)   -- the record's own Free floor (member_history_from)
    AND (p_stream IS NULL OR h.jurisdiction = p_stream);
$f$;

-- The member's own counts, for the top line of the Pro sheet. Nothing about a match or a miss is in it.
CREATE OR REPLACE FUNCTION public.member_ladder_facts() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH d AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today),
  p AS (SELECT m.draw_date, m.jurisdiction FROM public.member_plays m WHERE m.user_id = auth.uid() AND m.deleted_at IS NULL),
  wk AS (SELECT p.* FROM p, d WHERE p.draw_date > d.today - 7),
  top AS (SELECT wk.jurisdiction, count(*) AS n FROM wk GROUP BY wk.jurisdiction ORDER BY count(*) DESC, wk.jurisdiction LIMIT 1)
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'plays_week', (SELECT count(*) FROM wk), 'week_state', (SELECT top.jurisdiction FROM top), 'week_state_n', (SELECT top.n FROM top),
    'plays_kept', (SELECT count(*) FROM p, d WHERE p.draw_date < d.today - (public.member_ladder() ->> 'log_days')::int + 1),
    'tracked', (SELECT count(*) FROM public.member_tracked t WHERE t.user_id = auth.uid()),
    'home', (SELECT x.home_stream FROM public.profiles x WHERE x.user_id = auth.uid())) END;
$f$;

-- The console's member page and the delete count this table too (the rows go with the account, by cascade).
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out jsonb := '{}'::jsonb; v_n bigint; v_email text; t text;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user;
  FOREACH t IN ARRAY ARRAY['profiles', 'pro_entitlements', 'pro_claims', 'member_signal_checks', 'member_signup_source', 'orders', 'member_plays', 'member_play_prefs', 'member_support', 'member_tracked'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN v_n := 0;
    ELSE EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; END IF;
    v_out := v_out || jsonb_build_object(t, v_n);
  END LOOP;
  IF to_regclass('public.web_leads') IS NULL THEN v_n := 0;
  ELSE EXECUTE 'SELECT count(*) FROM public.web_leads WHERE email = $1' INTO v_n USING v_email; END IF;
  RETURN v_out || jsonb_build_object('web_leads', v_n);
END $f$;

REVOKE ALL ON FUNCTION public.member_ladder(), public.member_log_from(), public.member_first_play_grant(uuid), public.member_tracked_on(uuid), public.member_track_add(text, text),
  public.member_track_remove(uuid), public.member_tracked_list(), public.member_number_draws(text), public.member_ladder_facts(), public.member_personal_counts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_ladder(), public.member_track_add(text, text), public.member_track_remove(uuid), public.member_tracked_list(),
  public.member_number_draws(text), public.member_ladder_facts() TO authenticated, service_role;

-- CHECK AFTER APPLYING (read-only): SELECT public.member_ladder(); as anon: SELECT public.member_tracked_list(); -- permission denied
--   SELECT count(*) FROM public.member_tracked;  -- 0
-- ROLLBACK: re-run member_play_save, member_play_delete and member_plays from 2026_12_17_web2_s4_played_log.sql, member_trial_grant from
--   2026_12_17_pro_week_calendar_days.sql, member_results from 2026_12_14_mkt108_m5f_results_open_boards_today.sql, member_personal_counts from
--   2026_12_17_profile1_support.sql; then DROP FUNCTION public.member_ladder_facts(), public.member_number_draws(text), public.member_tracked_list(),
--   public.member_track_remove(uuid), public.member_track_add(text, text), public.member_tracked_on(uuid), public.member_first_play_grant(uuid),
--   public.member_log_from(), public.member_ladder(); DROP TABLE public.member_tracked;
