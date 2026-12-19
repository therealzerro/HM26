TRUNCATE marketing_reels, operator_log, reel_runs;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; j jsonb; i uuid; BEGIN
  ASSERT reel_lanes_missing(d) = '{verify,allday,midday,evening,record}', 'all missing'; ASSERT reel_run_open() IS NULL, 'none open';
  INSERT INTO marketing_reels (reel_date, kind, status) VALUES (d - 1, 'verify', 'posted'), (d, 'allday_pro', 'ready'), (d, 'midday_pro', 'posted'), (d, 'midday_free', 'ready'), (d, 'record_public', 'ready');
  ASSERT reel_lanes_missing(d) = '{allday,evening,record}', 'half a lane is missing; a record dated today is not the day''s';
  j := console_reel_run_start(op); i := (j->>'id')::uuid; ASSERT j->'lanes' = '["allday","evening","record"]', 'only the missing'; ASSERT reel_run_open() = i, 'open';
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'second press went through'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A run is already going%', SQLERRM; END;
  ASSERT console_reel_run(op)->'run'->>'state' = 'started', 'started'; PERFORM reel_run_mark(i); ASSERT console_reel_run(op)->'run'->>'state' = 'running', 'running';
  PERFORM reel_run_end(i, false, 'data', '[]', repeat('x', 9000)); ASSERT reel_run_open() IS NULL, 'closed'; j := console_reel_run(op)->'run'; ASSERT j->>'state' = 'failed' AND j->>'stage' = 'data' AND length(j->>'said') = 6000, 'failed with its words';
  PERFORM reel_run_end(i, true, 'done', '[]', ''); ASSERT console_reel_run(op)->'run'->>'state' = 'failed', 'an end is final';
  j := console_reel_run_start(op); i := (j->>'id')::uuid; UPDATE reel_runs SET pressed_at = now() - interval '101 minutes' WHERE id = i; UPDATE reel_runs SET pressed_at = now() - interval '5 hours' WHERE id <> i;
  ASSERT reel_run_open() IS NULL AND console_reel_run(op)->'run'->>'stage' = 'silent', 'a run that never reported closes by itself';
  INSERT INTO marketing_reels (reel_date, kind) VALUES (d, 'allday_free'), (d, 'evening_pro'), (d, 'evening_free'), (d - 1, 'record_public');
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'made twice'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Today%already made.', SQLERRM; END;
  BEGIN PERFORM console_reel_run_start(gen_random_uuid()); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger started it'; EXCEPTION WHEN raise_exception THEN NULL; END;
  ASSERT (SELECT count(*) FROM pg_proc p WHERE proname ~ 'reel' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) = 0 AND NOT has_table_privilege('anon', 'reel_runs', 'SELECT'), 'closed to the browser';
  RAISE WARNING 'RUN CHECKS: ALL PASS';
END $$;
