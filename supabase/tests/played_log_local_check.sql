-- WEB-2 section 4: the Played log, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live: it writes plays.
-- sh scripts/sqlcheck/run.sh supabase/migrations/2026_12_17_web2_s4_played_log.sql supabase/tests/played_log_local_check.sql
\set ON_ERROR_STOP 1
INSERT INTO public.pro_entitlements VALUES ('00000000-0000-4000-8000-0000000000a1', 'admin', 'active', NULL);
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
GRANT authenticated TO postgres;
CREATE TEMP TABLE out (k text, ok boolean, said text);
GRANT ALL ON out TO PUBLIC;
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
DO $$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; r text; s record; v_id uuid; n int;
BEGIN
  -- close: earliest cutoff in the part of the day, Eastern
  INSERT INTO out VALUES ('TX midday close = 10:30 ET (Morning, earlier of two)', public.play_close_at(DATE '2026-12-18', 'TX', 'midday') = TIMESTAMP '2026-12-18 10:30' AT TIME ZONE 'America/New_York', public.play_close_at(DATE '2026-12-18', 'TX', 'midday')::text);
  INSERT INTO out VALUES ('fallback midday 11:00 ET', public.play_close_at(DATE '2026-12-18', 'XX', 'midday') = TIMESTAMP '2026-12-18 11:00' AT TIME ZONE 'America/New_York', NULL);
  INSERT INTO out VALUES ('fallback evening 18:00 ET', public.play_close_at(DATE '2026-12-18', 'XX', 'evening') = TIMESTAMP '2026-12-18 18:00' AT TIME ZONE 'America/New_York', NULL);
  INSERT INTO out VALUES ('SC midday Sunday refused', public.play_draw_refusal(DATE '2026-12-20', 'SC', 'midday') = 'That draw is not held on Sunday.', NULL);
  INSERT INTO out VALUES ('GA midday Sunday fine', public.play_draw_refusal(DATE '2026-12-20', 'GA', 'midday') IS NULL, NULL);
  INSERT INTO out VALUES ('unknown stream refused', public.play_draw_refusal(DATE '2026-12-18', 'XX', 'midday') = 'Choose a state from the list.', NULL);
  -- signed out / not Pro
  PERFORM set_config('test.uid', '', false);
  r := pg_temp.try($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', (now() AT TIME ZONE 'America/New_York')::date + 1, 'typed')$q$);
  INSERT INTO out VALUES ('signed out refused', r LIKE '42501%', r);
  PERFORM set_config('test.uid', '00000000-0000-4000-8000-0000000000b2', false);
  r := pg_temp.try($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', (now() AT TIME ZONE 'America/New_York')::date + 1, 'typed')$q$);
  INSERT INTO out VALUES ('Free refused', r LIKE '42501%', r);
  -- Pro
  PERFORM set_config('test.uid', '00000000-0000-4000-8000-0000000000a1', false);
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_today + 1));
  INSERT INTO out VALUES ('Pro tomorrow saved', r = 'OK', r);
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_today + 1));
  INSERT INTO out VALUES ('duplicate refused', r LIKE '%already on your log%', r);
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_today - 1));
  INSERT INTO out VALUES ('yesterday refused', r LIKE '%today or tomorrow%', r);
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_today + 2));
  INSERT INTO out VALUES ('day after tomorrow refused', r LIKE '%today or tomorrow%', r);
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '12', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_today + 1));
  INSERT INTO out VALUES ('two digits refused', r LIKE '%three digits%', r);
  -- every slot today and tomorrow, every stream: saved if and only if the server says open
  n := 0;
  FOR s IN SELECT c.stream, x.d, x.ss FROM (SELECT DISTINCT stream FROM public.draw_cutoffs) c, (SELECT d, ss FROM unnest(ARRAY[v_today, v_today + 1]) d, unnest(ARRAY['midday','evening']) ss) x LOOP
    r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '456', 'any_order', %L, %L, %L, 'typed')$q$, s.stream, s.ss, s.d));
    IF (r = 'OK') <> (now() < public.play_close_at(s.d, s.stream, s.ss) AND public.play_draw_refusal(s.d, s.stream, s.ss) IS NULL) THEN
      INSERT INTO out VALUES ('slot ' || s.stream || ' ' || s.ss || ' ' || s.d, false, r); n := n + 1;
    END IF;
  END LOOP;
  INSERT INTO out VALUES ('every slot: saved iff before its close (156 slots)', n = 0, n::text);
  -- slots list agrees with the close
  INSERT INTO out VALUES ('slots: 4 rows, open = now < close', (SELECT count(*) = 4 AND bool_and((x->>'open')::boolean = (now() < (x->>'close_at')::timestamptz)) FROM jsonb_array_elements(public.member_play_slots('GA')) x), NULL);
  -- closed play: no edit, no delete
  SELECT id INTO v_id FROM public.member_plays WHERE digits = '123' LIMIT 1;
  UPDATE public.member_plays SET created_at = now() - interval '2 hours', updated_at = now() - interval '2 hours', close_at = now() - interval '1 minute' WHERE id = v_id;
  r := pg_temp.try(format($q$SELECT public.member_play_save(%L, '124', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_id, v_today + 1));
  INSERT INTO out VALUES ('edit after close refused', r LIKE '%closed and can no longer%', r);
  r := pg_temp.try(format($q$SELECT public.member_play_delete(%L)$q$, v_id));
  INSERT INTO out VALUES ('delete after close refused', r LIKE '%closed and stays%', r);
  -- the table itself refuses a row written at or after its close
  r := pg_temp.try($q$INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at) VALUES ('00000000-0000-4000-8000-0000000000a1', '789', 'straight', 'GA', 'midday', DATE '2026-12-01', 'typed', now() - interval '1 second')$q$);
  INSERT INTO out VALUES ('table CHECK: written after close refused', r LIKE '23514%', r);
  -- an open play can be edited and removed
  SELECT id INTO v_id FROM public.member_plays WHERE close_at > now() AND deleted_at IS NULL ORDER BY close_at DESC LIMIT 1;
  r := pg_temp.try(format($q$SELECT public.member_play_save(%L, '999', 'straight', 'GA', 'evening', %L, 'typed')$q$, v_id, v_today + 1));
  INSERT INTO out VALUES ('edit before close fine', r = 'OK', r);
  r := pg_temp.try(format($q$SELECT public.member_play_delete(%L)$q$, v_id));
  INSERT INTO out VALUES ('delete before close fine', r = 'OK', r);
  -- grading on read
  INSERT INTO public.histories (date_et, jurisdiction, session, result_digits) VALUES (DATE '2026-12-10', 'FL', 'evening', '312'), (DATE '2026-12-10', 'GA', 'evening', '581'), (DATE '2026-12-10', 'GA', 'evening', '903');
  INSERT INTO out VALUES ('grade straight', public.play_grade('312', 'straight', DATE '2026-12-10', 'FL', 'evening') = 'straight', NULL);
  INSERT INTO out VALUES ('grade straight play, other order = any_order', public.play_grade('123', 'straight', DATE '2026-12-10', 'FL', 'evening') = 'any_order', NULL);
  INSERT INTO out VALUES ('grade any_order play, exact = any_order', public.play_grade('312', 'any_order', DATE '2026-12-10', 'FL', 'evening') = 'any_order', NULL);
  INSERT INTO out VALUES ('grade none', public.play_grade('444', 'straight', DATE '2026-12-10', 'FL', 'evening') = 'none', NULL);
  INSERT INTO out VALUES ('grade second draw of the part of the day', public.play_grade('309', 'any_order', DATE '2026-12-10', 'GA', 'evening') = 'any_order', NULL);
  INSERT INTO out VALUES ('grade pending', public.play_grade('312', 'straight', DATE '2026-12-11', 'FL', 'evening') = 'pending', NULL);
  -- a past play logged before its close, graded on read, listed, shared
  INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at, created_at, updated_at)
  VALUES ('00000000-0000-4000-8000-0000000000a1', '312', 'straight', 'FL', 'evening', DATE '2026-12-10', 'signal', public.play_close_at(DATE '2026-12-10', 'FL', 'evening'), TIMESTAMPTZ '2026-12-10 15:00Z', TIMESTAMPTZ '2026-12-10 15:00Z'),
         ('00000000-0000-4000-8000-0000000000a1', '123', 'straight', 'FL', 'evening', DATE '2026-12-10', 'signal', public.play_close_at(DATE '2026-12-10', 'FL', 'evening') - interval '3 hours', TIMESTAMPTZ '2026-12-10 15:00Z', TIMESTAMPTZ '2026-12-10 15:00Z');
  INSERT INTO out VALUES ('member_plays lists own, graded', (SELECT count(*) FROM public.member_plays(DATE '2026-12-10', DATE '2026-12-10') WHERE grade IN ('straight','any_order')) = 2, NULL);
  INSERT INTO out VALUES ('ticker: nothing while not sharing', (SELECT count(*) FROM public.ticker_plays(DATE '2026-12-10')) = 0, NULL);
  PERFORM public.member_play_share(true);
  INSERT INTO out VALUES ('ticker: shared match shows; a play whose stored close differs from the current close does not', (SELECT count(*) = 1 AND min(digits) = '312' FROM public.ticker_plays(DATE '2026-12-10')), (SELECT string_agg(digits || ' ' || grade || ' ' || tag, ', ') FROM public.ticker_plays(DATE '2026-12-10')));
  INSERT INTO out VALUES ('prefs: shared and asked', (public.member_play_prefs()->>'share')::boolean AND (public.member_play_prefs()->>'asked')::boolean, public.member_play_prefs()::text);
  -- another member sees none of this member's plays
  PERFORM set_config('test.uid', '00000000-0000-4000-8000-0000000000b2', false);
  INSERT INTO out VALUES ('Free sees no plays list', (SELECT count(*) FROM public.member_plays(DATE '2026-12-01', DATE '2026-12-31')) = 0, NULL);
  INSERT INTO out VALUES ('Free sees the shared ticker line', (SELECT count(*) FROM public.ticker_plays(DATE '2026-12-10')) = 1, NULL);
  -- operator console
  INSERT INTO out VALUES ('console: operator only', pg_temp.try($q$SELECT public.console_plays('00000000-0000-4000-8000-0000000000b2')$q$) LIKE '42501%', NULL);
  INSERT INTO out VALUES ('console: 31 days', jsonb_array_length(public.console_plays('00000000-0000-4000-8000-0000000000ff')->'by_day') = 31, NULL);
END $$;
-- grants: anon may call nothing; authenticated may not call the inner functions
SET ROLE anon;
SELECT 'anon member_plays', pg_temp.try($q$SELECT public.member_plays(current_date, current_date)$q$);
SELECT 'anon ticker', pg_temp.try($q$SELECT public.ticker_plays(current_date)$q$);
SELECT 'anon table', pg_temp.try($q$SELECT * FROM public.member_plays$q$);
SET ROLE authenticated;
SELECT 'auth play_close_at', pg_temp.try($q$SELECT public.play_close_at(current_date, 'GA', 'midday')$q$);
SELECT 'auth console_plays', pg_temp.try($q$SELECT public.console_plays(NULL)$q$);
SELECT 'auth table', pg_temp.try($q$SELECT * FROM public.member_plays$q$);
SELECT 'auth slots', pg_temp.try($q$SELECT public.member_play_slots('GA')$q$);
RESET ROLE;
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END, k, said FROM out ORDER BY ok, k;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' FROM out;
