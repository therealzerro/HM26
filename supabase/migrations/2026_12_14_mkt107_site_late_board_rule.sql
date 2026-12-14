-- MKT-107 — LATE-BOARD RULE on the site's views (Ledger 2026-12-14, ruling B).
-- STATUS: APPLIED 2026-12-14 (operator yes, 1:36 AM ET) as mkt107_site_late_board_rule.
--
-- Site only. No table is changed; adaptive_tracking, histories, the app's
-- Track Record and every reel read what they read before.
--
-- 1. site_public_boards: a board first written after its own date ended
--    (Eastern), or after that date's results were first stored (for a Midday
--    or Evening board: that part of the day's results), is not a posted board.
--    It leaves the view, and with it site_public_matches and site_public_days.
-- 2. site_public_matches: a match row is kept only when the board was set
--    BEFORE the bet cutoff of that stream and part of the day on that date.
--    A cutoff earlier than 4:00 PM Eastern belongs to midday. A stored result
--    does not say which draw of a multi-draw session it was, so the LATEST
--    cutoff of the session is used (B6). No cutoff on file = not shown.
--    Today's cutoff table is used for every past date (ruling 2a).
-- Columns are unchanged, so the views that depend on these keep working.

CREATE OR REPLACE VIEW public.site_public_boards
WITH (security_invoker = false) AS
WITH picks AS (
  SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
  FROM public.adaptive_tracking a
  WHERE a.posted_order IS NOT NULL
    AND a.scope = ANY (ARRAY['allday','midday','evening'])
    AND a.slate_date >= '2026-04-09'::date
    AND public.site_board_released(a.slate_date, a.scope)
  GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
), whole AS (
  SELECT picks.slate_date, picks.scope, min(picks.first_row_at) AS board_set_at
  FROM picks
  GROUP BY picks.slate_date, picks.scope
  HAVING count(*) = 6 AND count(DISTINCT picks.rank) = 6 AND min(picks.rank) = 1 AND max(picks.rank) = 6
), posted AS (
  SELECT w.*
  FROM whole w
  WHERE (w.board_set_at AT TIME ZONE 'America/New_York')::date <= w.slate_date
    AND NOT EXISTS (
      SELECT 1 FROM public.histories h
      WHERE h.date_et = w.slate_date AND h.jurisdiction IS NOT NULL
        AND (w.scope = 'allday' OR h.session = w.scope)
        AND h.created_at < w.board_set_at)
)
SELECT p.slate_date, p.scope, p.rank, p.posted_order, w.board_set_at
FROM picks p JOIN posted w USING (slate_date, scope);

CREATE OR REPLACE VIEW public.site_public_matches
WITH (security_invoker = false) AS
SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order, h.jurisdiction, h.session,
  CASE WHEN h.result_digits = b.posted_order THEN 'straight' ELSE 'box' END AS match_type
FROM public.site_public_boards b
JOIN public.adaptive_tracking a
  ON a.slate_date = b.slate_date AND a.scope = b.scope AND a.rank = b.rank AND a.posted_order = b.posted_order
JOIN public.histories h
  ON h.date_et = b.slate_date AND h.comboset_sorted = a.combo_set AND (b.scope = 'allday' OR h.session = b.scope)
JOIN LATERAL (
  SELECT max(c.cutoff_et) AS latest
  FROM public.draw_cutoffs c
  WHERE c.stream = h.jurisdiction
    AND (c.cutoff_et < '16:00'::time) = (h.session = 'midday')
) cut ON cut.latest IS NOT NULL
WHERE b.board_set_at < ((b.slate_date + cut.latest) AT TIME ZONE 'America/New_York');

-- ROLLBACK: re-run the two CREATE VIEW statements from
-- 2026_12_13_mkt107_site_public_views.sql (boards without the `posted` step;
-- matches without the LATERAL join and the WHERE line).
