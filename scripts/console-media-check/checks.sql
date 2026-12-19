TRUNCATE marketing_reels, operator_log, storage.objects;
INSERT INTO marketing_reels (reel_date, kind, video_path, caption, caption_pro, status, posted_at, created_at, updated_at) VALUES
 (current_date - 1, 'verify', 'verify/a.mp4', E'Line one\n\nLine "two"', 'Pro words', 'ready', NULL, now(), '2026-01-01'), (current_date, 'allday_pro', 'allday_pro/b.mp4', 'x', NULL, 'ready', NULL, now(), '2026-01-01'),
 (current_date, 'allday_public', 'p.mp4', 'x', NULL, 'ready', NULL, now(), now()), (current_date - 3, 'midday_pro', 'gone.mp4', 'old', NULL, 'archived', now() - interval '3 days', now() - interval '3 days', now());
INSERT INTO storage.objects VALUES ('marketing-reels', 'verify/a.mp4'), ('other', 'allday_pro/b.mp4'), ('marketing-reels', 'captions/' || to_char(now() AT TIME ZONE 'America/New_York', 'YYYYMMDD') || '.pdf');
DO $$ DECLARE op uuid := '00000000-0000-0000-0000-000000000001'; j jsonb; i uuid; o uuid; said text; BEGIN
  j := console_reels(op, NULL); ASSERT jsonb_array_length(j->'reels') = 3, 'made today, whatever day they are about'; ASSERT j->>'pdf' LIKE 'captions/%.pdf', 'pdf'; ASSERT jsonb_array_length(j->'days') = 2, 'days';
  ASSERT (SELECT x->>'caption' FROM jsonb_array_elements(j->'reels') x WHERE x->>'kind' = 'verify') = E'Line one\n\nLine "two"', 'caption exactly as stored';
  ASSERT (SELECT x->>'video' FROM jsonb_array_elements(j->'reels') x WHERE x->>'kind' = 'verify') = 'verify/a.mp4' AND (SELECT x->'video' FROM jsonb_array_elements(j->'reels') x WHERE x->>'kind' = 'allday_pro') = 'null', 'only a file in this bucket';
  SELECT id INTO i FROM marketing_reels WHERE kind = 'allday_pro'; j := console_reel_posted(op, i, true);
  ASSERT (SELECT status = 'posted' AND posted_at = now() AND target_name = 'pro group' AND updated_at = '2026-01-01' FROM marketing_reels WHERE id = i), 'the fields Admin writes; updated_at left alone';
  BEGIN PERFORM console_reel_posted(op, i, true); ASSERT false, 'twice'; EXCEPTION WHEN raise_exception THEN NULL; END;
  PERFORM console_reel_posted(op, i, false); ASSERT (SELECT status = 'ready' AND posted_at IS NULL AND target_name IS NULL FROM marketing_reels WHERE id = i), 'undo';
  PERFORM console_reel_posted(op, (SELECT id FROM marketing_reels WHERE kind = 'verify'), true); PERFORM console_reel_posted(op, (SELECT id FROM marketing_reels WHERE kind = 'allday_public'), true);
  ASSERT (SELECT string_agg(target_name, ',' ORDER BY kind) FROM marketing_reels WHERE status = 'posted') = 'cross-post,free group', 'rooms';
  SELECT id INTO o FROM marketing_reels WHERE status = 'archived'; BEGIN PERFORM console_reel_posted(op, o, false); ASSERT false, 'archived'; EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM console_reels(gen_random_uuid(), NULL); ASSERT false, 'stranger reads'; EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN PERFORM console_reel_posted(gen_random_uuid(), i, true); ASSERT false, 'stranger writes'; EXCEPTION WHEN raise_exception THEN NULL; END;
  ASSERT (SELECT count(*) FROM operator_log) = 4 AND NOT EXISTS (SELECT 1 FROM operator_log WHERE meta::text ~ 'Line|words'), 'four lines in the log, no caption';
  RAISE WARNING 'REELS CHECKS: ALL PASS';
END $$;
