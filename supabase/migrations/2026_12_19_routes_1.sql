-- ROUTES-1 (Ledger 12/19 1:20 AM ET): the console's Reels page also gets each place's own caption.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_18_console_reels_2.sql (live). Read only; no table changes.
-- The reel run stores the texts in marketing_reels.caption_meta, under 'places'. Without this step the console shows one Copy button, as before.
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
        'caption', r.caption, 'caption_pro', r.caption_pro, 'places', r.caption_meta->'places', 'video', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = r.video_path)) ORDER BY r.created_at, r.kind)
      FROM public.marketing_reels r WHERE (r.created_at AT TIME ZONE 'America/New_York')::date = v_day), '[]'::jsonb));
END $f$;

REVOKE ALL ON FUNCTION public.console_reels(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_reels(uuid, date) TO service_role;
NOTIFY pgrst, 'reload schema';
-- Undo: run console_reels again from 2026_12_18_console_reels_2.sql.
