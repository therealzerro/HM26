-- SAVE-GROUP-1 (Ledger 12/18 11:45 PM ET, RUN-ALL-1 item 8) and CONTENT-LEDGER-1 part D (Ledger 12/18 9:55 and 10:05 PM).
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_19_routes_1.sql and 2026_12_19_daily_workflow.sql. Read only; no table changes.
--   1. console_reels also says each file's size, so the page knows before loading which files fit in one share.
--   2. console_week: what is ALREADY stored about each step of a week, as counts. It collects nothing. What no table keeps is not in the answer, and the page
--      says "not recorded". No name, no address, no id.
CREATE OR REPLACE FUNCTION public.console_reels(p_operator uuid, p_day date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_day := coalesce(p_day, (now() AT TIME ZONE 'America/New_York')::date);
  RETURN jsonb_build_object('day', v_day,
    'days', coalesce((SELECT jsonb_agg(d.day ORDER BY d.day DESC) FROM (SELECT DISTINCT (r.created_at AT TIME ZONE 'America/New_York')::date AS day FROM public.marketing_reels r WHERE r.created_at > now() - interval '15 days') d), '[]'::jsonb),
    'pdf', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = 'captions/' || to_char(v_day, 'YYYYMMDD') || '.pdf'),
    'briefs', coalesce((SELECT jsonb_agg(jsonb_build_object('tier', t.tier, 'path', o.name, 'bytes', (o.metadata->>'size')::bigint, 'made_at', coalesce(o.updated_at, o.created_at)) ORDER BY t.nth)
      FROM (VALUES (1, 'pro'), (2, 'free')) t(nth, tier) JOIN storage.objects o ON o.bucket_id = 'operator-briefs' AND o.name = to_char(v_day, 'YYYYMMDD') || '/' || t.tier || '.png'), '[]'::jsonb),
    'reels', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'date', r.reel_date, 'seconds', r.duration_s, 'status', r.status, 'posted_at', r.posted_at, 'target', r.target_name,
        'caption', r.caption, 'caption_pro', r.caption_pro, 'places', r.caption_meta->'places', 'video', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = r.video_path),
        'bytes', (SELECT (o.metadata->>'size')::bigint FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = r.video_path)) ORDER BY r.created_at, r.kind)
      FROM public.marketing_reels r WHERE (r.created_at AT TIME ZONE 'America/New_York')::date = v_day), '[]'::jsonb));
END $f$;

REVOKE ALL ON FUNCTION public.console_reels(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_reels(uuid, date) TO service_role;

CREATE OR REPLACE FUNCTION public.console_week(p_operator uuid, p_from date, p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE a timestamptz := p_from::timestamp AT TIME ZONE 'America/New_York'; z timestamptz := (p_to + 1)::timestamp AT TIME ZONE 'America/New_York';   -- Eastern days, the last one whole
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_to < p_from OR p_to - p_from > 30 THEN RAISE EXCEPTION 'Between 1 and 31 days.' USING ERRCODE = 'P0001'; END IF;
  RETURN jsonb_build_object('from', p_from, 'to', p_to, 'today', (now() AT TIME ZONE 'America/New_York')::date, 'from_at', a, 'to_at', z - interval '1 second',
    -- every import writes one line; the console's own writes one for the operator too
    'imports', jsonb_build_object('all', (SELECT count(*) FROM public.audit_logs l WHERE l.action = 'import_ledger' AND l.created_at >= a AND l.created_at < z),
                                  'console', (SELECT count(*) FROM public.operator_log o WHERE o.action = 'results_imported' AND o.at >= a AND o.at < z)),
    -- step 1 of the Daily Workflow writes one line, whoever starts it
    'workflow', jsonb_build_object('all', (SELECT count(*) FROM public.audit_logs l WHERE l.action = 'rebuild_datasets_zk6' AND l.target LIKE '%-apply' AND l.created_at >= a AND l.created_at < z),
                                   'console', (SELECT count(*) FROM public.workflow_runs w WHERE w.step >= 1 AND w.pressed_at >= a AND w.pressed_at < z)),
    'runs', (SELECT jsonb_build_object('day', count(*) FILTER (WHERE r.lanes <> ARRAY['verify_midday']), 'midday', count(*) FILTER (WHERE r.lanes = ARRAY['verify_midday']),
                                       'minutes', round(extract(epoch FROM sum(r.ended_at - r.began_at) FILTER (WHERE r.lanes <> ARRAY['verify_midday'])) / 60))
               FROM public.reel_runs r WHERE r.began_at IS NOT NULL AND r.pressed_at >= a AND r.pressed_at < z),   -- a run whose machine never began made nothing
    'reels', (SELECT jsonb_build_object('made', count(*) FILTER (WHERE m.kind <> 'verify_midday'), 'midday', count(*) FILTER (WHERE m.kind = 'verify_midday')) FROM public.marketing_reels m WHERE m.created_at >= a AND m.created_at < z),
    'pdfs', (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name ~ '^captions/[0-9]{8}\.pdf$' AND substr(o.name, 10, 8) BETWEEN to_char(p_from, 'YYYYMMDD') AND to_char(p_to, 'YYYYMMDD')),
    'marks', jsonb_build_object('admin', (SELECT count(*) FROM public.social_posts s WHERE s.status = 'assist_handoff' AND s.kind = 'reel' AND s.created_at >= a AND s.created_at < z),
                                'console', (SELECT count(*) FROM public.operator_log o WHERE o.action = 'reel_posted' AND o.at >= a AND o.at < z)),
    'shared', (SELECT count(*) FROM public.social_posts s WHERE s.status = 'assist_handoff' AND s.tier = 3 AND s.created_at >= a AND s.created_at < z),
    'posted', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', k.kind, 'n', k.n) ORDER BY k.kind) FROM (SELECT m.kind, count(*) AS n FROM public.marketing_reels m WHERE m.posted_at >= a AND m.posted_at < z GROUP BY m.kind) k), '[]'::jsonb));
END $f$;
REVOKE ALL ON FUNCTION public.console_week(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_week(uuid, date, date) TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: DROP FUNCTION public.console_week(uuid, date, date); then run console_reels again from 2026_12_19_routes_1.sql.
