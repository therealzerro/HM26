-- BEST-BOARD-1 (Ledger 12/19 1:00 AM ET), NOT APPLIED until the operator's yes.
-- The site's home card and the join page's card show yesterday's best of three boards. Until 8:30 AM the Evening board has not opened to Free,
-- so the site's reader is sent nothing of it (site_public_boards) and could not say whether it was the best. This view says that much and no
-- more: for YESTERDAY's boards that are stored whole and not released yet, how each matched number matched and in which draw.
-- IT HOLDS NO DIGIT, NO SCORE AND NO POSTED PLACE. `tile` only keeps one number's draws together; its order is random.
-- A board with no match gives one row with a null tile. Once a board is released its rows leave this view: site_public_boards has it.
-- Read by the site's build login only. One statement; running it again changes nothing.
CREATE OR REPLACE VIEW public.site_public_covered_finds WITH (security_invoker = false) AS
WITH y AS (
  SELECT (now() AT TIME ZONE 'America/New_York')::date - 1 AS d
), picks AS (
  SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.combo_set) AS combo_set, min(a.created_at) AS first_row_at
  FROM public.adaptive_tracking a, y
  WHERE a.slate_date = y.d AND a.posted_order IS NOT NULL AND a.scope = ANY (ARRAY['midday'::text, 'evening'::text])
    AND NOT public.site_board_released(a.slate_date, a.scope)
  GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
), whole AS (
  SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at FROM picks p GROUP BY p.slate_date, p.scope
  HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
), kept AS (   -- the rule of every other public row: a board that could have read its own result carries no mark, so it is left out here
  SELECT w.slate_date, w.scope, COALESCE(l.after_draw, false) OR COALESCE(cardinality(l.late_draws), 0) > 0 AS late
  FROM whole w LEFT JOIN y ON true LEFT JOIN public.board_after_draw((SELECT d FROM y), (SELECT d FROM y)) l ON l.slate_date = w.slate_date AND l.scope = w.scope
  WHERE NOT COALESCE(l.no_marks, false)
), finds AS (
  SELECT DISTINCT p.slate_date, p.scope, p.rank, h.jurisdiction, h.session, CASE WHEN h.result_digits = p.posted_order THEN 'straight'::text ELSE 'box'::text END AS match_type
  FROM picks p JOIN kept k USING (slate_date, scope)
  JOIN public.histories h ON h.date_et = p.slate_date AND h.comboset_sorted = p.combo_set AND h.session = p.scope
  WHERE EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday'))
), shuffled AS MATERIALIZED (
  SELECT r.slate_date, r.scope, r.rank, row_number() OVER (PARTITION BY r.scope ORDER BY r.o) AS tile
  FROM (SELECT DISTINCT ON (f.scope, f.rank) f.slate_date, f.scope, f.rank, random() AS o FROM finds f) r
)
SELECT k.slate_date, k.scope, k.late, s.tile::integer AS tile, f.match_type, f.jurisdiction, f.session
FROM kept k
LEFT JOIN finds f ON f.slate_date = k.slate_date AND f.scope = k.scope
LEFT JOIN shuffled s ON s.slate_date = f.slate_date AND s.scope = f.scope AND s.rank = f.rank;

REVOKE ALL ON public.site_public_covered_finds FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_public_covered_finds TO site_build;
-- Rollback: DROP VIEW IF EXISTS public.site_public_covered_finds;   (the site then shows the All-Day board until 8:30 AM, as before)
