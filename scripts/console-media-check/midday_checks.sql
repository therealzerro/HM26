TRUNCATE marketing_reels, operator_log, reel_runs, histories, adaptive_tracking, draw_cutoffs, fake_late, slate_snapshots, workflow_runs;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; i uuid; j jsonb; BEGIN
  INSERT INTO draw_cutoffs VALUES ('FL', '13:00'), ('FL', '21:00'), ('OH', '12:20'), ('WA', '22:00');
  ASSERT reel_midday_why(d) = 'results', 'nothing imported';
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) SELECT 'S' || g, d - k, 'midday', '000', 'x' FROM generate_series(1, 20) g, unnest(ARRAY[7, 14]) k;   -- the usual: 20
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) SELECT 'S' || g, d, 'midday', '000', 'x' FROM generate_series(1, 15) g;
  ASSERT reel_midday_why(d) = 'partial', '15 of 20';
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) VALUES ('FL', d, 'midday', '321', '{1,2,3}'), ('OH', d, 'midday', '555', '{5,5,5}');
  INSERT INTO marketing_reels (reel_date, kind, status, posted_at) VALUES (d, 'midday_free', 'ready', NULL), (d, 'allday_free', 'ready', NULL);   -- never marked posted: no rule asks for it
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

  -- the morning run: boards, then yesterday, in the words the page shows
  ASSERT console_reel_run(op)->>'day_why' = 'boards', 'no board is stored';
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'went through'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'Today''s boards are not stored yet. Run the Daily Workflow first.', SQLERRM; END;
  INSERT INTO slate_snapshots (scope, slate_date, deleted_at) VALUES ('midday', d, NULL), ('allday', d, NULL), ('evening', d, now()); ASSERT reel_day_why(d) = 'boards', 'a replaced board is not stored'; UPDATE slate_snapshots SET deleted_at = NULL;
  ASSERT reel_day_why(d) = 'grades', 'yesterday is not imported';
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'went through'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'Yesterday''s results are not all in and graded yet.', SQLERRM; END;
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) SELECT 'S' || g, d - k, s, '000', 'x' FROM generate_series(1, 10) g, unnest(ARRAY[1, 8]) k, unnest(ARRAY['midday', 'evening']) s;
  INSERT INTO adaptive_tracking (slate_date, scope, result_at) VALUES (d - 1, 'midday', now()), (d - 1, 'allday', now()), (d - 1, 'evening', NULL); ASSERT reel_day_why(d) = 'grades', 'one board not graded'; UPDATE adaptive_tracking SET result_at = now();
  ASSERT reel_day_why(d) IS NULL, 'all in and graded'; DELETE FROM histories WHERE date_et = d - 1 AND session = 'evening' AND jurisdiction IN ('S1', 'S2', 'S3', 'S4'); ASSERT reel_day_why(d) = 'grades', 'six of ten is not whole';
  INSERT INTO histories (jurisdiction, date_et, session, result_digits, comboset_sorted) VALUES ('S1', d - 1, 'evening', '000', 'x'); ASSERT reel_day_why(d) IS NULL, 'seven of ten is, as in the pre-flight';

  -- a run that never began lets go; one that has begun does not
  i := (console_reel_run_start(op)->>'id')::uuid; PERFORM reel_run_mark(i); ASSERT NOT reel_run_give_up(i, 'begin', true) AND reel_run_open() = i, 'it began in the meantime: kept'; ASSERT reel_run_give_up(i, 'lost', false), 'its machine is gone'; ASSERT reel_run_open() IS NULL, 'and the button is free'; UPDATE reel_runs SET pressed_at = pressed_at - interval '1 hour';   -- one transaction has one now()
  i := (console_reel_run_start(op)->>'id')::uuid; ASSERT reel_run_give_up(i, 'begin', true), 'never began'; ASSERT NOT reel_run_give_up(i, 'begin', true), 'once'; j := console_reel_run(op)->'run'; ASSERT j->>'state' = 'failed' AND j->>'stage' = 'begin', 'the card says so';
  PERFORM reel_run_mark(i); PERFORM reel_run_end(i, true, 'done', '[]', ''); ASSERT (SELECT NOT ok AND began_at IS NULL FROM reel_runs WHERE id = i), 'a late machine cannot open it again'; UPDATE reel_runs SET pressed_at = pressed_at - interval '1 hour';

  -- the Daily Workflow: one at a time, never beside a reel run, each step once and in order
  ASSERT (console_workflow(op)->>'boards')::int = 3 AND console_workflow(op)->'run' = 'null', 'no run yet';
  BEGIN PERFORM console_workflow_start(op, false); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'boards made again unasked'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Today''s boards are already stored.%', SQLERRM; END;
  DELETE FROM slate_snapshots; i := (console_workflow_start(op, false)->>'id')::uuid; INSERT INTO slate_snapshots (scope, slate_date) VALUES ('midday', d), ('allday', d), ('evening', d);
  BEGIN PERFORM console_workflow_start(op, true); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'two workflows'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'The Daily Workflow is already running.', SQLERRM; END;
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'reels beside the workflow'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'The Daily Workflow is running%', SQLERRM; END;
  BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'reels beside the workflow'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'The Daily Workflow is running%', SQLERRM; END;
  BEGIN PERFORM console_workflow_step(op, i, 2); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a step was skipped'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'That step%', SQLERRM; END;
  ASSERT console_workflow_step(op, i, 1)->>'day' = d::text, 'the day'; BEGIN PERFORM console_workflow_step(op, i, 1); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a step ran twice'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'That step%', SQLERRM; END;
  j := workflow_step_done(i, 1, false, false, 'Box: failed'); ASSERT j->>'state' = 'going' AND j->>'step' = '1' AND j->>'busy' = 'false', 'step 1 may fail and the run goes on';
  FOR k IN 2..5 LOOP PERFORM console_workflow_step(op, i, k); j := workflow_step_done(i, k, true, false, 'x'); END LOOP; ASSERT j->>'state' = 'failed' AND jsonb_array_length(j->'lines') = 5, 'all five ran, one was not good';
  i := (console_workflow_start(op, true)->>'id')::uuid; FOR k IN 1..5 LOOP PERFORM console_workflow_step(op, i, k); j := workflow_step_done(i, k, true, false, 'x'); END LOOP; ASSERT j->>'state' = 'done', 'done';
  i := (console_workflow_start(op, true)->>'id')::uuid; FOR k IN 1..3 LOOP PERFORM console_workflow_step(op, i, k); j := workflow_step_done(i, k, k < 3, k = 3, 'x'); END LOOP; ASSERT j->>'state' = 'failed' AND j->>'step' = '3', 'grading failed: no board is made';
  BEGIN PERFORM console_workflow_step(op, i, 4); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'boards after a failed grading'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'This run has ended%', SQLERRM; END;
  UPDATE workflow_runs SET pressed_at = pressed_at - interval '1 hour'; i := (console_workflow_start(op, true)->>'id')::uuid; UPDATE workflow_runs SET last_at = now() - interval '5 minutes' WHERE id = i; ASSERT console_workflow(op)->'run'->>'state' = 'stopped' AND workflow_open() IS NULL, 'the page was closed'; i := (console_workflow_start(op, true)->>'id')::uuid; ASSERT (SELECT count(*) FROM workflow_runs WHERE ended_at IS NULL) = 1, 'the old one is closed';
  UPDATE workflow_runs SET ended_at = now(), ok = true WHERE id = i;
  BEGIN PERFORM console_workflow_start(gen_random_uuid(), true); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger started it'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'not the operator', SQLERRM; END;

  -- the two runs never overlap, either way round
  i := (console_reel_run_start(op)->>'id')::uuid; BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'overlap'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A run is already going%', SQLERRM; END;
  ASSERT console_reel_run(op)->>'going' = 'day', 'the morning run'; BEGIN PERFORM console_workflow_start(op, true); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'boards made again under a reel run'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'Reels are being made%', SQLERRM; END; PERFORM reel_run_end(i, true, 'done', '[]', '');
  j := console_reel_midday_start(op); i := (j->>'id')::uuid; ASSERT j->'lanes' = '["verify_midday"]', 'only the one lane'; ASSERT (SELECT lanes = ARRAY['verify_midday'] FROM reel_runs WHERE id = i), 'stored so';
  BEGIN PERFORM console_reel_run_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'overlap'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM LIKE 'A run is already going%', SQLERRM; END;
  PERFORM reel_run_mark(i); j := console_reel_run(op); ASSERT j->>'going' = 'midday' AND j->'midday'->'run'->>'state' = 'running' AND j->'run'->>'state' = 'done', 'each card has its own run';
  INSERT INTO marketing_reels (reel_date, kind) VALUES (d, 'verify_midday'); ASSERT jsonb_array_length(console_reel_run(op)->'midday'->'run'->'made') = 1, 'stored, seen';
  PERFORM reel_run_end(i, true, 'done', '[]', ''); ASSERT reel_midday_why(d) = 'made', 'made'; UPDATE marketing_reels SET status = 'posted', posted_at = now() WHERE kind = 'verify_midday';
  BEGIN PERFORM console_reel_midday_start(op); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a posted reel was made again'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'Already made today.', SQLERRM; END;
  UPDATE reel_runs SET pressed_at = now() - interval '20 minutes' WHERE id = i; UPDATE reel_runs SET ended_at = now() WHERE id = i; ASSERT console_reel_run(op)->'midday'->>'minutes' = '20' AND console_reel_run(op)->'midday'->>'runs' = '1', 'the past run''s length';
  ASSERT 'verify_midday' <> ALL (reel_lanes_missing(d)), 'the morning button never asks for it';
  BEGIN PERFORM console_reel_midday_start(gen_random_uuid()); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger started it'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'not the operator', SQLERRM; END;
  ASSERT (SELECT count(*) FROM pg_proc p WHERE proname ~ 'reel|workflow|boards_stored' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) = 0, 'closed to browsers';
END $$;
SELECT 'midday checks: ok';
