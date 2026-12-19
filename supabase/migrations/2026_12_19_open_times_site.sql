-- OPEN-TIMES-1 part B (Ledger 12/19 5:25 AM ET), the public site. NOT APPLIED until the operator's yes. Apply after 2026_12_19_open_times.sql. Safe to run twice.
-- The home card and the join card show yesterday's best of three boards. A site built before 9:30 AM holds no digit of yesterday's Evening board. Once the board
-- has opened to Free, the open page asks for it here (through site-board), so no publish is needed. Read only; one rate-limit row, as site_board_today.
-- It answers for YESTERDAY's Midday or Evening board only, only once the board has opened to Free AND its draws are graded. Before that: state 'none', nothing else.
CREATE OR REPLACE FUNCTION public.site_board_best(p_net_key text, p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE d date := (now() AT TIME ZONE 'America/New_York')::date - 1; n int; r jsonb; f jsonb;
BEGIN
  IF p_scope IS NULL OR p_scope NOT IN ('midday', 'evening') OR NOT public.site_board_released(d, p_scope) THEN RETURN jsonb_build_object('state', 'none'); END IF;
  IF p_net_key IS NOT NULL THEN
    SELECT count(*) INTO n FROM public.web_lead_attempts WHERE bucket = p_net_key AND at > now() - interval '1 hour';
    IF n >= 120 THEN RETURN jsonb_build_object('state', 'limited'); END IF;
    INSERT INTO public.web_lead_attempts (bucket) VALUES (p_net_key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.site_public_days x WHERE x.slate_date = d AND x.scope = p_scope AND x.graded_final) THEN RETURN jsonb_build_object('state', 'none'); END IF;
  SELECT jsonb_agg(jsonb_build_object('rank', b.rank, 'n', b.posted_order, 'e', b.energy) ORDER BY b.rank) INTO r
    FROM public.site_public_boards b WHERE b.slate_date = d AND b.scope = p_scope;
  IF r IS NULL OR jsonb_array_length(r) <> 6 THEN RETURN jsonb_build_object('state', 'none'); END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_array(m.rank, m.jurisdiction, m.session, m.match_type) ORDER BY m.rank, m.jurisdiction), '[]'::jsonb) INTO f
    FROM public.site_public_matches m WHERE m.slate_date = d AND m.scope = p_scope;
  RETURN jsonb_build_object('state', 'ok', 'date', d, 'scope', p_scope, 'rows', r, 'finds', f);
END $$;
REVOKE ALL ON FUNCTION public.site_board_best(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_board_best(text, text) TO service_role;
