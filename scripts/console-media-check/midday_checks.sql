TRUNCATE marketing_reels, operator_log, reel_runs, histories, adaptive_tracking, draw_cutoffs, fake_late;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; i uuid; j jsonb; BEGIN
  INSERT INTO draw_cutoffs VALUES ('FL', '13:00'), ('FL', '21:00'), ('OH', '12:20'), ('WA', '22:00');
  ASSERT reel_midday_why(d) = 'results', 'nothing imported';
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) SELECT 'S' || g, d - k, 'midday', '000', 'x' FROM generate_series(1, 20) g, unnest(ARRAY[7, 14]) k;   -- the usual: 20
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) SELECT 'S' || g, d, 'midday', '000', 'x' FROM generate_series(1, 15) g;
  ASSERT reel_midday_why(d) = 'partial', '15 of 20';
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) VALUES ('FL', d, 'midday', '321', '{1,2,3}'), ('OH', d, 'midday', '555', '{5,5,5}');
  ASSERT reel_midday_why(d) = 'posted', '17 of 20 is whole; the two morning reels are not marked posted';
  INSERT INTO marketing_reels (reel_date, kind, status, posted_at) VALUES (d, 'midday_free', 'posted', now()), (d, 'allday_free', 'ready', NULL);
  ASSERT reel_midday_why(d) = 'posted', 'one of two'; UPDATE marketing_reels SET status = 'posted', posted_at = now();
  -- the board's own flags say "match"; the stored draws say none. The draws win.
  INSERT INTO adaptive_tracking (slate_date, scope, rank, posted_order, combo_set, hit_box, hit_straight) SELECT d, s, r, '98' || r, '{8,9,' || r || '}', true, true FROM unnest(ARRAY['midday', 'allday']) s, generate_series(1, 6) r;
  ASSERT reel_midday_why(d) = 'results', 'imported, not graded'; UPDATE adaptive_tracking SET result_at = now() WHERE scope = 'midday'; ASSERT reel_midday_why(d) = 'results', 'one board graded'; UPDATE adaptive_tracking SET result_at = now();
  ASSERT reel_midday_why(d) = 'none', 'a stored flag is not a match';
  UPDATE adaptive_tracking SET combo_set = '{1,2,3}' WHERE scope = 'allday' AND rank = 1; ASSERT reel_midday_why(d) = 'none', 'an All-Day match does not open this reel';
  BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'went through'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'No Midday match today. Nothing to make.', SQLERRM; END;
  UPDATE adaptive_tracking SET combo_set = '{1,2,3}', hit_box = false, hit_straight = false WHERE scope = 'midday' AND rank = 2; ASSERT reel_midday_why(d) IS NULL, 'a match no flag knows of';
  INSERT INTO fake_late VALUES ('midday', false, ARRAY['FL|midday'], false); ASSERT reel_midday_why(d) = 'none', 'its one match came before the board'; UPDATE fake_late SET late_draws = ARRAY['OH|midday']; ASSERT reel_midday_why(d) IS NULL, 'another draw was late';
  UPDATE fake_late SET no_marks = true; ASSERT reel_midday_why(d) = 'none', 'a board that carries no marks'; DELETE FROM fake_late;
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) VALUES ('FL', d, 'evening', '111', '{1,1,1}'); ASSERT reel_midday_why(d) = 'evening', 'too late in the day'; DELETE FROM histories WHERE session = 'evening';
  ASSERT console_reel_run(op)->'midday'->>'why' IS NULL AND console_reel_run(op)->'midday'->>'runs' = '0' AND console_reel_run(op)->>'going' IS NULL, 'ready, and no past run to time it by';

  -- the two runs never overlap, either way round
  i := (console_reel_run_start(op)->>'id')::uuid; BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'overlap'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A run is already going%', SQLERRM; END;
  ASSERT console_reel_run(op)->>'going' = 'day', 'the morning run'; PERFORM reel_run_end(i, true, 'done', '[]', '');
  j := console_reel_midday_start(op); i := (j->>'id')::uuid; ASSERT j->'lanes' = '["verify_midday"]', 'only the one lane'; ASSERT (SELECT lanes = ARRAY['verify_midday'] FROM reel_runs WHERE id = i), 'stored so';
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'overlap'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A run is already going%', SQLERRM; END;
  PERFORM reel_run_mark(i); j := console_reel_run(op); ASSERT j->>'going' = 'midday' AND j->'midday'->'run'->>'state' = 'running' AND j->'run'->>'state' = 'done', 'each card has its own run';
  INSERT INTO marketing_reels (reel_date, kind) VALUES (d, 'verify_midday'); ASSERT jsonb_array_length(console_reel_run(op)->'midday'->'run'->'made') = 1, 'stored, seen';
  PERFORM reel_run_end(i, true, 'done', '[]', ''); ASSERT reel_midday_why(d) = 'made', 'made'; UPDATE marketing_reels SET status = 'posted', posted_at = now() WHERE kind = 'verify_midday';
  BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a posted reel was made again'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'Already made today.', SQLERRM; END;
  UPDATE reel_runs SET pressed_at = now() - interval '20 minutes' WHERE id = i; UPDATE reel_runs SET ended_at = now() WHERE id = i; ASSERT console_reel_run(op)->'midday'->>'minutes' = '20' AND console_reel_run(op)->'midday'->>'runs' = '1', 'the past run''s length';
  ASSERT 'verify_midday' <> ALL (reel_lanes_missing(d)), 'the morning button never asks for it';
  BEGIN PERFORM console_reel_midday_start(gen_random_uuid()); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger started it'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'not the operator', SQLERRM; END;
  ASSERT (SELECT count(*) FROM pg_proc p WHERE proname ~ 'reel' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) = 0, 'closed to browsers';
END $$;
SELECT 'midday checks: ok';
