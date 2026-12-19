-- CONTENT-LEDGER-1 parts B + C, and the sitemap's dates (Ledger 12/18 9:55, 10:05 and 11:45 PM ET; RUN-ALL-1 batch 1).
-- DRAFT: not applied; applying it is the operator's own word.
--   1. site_public_results gains `stored_at`, when the row was stored, as the page-only view already has. The sitemap reads it, so a number or
--      a date page says when ITS rows changed, not when anything anywhere did. No name, no member, nothing private: the time of a public result.
--   2. console_content: what the posts brought, for the console only. Counts; no address and no id leaves the database.
-- A person's first source is already stored (web_leads.source_tag, member_signup_source). Since the short links it holds the post's own code.
CREATE OR REPLACE VIEW public.site_public_results WITH (security_invoker = false) AS
SELECT h.jurisdiction, h.game, h.date_et, h.session, h.result_digits, h.comboset_sorted,
       (h.verified_at IS NOT NULL) AS checked,
       row_number() OVER (PARTITION BY h.jurisdiction, h.date_et, h.session ORDER BY h.created_at, h.id) AS draw_no,
       COALESCE(h.imported_at, h.created_at) AS stored_at
FROM public.histories h
WHERE h.jurisdiction IS NOT NULL AND h.result_digits ~ '^[0-9]{3}$' AND h.session IN ('midday', 'evening')
  AND (h.date_et >= DATE '2026-04-09' OR h.jurisdiction = 'TX');
REVOKE ALL ON public.site_public_results FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_public_results TO site_build;

-- p_to = the last day, p_days = how many. `tags` is by the day the person arrived; a test or operator account is never counted.
CREATE OR REPLACE FUNCTION public.console_content(p_operator uuid, p_to date DEFAULT NULL, p_days integer DEFAULT 14) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_to date := coalesce(p_to, (now() AT TIME ZONE 'America/New_York')::date); v_from date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_days NOT BETWEEN 1 AND 62 THEN RAISE EXCEPTION 'Between 1 and 62 days.' USING ERRCODE = 'P0001'; END IF;
  v_from := v_to - (p_days - 1);
  RETURN jsonb_build_object('from', v_from, 'to', v_to,
    'posts', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', r.kind, 'day', (r.created_at AT TIME ZONE 'America/New_York')::date, 'posted_at', r.posted_at, 'target', r.target_name) ORDER BY r.created_at)
      FROM public.marketing_reels r WHERE (r.created_at AT TIME ZONE 'America/New_York')::date BETWEEN v_from AND v_to), '[]'::jsonb),
    'tags', coalesce((SELECT jsonb_agg(jsonb_build_object('day', t.day, 'tag', t.tag, 'signups', t.s, 'accounts', t.a, 'weeks', t.w) ORDER BY t.day, t.tag) FROM (
      SELECT x.day, x.tag, count(*) FILTER (WHERE x.what = 's') AS s, count(*) FILTER (WHERE x.what = 'a') AS a, count(*) FILTER (WHERE x.what = 'w') AS w FROM (
        SELECT (l.created_at AT TIME ZONE 'America/New_York')::date AS day, coalesce(l.source_tag, '') AS tag, 's' AS what FROM public.web_leads l
        UNION ALL
        SELECT (u.created_at AT TIME ZONE 'America/New_York')::date, CASE WHEN m.source_tag ~ '^inv_' THEN 'invite' ELSE coalesce(m.source_tag, '') END, 'a'
          FROM auth.users u LEFT JOIN public.member_signup_source m ON m.user_id = u.id WHERE u.email_confirmed_at IS NOT NULL AND NOT public.is_internal_account(u.id)
        UNION ALL
        SELECT (e.starts_at AT TIME ZONE 'America/New_York')::date, CASE WHEN m.source_tag ~ '^inv_' THEN 'invite' ELSE coalesce(m.source_tag, '') END, 'w'
          FROM public.pro_entitlements e LEFT JOIN public.member_signup_source m ON m.user_id = e.user_id WHERE e.source = 'trial' AND NOT public.is_internal_account(e.user_id)
      ) x WHERE x.day BETWEEN v_from AND v_to GROUP BY 1, 2) t), '[]'::jsonb),
    'paying', coalesce((SELECT jsonb_agg(jsonb_build_object('day', p.d, 'price', p.usd, 'n', p.n) ORDER BY p.d, p.usd) FROM (   -- the money is worked out beside the price file (_shared/proPrice.ts)
      SELECT s.date_subscribed AS d, s.monthly_price_usd AS usd, count(*) AS n FROM public.pro_subscribers s WHERE s.date_subscribed BETWEEN v_from AND v_to GROUP BY 1, 2) p), '[]'::jsonb),
    'roster_at', (SELECT max(i.imported_at) FROM public.subscriber_import_history i WHERE i.import_type IN ('snapshot', 'subscriber_emails')));
END $f$;
REVOKE ALL ON FUNCTION public.console_content(uuid, date, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_content(uuid, date, integer) TO service_role;

-- Rollback:
--   DROP FUNCTION IF EXISTS public.console_content(uuid, date, integer);
--   DROP VIEW public.site_public_results; then section 1 of 2026_12_14_mkt107_site_results_publish_on_import.sql and its REVOKE / GRANT.
