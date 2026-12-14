-- MKT-107 (Ledger correction to R7, 2026-12-13) — the stamp is the board's own
-- creation time, not the site's deploy time.
--
-- STATUS: APPLIED 2026-12-14 on the operator's yes.
--
-- ONE change: site_public_boards gains a fifth column, board_set_at = the
-- earliest adaptive_tracking.created_at among that date-and-board's rows. It is
-- written once by the morning run and never changes afterwards (later grading
-- rows have later times; the minimum stays). It equals
-- slate_snapshots.updated_at_et on all 93 boards of the last 31 days.
-- No other view, table, policy, role or grant changes. site_public_matches and
-- site_public_days read only the four older columns and are untouched.
CREATE OR REPLACE VIEW public.site_public_boards
WITH (security_invoker = false) AS
WITH picks AS (
  SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
  FROM public.adaptive_tracking a
  WHERE a.posted_order IS NOT NULL
    AND a.scope IN ('allday', 'midday', 'evening')
    AND a.slate_date >= DATE '2026-04-09'
    AND public.site_board_released(a.slate_date, a.scope)
  GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
), whole AS (
  SELECT slate_date, scope, min(first_row_at) AS board_set_at FROM picks
  GROUP BY slate_date, scope
  HAVING count(*) = 6 AND count(DISTINCT rank) = 6 AND min(rank) = 1 AND max(rank) = 6
)
SELECT p.slate_date, p.scope, p.rank, p.posted_order, w.board_set_at
FROM picks p JOIN whole w USING (slate_date, scope);

-- Rollback: re-run the site_public_boards definition in
-- 2026_12_13_mkt107_site_public_views.sql (four columns) after
--   DROP VIEW public.site_public_days, public.site_public_matches, public.site_public_boards;
-- and re-create the two dependent views and their grants from that file.
