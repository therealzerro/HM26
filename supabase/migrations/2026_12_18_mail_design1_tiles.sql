-- MAIL-DESIGN-1 (Ledger 12/18 2:40 PM ET): the score and the four measures of today's boards, for the email tiles.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_18_mail2_list_mail.sql (live). Then the function list-mail.
-- One read-only function, service role only. No table, no column, nothing existing is changed.
--   allday            only once the public may see that board (site_public_boards): the same release clock as the site
--   cover             the same board the moment it is stored, for R1, which covers every number
--   midday, evening   as Pro sees them; lib/listMail.ts gives them to a Pro member's email only
-- Each board is whole or null: six places, 1 to 6, each with its score and measures. The fourth measure is stored as signal_burst.
-- 0 to 100, as the Slates card rounds it.
CREATE OR REPLACE FUNCTION public.list_mail_pct(v real) RETURNS int LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$ SELECT round(greatest(0, least(1, v))::numeric * 100)::int $f$;
CREATE OR REPLACE FUNCTION public.list_mail_tiles(p_day date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS (
    SELECT DISTINCT ON (a.scope, a.rank) a.scope, a.rank, a.posted_order AS n, a.energy_score AS score, a.signal_box AS b, a.signal_pburst AS p, a.signal_co AS c, a.signal_burst AS d
      FROM public.adaptive_tracking a
     WHERE a.slate_date = p_day AND a.scope IN ('allday', 'midday', 'evening') AND a.posted_order IS NOT NULL AND a.rank BETWEEN 1 AND 6
     ORDER BY a.scope, a.rank, a.created_at DESC
  ), whole AS (
    SELECT t.scope, jsonb_agg(jsonb_build_object('n', t.n, 'score', t.score, 'b', public.list_mail_pct(t.b), 'p', public.list_mail_pct(t.p), 'c', public.list_mail_pct(t.c), 'd', public.list_mail_pct(t.d)) ORDER BY t.rank) AS six, array_agg(t.n ORDER BY t.rank) AS ns
      FROM t GROUP BY t.scope
    HAVING count(*) = 6 AND bool_and(t.score BETWEEN 0 AND 100 AND t.b IS NOT NULL AND t.p IS NOT NULL AND t.c IS NOT NULL AND t.d IS NOT NULL)
  )
  SELECT jsonb_build_object(
    'allday', (SELECT w.six FROM whole w WHERE w.scope = 'allday' AND w.ns = (SELECT array_agg(s.posted_order ORDER BY s.rank) FROM public.site_public_boards s WHERE s.slate_date = p_day AND s.scope = 'allday')),
    'cover', (SELECT w.six FROM whole w WHERE w.scope = 'allday'),
    'midday', (SELECT w.six FROM whole w WHERE w.scope = 'midday'),
    'evening', (SELECT w.six FROM whole w WHERE w.scope = 'evening'));
$f$;
REVOKE ALL ON FUNCTION public.list_mail_tiles(date), public.list_mail_pct(real) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_mail_tiles(date), public.list_mail_pct(real) TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: DROP FUNCTION public.list_mail_tiles(date), public.list_mail_pct(real). Board emails then refuse to build; R1 and R2 go without the tiles.
