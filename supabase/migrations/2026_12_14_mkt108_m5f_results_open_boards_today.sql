-- MKT-108 M5 stage 3b, Ledger's rulings 2026-12-14 (docs/m5_stage3b_ledger_rulings.md), items 1 and 19.
-- STATUS: APPLIED 2026-12-14 ~12:35 PM ET as mkt108_m5f_results_open_boards_today (operator's yes).
--
-- What changes (two existing functions replaced; nothing dropped, no table touched, no grant changed):
--
-- 1. member_results: draw results are open IN FULL to every signed-in member, back to the first
--    row on record (item 19). The 45-day / full-record window no longer applies to results. It
--    still applies to boards (member_boards) and matches (member_matches), which are untouched.
--    The 400-day span limit per call stays. A signed-out caller still gets nothing.
--
-- 2. member_access: two more fields in the same json answer.
--      results_from  = the first date with a draw result on record (so the Results screen knows
--                      how far back its pager may go).
--      boards_today  = for today's boards, one word each, so the home's waiting line is never
--                      untrue (item 1):
--                        'written' = a whole board is stored and counts as posted (same late-board
--                                    rule as member_boards: set on or before its own date, and
--                                    before any result of its part of the day was stored);
--                        'closed'  = no such board, and a result of that part of today is already
--                                    stored, so no board can count as posted any more;
--                        'open'    = no board yet, and one can still be posted.
--                      Pro is told about all three boards. FREE IS TOLD ABOUT THE ALL-DAY BOARD
--                      ONLY: nothing about Midday or Evening. The word says only whether the board
--                      exists; no number, score or time is in it. (Ledger's own Free line,
--                      "Today's All-Day board posts at 8:45 AM Eastern", already tells Free that.)
--
-- Callers today: the member web build only (lib/memberData.ts). Older builds ignore the new fields.

CREATE OR REPLACE FUNCTION public.member_results(p_from date, p_to date, p_stream text DEFAULT NULL)
RETURNS TABLE (date_et date, jurisdiction text, game text, session text, result_digits text, comboset_sorted text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT h.date_et, h.jurisdiction, h.game, h.session, h.result_digits, h.comboset_sorted
  FROM public.histories h
  WHERE auth.uid() IS NOT NULL
    AND h.jurisdiction IS NOT NULL
    AND h.date_et BETWEEN p_from AND p_to
    AND p_to - p_from <= 400
    AND (p_stream IS NULL OR h.jurisdiction = p_stream);
$$;

CREATE OR REPLACE FUNCTION public.member_access() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH t AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today),
  scopes AS (
    SELECT s.scope FROM (VALUES ('allday'), ('midday'), ('evening')) AS s(scope)
    WHERE public.is_pro() OR s.scope = 'allday'
  ),
  picks AS (
    SELECT a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a, t
    WHERE a.slate_date = t.today AND a.posted_order IS NOT NULL
    GROUP BY a.scope, a.rank, a.posted_order
  ),
  whole AS (
    SELECT p.scope, min(p.first_row_at) AS board_set_at
    FROM picks p GROUP BY p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ),
  said AS (
    SELECT sc.scope,
      CASE
        WHEN EXISTS (
          SELECT 1 FROM whole w, t
          WHERE w.scope = sc.scope
            AND (w.board_set_at AT TIME ZONE 'America/New_York')::date <= t.today
            AND NOT EXISTS (SELECT 1 FROM public.histories h
                            WHERE h.date_et = t.today AND h.jurisdiction IS NOT NULL
                              AND (sc.scope = 'allday' OR h.session = sc.scope)
                              AND h.created_at < w.board_set_at)
        ) THEN 'written'
        WHEN EXISTS (
          SELECT 1 FROM public.histories h, t
          WHERE h.date_et = t.today AND h.jurisdiction IS NOT NULL
            AND (sc.scope = 'allday' OR h.session = sc.scope)
        ) THEN 'closed'
        ELSE 'open'
      END AS word
    FROM scopes sc
  )
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'pro', public.is_pro(),
    'history_from', public.member_history_from(),
    'signal_checks_left', CASE WHEN public.is_pro() THEN NULL ELSE
      GREATEST(0, 1 - COALESCE((SELECT m.used FROM public.member_signal_checks m
                                WHERE m.user_id = auth.uid() AND m.day_et = (now() AT TIME ZONE 'America/New_York')::date), 0)) END,
    'today_et', (SELECT today FROM t),
    'results_from', (SELECT min(h.date_et) FROM public.histories h WHERE h.jurisdiction IS NOT NULL),
    'boards_today', (SELECT json_object_agg(s.scope, s.word) FROM said s)) END;
$$;

-- Grants are kept by CREATE OR REPLACE (authenticated + service_role may execute; anon may not).
--
-- ROLLBACK: re-run the two CREATE FUNCTION bodies for member_results and member_access from
--   2026_12_14_mkt108_m5a_member_read_functions.sql with CREATE OR REPLACE.
