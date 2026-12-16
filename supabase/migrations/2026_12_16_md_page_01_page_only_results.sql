-- MD-PAGE-01 (Ledger 2026-12-15 7:39 PM, D): Maryland as a PAGE-ONLY state on the search site.
--
-- STATUS: DRAFT. NOT APPLIED. Waits for the operator's yes.
--
-- Maryland draws do NOT enter the engine's inputs, hit detection, the record or
-- any count. They are therefore kept out of public.histories entirely, in a
-- table of their own, read by one new site view. Nothing that reads histories
-- changes: no engine function, no rebuild, no hit detection, no report, no
-- member function and no existing site view names this table.
--
-- 1. page_only_results: one row per draw of a page-only state. Closed to the
--    public; written only by the import through admin-ops (service role).
-- 2. site_public_page_only_results: the columns the site's state page needs.
--    The existing site_public_results / site_public_streams are NOT touched,
--    so the site's record, match and coverage lines cannot see these rows.

CREATE TABLE IF NOT EXISTS public.page_only_results (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jurisdiction    text NOT NULL CHECK (jurisdiction IN ('MD')),
  game            text NOT NULL,
  date_et         date NOT NULL,
  session         text NOT NULL CHECK (session IN ('midday', 'evening')),
  result_digits   text NOT NULL CHECK (result_digits ~ '^[0-9]{3}$'),
  comboset_sorted text NOT NULL,
  source          text,
  import_id       uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (jurisdiction, game, date_et, session, result_digits)
);

ALTER TABLE public.page_only_results ENABLE ROW LEVEL SECURITY;   -- no policy: no public read or write
REVOKE ALL ON public.page_only_results FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE VIEW public.site_public_page_only_results
WITH (security_invoker = false) AS
SELECT p.jurisdiction, p.game, p.date_et, p.session, p.result_digits, p.comboset_sorted,
       false AS checked,
       row_number() OVER (PARTITION BY p.jurisdiction, p.date_et, p.session ORDER BY p.created_at, p.id) AS draw_no,
       p.created_at AS stored_at
FROM public.page_only_results p;

REVOKE ALL ON public.site_public_page_only_results FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_public_page_only_results TO site_build;

-- Check after applying (expected: 0 and 0):
--   SELECT count(*) FROM public.histories WHERE jurisdiction = 'MD';
--   SELECT count(*) FROM pg_depend d JOIN pg_rewrite r ON r.oid = d.objid
--     WHERE d.refobjid = 'public.page_only_results'::regclass
--       AND r.ev_class <> 'public.site_public_page_only_results'::regclass;
--
-- Rollback:
--   DROP VIEW IF EXISTS public.site_public_page_only_results;
--   DROP TABLE IF EXISTS public.page_only_results;
