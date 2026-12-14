-- MKT-107 ruling 2026-12-13 (publish on every import + statistics), section B1.
--
-- STATUS: DRAFT. NOT APPLIED. The operator sees the changed definitions first.
--
-- 1. site_public_results: every stored result row, not only checked ones.
--    Columns out: source, verified_at.  Columns in: checked, draw_no.
--    `draw_no` only orders rows that share a stream, date and session (Texas,
--    Georgia, DC and Tennessee fold more than two draws a day into the two
--    sessions; NJ / NC / MI had Double Draw days). It is the order the rows
--    were stored in, not a claim about draw order.
-- 2. site_public_streams (new): one row per stream with checked_through and
--    last_import_at.
-- Boards are untouched: site_public_boards / _matches / _days and the release
-- clock do not change. Results have no hold.
--
-- A column list cannot be changed in place, so the results view is dropped and
-- re-created. Nothing else reads it (checked: no dependent view or function).

DROP VIEW IF EXISTS public.site_public_results;

CREATE VIEW public.site_public_results
WITH (security_invoker = false) AS
SELECT h.jurisdiction, h.game, h.date_et, h.session, h.result_digits, h.comboset_sorted,
       (h.verified_at IS NOT NULL) AS checked,
       row_number() OVER (PARTITION BY h.jurisdiction, h.date_et, h.session ORDER BY h.created_at, h.id) AS draw_no
FROM public.histories h
WHERE h.jurisdiction IS NOT NULL
  AND h.result_digits ~ '^[0-9]{3}$'
  AND h.session IN ('midday', 'evening')
  AND (h.date_et >= DATE '2026-04-09' OR h.jurisdiction = 'TX');

CREATE OR REPLACE VIEW public.site_public_streams
WITH (security_invoker = false) AS
WITH rows AS (
  SELECT h.jurisdiction, h.date_et, h.verified_at, COALESCE(h.imported_at, h.created_at) AS stored_at
  FROM public.histories h
  WHERE h.jurisdiction IS NOT NULL
    AND (h.date_et >= DATE '2026-04-09' OR h.jurisdiction = 'TX')
), first_gap AS (
  -- the earliest date holding a row that has not been checked
  SELECT jurisdiction, min(date_et) AS d FROM rows WHERE verified_at IS NULL GROUP BY jurisdiction
)
SELECT r.jurisdiction,
       -- the latest date up to which EVERY row is checked; null when none is
       max(r.date_et) FILTER (WHERE r.verified_at IS NOT NULL AND (g.d IS NULL OR r.date_et < g.d)) AS checked_through,
       max(r.stored_at) AS last_import_at
FROM rows r LEFT JOIN first_gap g USING (jurisdiction)
GROUP BY r.jurisdiction;

REVOKE ALL ON public.site_public_results, public.site_public_streams FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_public_results, public.site_public_streams TO site_build;

-- Rollback:
--   DROP VIEW IF EXISTS public.site_public_streams, public.site_public_results;
--   then re-run section 4 of 2026_12_13_mkt107_site_public_views.sql (the old
--   results view) and its REVOKE / GRANT lines for site_public_results.
