TRUNCATE marketing_reels, operator_log, reel_runs, workflow_runs, audit_logs, social_posts; DELETE FROM storage.objects;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; j jsonb; BEGIN
  -- sizes on the Reels page
  INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('marketing-reels', 'a/1.mp4', '{"size": 6291456}'), ('operator-briefs', to_char(d, 'YYYYMMDD') || '/pro.png', '{"size": 800000}');
  INSERT INTO marketing_reels (reel_date, kind, video_path) VALUES (d, 'allday_free', 'a/1.mp4'), (d, 'allday_pro', 'a/gone.mp4'); j := console_reels(op, d);
  ASSERT (SELECT x->>'bytes' = '6291456' AND x->>'video' = 'a/1.mp4' FROM jsonb_array_elements(j->'reels') x WHERE x->>'kind' = 'allday_free'), 'a reel says its size'; ASSERT (SELECT x->>'bytes' IS NULL AND x->>'video' IS NULL FROM jsonb_array_elements(j->'reels') x WHERE x->>'kind' = 'allday_pro'), 'a file that is gone has none';
  ASSERT j->'briefs'->0->>'bytes' = '800000', 'a brief too'; ASSERT j ?& ARRAY['day', 'days', 'pdf', 'reels', 'briefs'], 'the rest as before';
  TRUNCATE marketing_reels; DELETE FROM storage.objects;
  -- an empty week: noughts, no guess
  j := console_week(op, '2026-12-19', '2026-12-25'); ASSERT j->'imports' = '{"all": 0, "console": 0}' AND j->'runs'->>'minutes' IS NULL AND j->'posted' = '[]' AND j->>'shared' = '0', 'empty';
  -- Eastern days: the last second of Friday is in, the first of Saturday and the last of the Friday before are out
  INSERT INTO audit_logs (action, target, created_at) SELECT 'import_ledger', 'evening', t::timestamptz FROM unnest(ARRAY['2026-12-19 04:59:59+00', '2026-12-19 05:00:00+00', '2026-12-26 04:59:59+00', '2026-12-26 05:00:00+00']) t;
  INSERT INTO operator_log (operator_id, action, at) VALUES (op, 'results_imported', '2026-12-20 12:00+00'), (op, 'reel_posted', '2026-12-20 13:00+00'), (op, 'reel_unposted', '2026-12-20 13:00+00'), (op, 'reel_posted', '2026-12-27 13:00+00');
  INSERT INTO audit_logs (action, target, created_at) VALUES ('rebuild_datasets_zk6', '2026-12-20-apply', '2026-12-20 12:00+00'), ('rebuild_datasets_zk6', '2026-12-20-dry', '2026-12-20 12:00+00'), ('rebuild_pair_datasets_zk6', '2026-12-20-apply', '2026-12-20 12:00+00');
  INSERT INTO workflow_runs (day_et, operator_id, pressed_at, step) VALUES ('2026-12-20', op, '2026-12-20 12:00+00', 5), ('2026-12-21', op, '2026-12-21 12:00+00', 0);
  INSERT INTO reel_runs (day_et, lanes, operator_id, pressed_at, began_at, ended_at) VALUES ('2026-12-20', '{allday,record}', op, '2026-12-20 12:00+00', '2026-12-20 12:01+00', '2026-12-20 12:31+00'), ('2026-12-20', '{verify_midday}', op, '2026-12-20 21:00+00', '2026-12-20 21:01+00', '2026-12-20 21:21+00'), ('2026-12-21', '{allday}', op, '2026-12-21 12:00+00', NULL, '2026-12-21 12:05+00');
  INSERT INTO marketing_reels (reel_date, kind, created_at, posted_at, status) VALUES ('2026-12-20', 'allday_free', '2026-12-20 12:20+00', '2026-12-20 13:00+00', 'posted'), ('2026-12-20', 'record_public', '2026-12-20 12:20+00', NULL, 'ready'), ('2026-12-19', 'verify_midday', '2026-12-20 21:20+00', NULL, 'ready');
  INSERT INTO storage.objects (bucket_id, name) VALUES ('marketing-reels', 'captions/20261220.pdf'), ('marketing-reels', 'captions/20261226.pdf'), ('operator-briefs', 'captions/20261220.pdf');
  INSERT INTO social_posts (tier, kind, status, created_at) VALUES (2, 'reel', 'assist_handoff', '2026-12-20 13:00+00'), (3, 'reel', 'assist_handoff', '2026-12-20 13:00+00'), (2, 'reel', 'failed', '2026-12-20 13:00+00');
  j := console_week(op, '2026-12-19', '2026-12-25');
  ASSERT j->'imports' = '{"all": 2, "console": 1}', 'imports ' || (j->'imports')::text; ASSERT j->'workflow' = '{"all": 1, "console": 1}', 'workflow ' || (j->'workflow')::text; ASSERT j->'runs' = '{"day": 1, "midday": 1, "minutes": 30}', 'runs ' || (j->'runs')::text;
  ASSERT j->'reels' = '{"made": 2, "midday": 1}' AND j->>'pdfs' = '1' AND j->'marks' = '{"admin": 2, "console": 1}' AND j->>'shared' = '1' AND j->'posted' = '[{"n": 1, "kind": "allday_free"}]', 'the rest ' || j::text;
  ASSERT j::text !~ '@|[0-9a-f]{8}-[0-9a-f]{4}', 'no address and no id leaves';
  BEGIN PERFORM console_week(op, '2026-12-25', '2026-12-19'); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a week backwards'; EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM console_week(gen_random_uuid(), '2026-12-19', '2026-12-25'); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger read it'; EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM = 'not the operator', SQLERRM; END;
  ASSERT NOT has_function_privilege('anon', 'console_week(uuid,date,date)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'console_week(uuid,date,date)', 'EXECUTE') AND NOT has_function_privilege('anon', 'console_reels(uuid,date)', 'EXECUTE') AND has_function_privilege('service_role', 'console_week(uuid,date,date)', 'EXECUTE'), 'closed to browsers';
END $$;
SELECT 'week checks: ok';
