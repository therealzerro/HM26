TRUNCATE marketing_reels, operator_log, reel_runs; DELETE FROM storage.objects;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; k text := to_char(d, 'YYYYMMDD'); j jsonb; i uuid; BEGIN
  ASSERT (SELECT NOT public AND allowed_mime_types = '{image/png}' FROM storage.buckets WHERE id = 'operator-briefs'), 'private, pictures only';
  ASSERT console_reels(op, d)->'briefs' = '[]', 'no brief yet';
  INSERT INTO storage.objects (bucket_id, name) VALUES ('operator-briefs', k || '/free.png'), ('operator-briefs', k || '/pro.png'), ('operator-briefs', '20200101/pro.png'), ('operator-briefs', k || '/ops.png'), ('marketing-reels', k || '/pro.png');
  j := console_reels(op, d)->'briefs'; ASSERT jsonb_array_length(j) = 2 AND j->0->>'tier' = 'pro' AND j->1->>'tier' = 'free' AND j->0->>'path' = k || '/pro.png', 'the day''s two, Pro first';
  ASSERT console_reels(op, d) ?& ARRAY['day', 'days', 'pdf', 'reels', 'briefs'], 'the rest as before';
  BEGIN PERFORM console_reels(gen_random_uuid(), d); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger read it'; EXCEPTION WHEN raise_exception THEN NULL; END;
  INSERT INTO marketing_reels (reel_date, kind, status, updated_at) VALUES (d - 1, 'verify', 'ready', now() - interval '2 hours');
  i := (console_reel_run_start(op)->>'id')::uuid; UPDATE reel_runs SET pressed_at = now() - interval '30 minutes' WHERE id = i; PERFORM reel_run_mark(i);
  j := console_reel_run(op)->'run'; ASSERT j->'made' = '[]' AND jsonb_array_length(j->'lanes') > 0, 'nothing made yet; an older reel is not counted';
  INSERT INTO marketing_reels (reel_date, kind, status, updated_at) VALUES (d, 'allday_pro', 'ready', now() - interval '5 minutes'), (d, 'allday_free', 'ready', now());
  j := console_reel_run(op)->'run'; ASSERT jsonb_array_length(j->'made') = 2 AND j->'made'->0->>'kind' = 'allday_pro', 'two made, in order';
  PERFORM reel_run_end(i, true, 'done', '[]', ''); ASSERT console_reel_run(op)->'run'->'made' = '[]' AND console_reel_run(op)->'run'->>'state' = 'done', 'over';
  ASSERT NOT has_function_privilege('anon', 'console_reels(uuid,date)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'console_reel_run(uuid)', 'EXECUTE'), 'closed to the browser';
  RAISE WARNING 'CHECKS 2: ALL PASS';
END $$;
