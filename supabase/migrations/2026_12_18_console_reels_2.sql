-- The operator, 12/18 10:05 PM ET: the two framed daily briefs on the console's Reels page, and about how long a run still needs.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_18_console_reels.sql and 2026_12_18_reel_runs.sql (both live).
-- Then the functions reel-gate and console-pro, then the console.
--   operator-briefs     a PRIVATE file store. The Pro brief shows all three boards, so it never goes to the public store (Ledger 2026-12-14).
--                       No policy on it: no browser role reads or writes it. The console is handed a short-lived address by console-pro.
--   console_reels       as before, and the day's framed briefs (Pro and Free) with the time each was made.
--   console_reel_run    as before, and the run's lanes and the reels it has stored so far, for the time left.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('operator-briefs', 'operator-briefs', false, 8388608, ARRAY['image/png'])
  ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.console_reels(p_operator uuid, p_day date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_day := coalesce(p_day, (now() AT TIME ZONE 'America/New_York')::date);
  RETURN jsonb_build_object('day', v_day,
    'days', coalesce((SELECT jsonb_agg(d.day ORDER BY d.day DESC) FROM (SELECT DISTINCT (r.created_at AT TIME ZONE 'America/New_York')::date AS day FROM public.marketing_reels r WHERE r.created_at > now() - interval '15 days') d), '[]'::jsonb),
    'pdf', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = 'captions/' || to_char(v_day, 'YYYYMMDD') || '.pdf'),
    'briefs', coalesce((SELECT jsonb_agg(jsonb_build_object('tier', t.tier, 'path', o.name, 'made_at', coalesce(o.updated_at, o.created_at)) ORDER BY t.nth)
      FROM (VALUES (1, 'pro'), (2, 'free')) t(nth, tier) JOIN storage.objects o ON o.bucket_id = 'operator-briefs' AND o.name = to_char(v_day, 'YYYYMMDD') || '/' || t.tier || '.png'), '[]'::jsonb),
    'reels', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'date', r.reel_date, 'seconds', r.duration_s, 'status', r.status, 'posted_at', r.posted_at, 'target', r.target_name,
        'caption', r.caption, 'caption_pro', r.caption_pro, 'video', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = r.video_path)) ORDER BY r.created_at, r.kind)
      FROM public.marketing_reels r WHERE (r.created_at AT TIME ZONE 'America/New_York')::date = v_day), '[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION public.console_reel_run(p_operator uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_open uuid := public.reel_run_open();
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('missing', public.reel_lanes_missing((now() AT TIME ZONE 'America/New_York')::date),
    'minutes', (SELECT ceil(extract(epoch FROM r.ended_at - r.pressed_at) / 60) FROM public.reel_runs r WHERE r.ok AND cardinality(r.lanes) = 5 ORDER BY r.pressed_at DESC LIMIT 1),
    'run', (SELECT jsonb_build_object('state', CASE WHEN r.ended_at IS NOT NULL THEN CASE WHEN r.ok THEN 'done' ELSE 'failed' END WHEN r.id IS DISTINCT FROM v_open THEN 'failed' WHEN r.began_at IS NULL THEN 'started' ELSE 'running' END,
        'pressed_at', r.pressed_at, 'ended_at', r.ended_at, 'stage', CASE WHEN r.ended_at IS NULL AND r.id IS DISTINCT FROM v_open THEN 'silent' ELSE r.stage END, 'outcomes', r.outcomes, 'said', CASE WHEN r.ok THEN NULL ELSE r.said END,
        'lanes', to_jsonb(r.lanes), 'made', CASE WHEN r.ended_at IS NOT NULL THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('kind', m.kind, 'at', m.updated_at) ORDER BY m.updated_at)
          FROM public.marketing_reels m WHERE m.updated_at >= r.pressed_at AND m.status = 'ready' AND m.reel_date BETWEEN r.day_et - 1 AND r.day_et AND split_part(m.kind, '_', 1) = ANY (r.lanes) AND m.kind <> 'verify_midday'), '[]'::jsonb) END)
      FROM public.reel_runs r ORDER BY r.pressed_at DESC LIMIT 1));
END $f$;

REVOKE ALL ON FUNCTION public.console_reels(uuid, date), public.console_reel_run(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_reels(uuid, date), public.console_reel_run(uuid) TO service_role;
NOTIFY pgrst, 'reload schema';

DO $$ BEGIN
  IF (SELECT public FROM storage.buckets WHERE id = 'operator-briefs') IS NOT FALSE THEN RAISE EXCEPTION 'operator-briefs is not private'; END IF;
END $$;
-- Undo: run the two functions again from 2026_12_18_console_reels.sql and 2026_12_18_reel_runs.sql. The bucket can stay: nothing opens it.
