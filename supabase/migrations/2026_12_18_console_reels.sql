-- CONSOLE-REELS-1 part A (Ledger 12/18 10:45 AM ET): the console's Reels section. DRAFT: not applied; applying it is the operator's own word.
-- Needs the console (2026_12_15_ops13_console_pro.sql, live). Then console-pro, then the console.
-- Two functions, service role only. No new table, no new column.
--   console_reels        one day's reels: the row as stored, and whether its file is still in storage. The day is the day the reel was MADE
--                        (Eastern): the verify reel grades the day before and is dated so.
--   console_reel_posted  marks one reel posted with the time, or takes that back. The same fields the app's Admin writes (status, posted_at,
--                        target_name), and one line in the operator log. updated_at is left alone: the app's Admin reads it as the day the reel was made.

CREATE OR REPLACE FUNCTION public.console_reels(p_operator uuid, p_day date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_day := coalesce(p_day, (now() AT TIME ZONE 'America/New_York')::date);
  RETURN jsonb_build_object('day', v_day,
    'days', coalesce((SELECT jsonb_agg(d.day ORDER BY d.day DESC) FROM (SELECT DISTINCT (r.created_at AT TIME ZONE 'America/New_York')::date AS day FROM public.marketing_reels r WHERE r.created_at > now() - interval '15 days') d), '[]'::jsonb),
    'pdf', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = 'captions/' || to_char(v_day, 'YYYYMMDD') || '.pdf'),
    'reels', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'date', r.reel_date, 'seconds', r.duration_s, 'status', r.status, 'posted_at', r.posted_at, 'target', r.target_name,
        'caption', r.caption, 'caption_pro', r.caption_pro, 'video', (SELECT o.name FROM storage.objects o WHERE o.bucket_id = 'marketing-reels' AND o.name = r.video_path)) ORDER BY r.created_at, r.kind)
      FROM public.marketing_reels r WHERE (r.created_at AT TIME ZONE 'America/New_York')::date = v_day), '[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION public.console_reel_posted(p_operator uuid, p_id uuid, p_on boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE r public.marketing_reels%ROWTYPE;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  SELECT * INTO r FROM public.marketing_reels m WHERE m.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That reel is not there. Nothing was changed.'; END IF;
  IF p_on IS NULL OR r.status <> (CASE WHEN p_on THEN 'ready' ELSE 'posted' END) THEN RAISE EXCEPTION 'That reel has changed since this page was read. Nothing was changed.'; END IF;
  IF p_on THEN
    UPDATE public.marketing_reels m SET status = 'posted', posted_at = now(),
      target_name = CASE WHEN m.kind LIKE '%\_pro' THEN 'pro group' WHEN m.kind LIKE '%\_public' THEN 'cross-post' ELSE 'free group' END WHERE m.id = p_id RETURNING * INTO r;
  ELSE
    UPDATE public.marketing_reels m SET status = 'ready', posted_at = NULL, target_name = NULL WHERE m.id = p_id RETURNING * INTO r;
  END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, CASE WHEN p_on THEN 'reel_posted' ELSE 'reel_unposted' END, NULL, NULL, jsonb_build_object('kind', r.kind, 'date', r.reel_date));
  RETURN jsonb_build_object('status', r.status, 'posted_at', r.posted_at, 'target', r.target_name);
END $f$;

REVOKE ALL ON FUNCTION public.console_reels(uuid, date), public.console_reel_posted(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_reels(uuid, date), public.console_reel_posted(uuid, uuid, boolean) TO service_role;
NOTIFY pgrst, 'reload schema';

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['public.console_reels(uuid, date)', 'public.console_reel_posted(uuid, uuid, boolean)'] LOOP
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN RAISE EXCEPTION '% is open to a browser role', f; END IF;
  END LOOP;
END $$;
-- Undo: DROP FUNCTION public.console_reels(uuid, date), public.console_reel_posted(uuid, uuid, boolean);
