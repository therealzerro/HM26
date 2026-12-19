TRUNCATE marketing_reels, operator_log;
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; d date := (now() AT TIME ZONE 'America/New_York')::date; j jsonb; BEGIN
  INSERT INTO marketing_reels (reel_date, kind, caption, caption_meta) VALUES (d, 'record_public', 'A', '{"places": [{"room": "free_group", "text": "A"}, {"room": "youtube", "text": "B", "title": "T"}]}'), (d, 'allday_free', 'C', NULL), (d, 'allday_pro', 'D', '{"free": {"v": "2"}}');
  j := console_reels(op, d)->'reels';
  ASSERT (SELECT x->'places'->1->>'title' = 'T' AND x->'places'->0->>'text' = x->>'caption' FROM jsonb_array_elements(j) x WHERE x->>'kind' = 'record_public'), 'the places, as stored';
  ASSERT (SELECT count(*) = 2 FROM jsonb_array_elements(j) x WHERE x->>'places' IS NULL), 'no places: null';
  ASSERT j::text NOT LIKE '%"v"%', 'nothing else of caption_meta leaves';
  ASSERT console_reels(op, d) ?& ARRAY['day', 'days', 'pdf', 'reels', 'briefs'], 'the rest as before';
  BEGIN PERFORM console_reels(gen_random_uuid(), d); RAISE EXCEPTION USING ERRCODE = 'XX000', MESSAGE = 'a stranger read it'; EXCEPTION WHEN raise_exception THEN NULL; END;
  ASSERT NOT has_function_privilege('anon', 'console_reels(uuid,date)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'console_reels(uuid,date)', 'EXECUTE') AND has_function_privilege('service_role', 'console_reels(uuid,date)', 'EXECUTE'), 'closed to browsers';
END $$;
SELECT 'routes checks: ok';
