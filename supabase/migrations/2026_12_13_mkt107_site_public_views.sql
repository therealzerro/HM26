-- MKT-107 (Ledger rulings 2026-12-13, R2 / R3 / R8) — the search site's read path.
--
-- STATUS: APPLIED 2026-12-14 on the operator's yes (three migrations on the project:
-- mkt107_site_public_views, mkt107_site_build_execute_release_clock,
-- mkt107_site_views_one_row_per_pick). This file is the combined, current state.
--
-- What it does: five views and one login role. It changes NO existing table,
-- column, policy or grant. Dropping the views and the role undoes all of it
-- (rollback at the foot of this file).
--
-- Why views: the site build must receive only what may be public AT THE MOMENT
-- OF THE BUILD. The release times are WHERE clauses on now(), so a build that
-- runs early is never handed the rows — the generator cannot leak what it was
-- never given.
--
--   All-Day board   8:45 AM ET the same day      (R3b — Pro goes first)
--   Midday board    4:30 PM ET the same day      (R3a)
--   Evening board   8:30 AM ET the next day      (R3a)
--   Draw results    only rows verified against the state lottery's own source
--                   (R2a: verified_at set AND source = official_<code>)
--
-- The views run with their owner's rights (security_invoker = false), so
-- site_build needs no grant on any base table and gets none.
--
-- The role's password is NOT in this file (the repo is public). Set it out of
-- band, once:   ALTER ROLE site_build PASSWORD '<generated>';
-- and store the connection string only as the GitHub secret SITE_DB_URL.

-- ── Release clock ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.site_board_released(p_date date, p_scope text)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT now() >= CASE p_scope
    WHEN 'allday'  THEN ((p_date     ) + time '08:45') AT TIME ZONE 'America/New_York'
    WHEN 'midday'  THEN ((p_date     ) + time '16:30') AT TIME ZONE 'America/New_York'
    WHEN 'evening' THEN ((p_date + 1 ) + time '08:30') AT TIME ZONE 'America/New_York'
    ELSE 'infinity'::timestamptz            -- an unknown scope is never released
  END;
$$;

-- ── 1. Boards: the six posted orders, after release ─────────────────────────
-- posted_order is the permutation shown on the slate (ENG-AT-POSTED-01). Never
-- `combo` (BUG-155 class).
-- adaptive_tracking holds extra rows per pick (one per additional matched
-- state), and 73 older date×board pairs (4/18 → 9/27) hold more or fewer than
-- six posted picks (partial backfill, replaced boards). The site gets ONE row
-- per pick, and only boards that are exactly six picks at ranks 1-6; any other
-- day is left off rather than shown wrong.
CREATE OR REPLACE VIEW public.site_public_boards
WITH (security_invoker = false) AS
WITH picks AS (
  SELECT DISTINCT a.slate_date, a.scope, a.rank, a.posted_order
  FROM public.adaptive_tracking a
  WHERE a.posted_order IS NOT NULL
    AND a.scope IN ('allday', 'midday', 'evening')
    AND a.slate_date >= DATE '2026-04-09'
    AND public.site_board_released(a.slate_date, a.scope)
), whole AS (
  SELECT slate_date, scope FROM picks
  GROUP BY slate_date, scope
  HAVING count(*) = 6 AND count(DISTINCT rank) = 6 AND min(rank) = 1 AND max(rank) = 6
)
SELECT p.slate_date, p.scope, p.rank, p.posted_order
FROM picks p JOIN whole w USING (slate_date, scope);

-- ── 2. Matches: our own grading record, by strict join ──────────────────────
-- Released picks × histories on the same date, session-compatible, same set —
-- never the stored hit flags (BUG-162). Exposes match type and the jurisdiction
-- where the signal matched (R2b). It does NOT expose the drawn digits: a box
-- match's digit order would publish an unverified result.
CREATE OR REPLACE VIEW public.site_public_matches
WITH (security_invoker = false) AS
SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order,
       h.jurisdiction, h.session,
       CASE WHEN h.result_digits = b.posted_order THEN 'straight' ELSE 'box' END AS match_type
FROM public.site_public_boards b
JOIN public.adaptive_tracking a
  ON a.slate_date = b.slate_date AND a.scope = b.scope AND a.rank = b.rank AND a.posted_order = b.posted_order
JOIN public.histories h
  ON h.date_et = b.slate_date
 AND h.comboset_sorted = a.combo_set
 AND (b.scope = 'allday' OR h.session = b.scope);

-- ── 3. Day status: is a (date, scope) fully graded? ─────────────────────────
-- A board is final when every session it covers has results on the ledger.
-- Counts only; no result is exposed here.
CREATE OR REPLACE VIEW public.site_public_days
WITH (security_invoker = false) AS
SELECT b.slate_date, b.scope,
       COALESCE(s.midday_rows, 0)  AS midday_rows,
       COALESCE(s.evening_rows, 0) AS evening_rows,
       CASE b.scope
         WHEN 'midday'  THEN COALESCE(s.midday_rows, 0)  > 0
         WHEN 'evening' THEN COALESCE(s.evening_rows, 0) > 0
         ELSE COALESCE(s.midday_rows, 0) > 0 AND COALESCE(s.evening_rows, 0) > 0
       END AS graded_final
FROM (SELECT DISTINCT slate_date, scope FROM public.site_public_boards) b
LEFT JOIN (
  SELECT date_et,
         count(*) FILTER (WHERE session = 'midday')  AS midday_rows,
         count(*) FILTER (WHERE session = 'evening') AS evening_rows
  FROM public.histories GROUP BY date_et
) s ON s.date_et = b.slate_date;

-- ── 4. Results: verified rows only (R2a, R6) ────────────────────────────────
-- Texas rows before 4/9/2026 are returned (the Texas page may show them once
-- verified); every other consumer filters to date_et >= 2026-04-09.
CREATE OR REPLACE VIEW public.site_public_results
WITH (security_invoker = false) AS
SELECT h.jurisdiction, h.game, h.date_et, h.session, h.result_digits, h.comboset_sorted,
       h.source, h.verified_at
FROM public.histories h
WHERE h.verified_at IS NOT NULL
  AND h.source LIKE 'official\_%' ESCAPE '\'
  AND (h.date_et >= DATE '2026-04-09' OR h.jurisdiction = 'TX');

-- ── 5. Config: the three values the site may print (E4) ─────────────────────
CREATE OR REPLACE VIEW public.site_public_config
WITH (security_invoker = false) AS
SELECT c.key, c.value
FROM public.app_config c
WHERE c.key IN ('pro_price_display', 'social_pro_url', 'social_free_group_url');

-- ── The one reader ──────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_build') THEN
    CREATE ROLE site_build LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;

-- Supabase grants new public-schema objects to anon / authenticated by default.
-- Take that back: these views are for the site build only.
REVOKE ALL ON public.site_public_boards, public.site_public_matches, public.site_public_days,
              public.site_public_results, public.site_public_config
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_board_released(date, text) FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA public TO site_build;
GRANT SELECT ON public.site_public_boards, public.site_public_matches, public.site_public_days,
                public.site_public_results, public.site_public_config
  TO site_build;
-- A view checks the functions it calls against the CALLER, so the reader needs
-- EXECUTE on the release clock (a pure date/time test; it reads no table).
GRANT EXECUTE ON FUNCTION public.site_board_released(date, text) TO site_build;

-- ── Rollback ────────────────────────────────────────────────────────────────
-- DROP VIEW IF EXISTS public.site_public_days, public.site_public_matches, public.site_public_boards,
--                     public.site_public_results, public.site_public_config;
-- DROP FUNCTION IF EXISTS public.site_board_released(date, text);
-- REVOKE USAGE ON SCHEMA public FROM site_build;
-- DROP ROLE IF EXISTS site_build;
