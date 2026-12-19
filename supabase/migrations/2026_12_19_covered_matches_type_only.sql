-- BRIEF-2 addition 1 (Ledger 2026-12-19, 3:25 AM; replaces M5-R2 3b). NOT APPLIED until the operator's yes.
-- A board not open to this member yet: member_matches says HOW each matched number matched and NOTHING else.
-- Before: it sent the number, the state, the draw and the result (only the place was left out), so a Pro number could be read in the answer.
-- Now a covered row is: date, board, no place, a mark (#, ##, ...) in random order, no state, the board's own part of the day, no digits, and
-- the best type. One row per number, however many draws it matched. Rows of an open board are unchanged, and so are the columns,
-- the 1c rule (no_marks), the cutoff rule and who may call it.
-- The app hides the same things by itself (lib/coveredMatch.ts), so the app goes first and this after; either alone shows no digit.
-- One statement; running it again changes nothing.
CREATE OR REPLACE FUNCTION public.member_matches(p_from date, p_to date)
 RETURNS TABLE(slate_date date, scope text, rank integer, posted_order text, jurisdiction text, session text, result_digits text, match_type text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH covered_picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.combo_set) AS combo_set, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a
    WHERE auth.uid() IS NOT NULL
      AND a.posted_order IS NOT NULL
      AND a.scope IN ('allday', 'midday', 'evening')
      AND a.slate_date BETWEEN GREATEST(p_from, public.member_history_from(), (now() AT TIME ZONE 'America/New_York')::date - 2) AND p_to
      AND p_to - p_from <= 400
      AND NOT public.member_board_visible(a.slate_date, a.scope)
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), covered_whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at
    FROM covered_picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ), covered AS (
    SELECT p.slate_date, p.scope, p.posted_order, p.combo_set, w.board_set_at
    FROM covered_picks p JOIN covered_whole w USING (slate_date, scope)
  ), b AS (
    SELECT o.slate_date, o.scope, o.rank, o.posted_order, o.combo_set, o.board_set_at FROM public.member_boards(p_from, p_to) o
    UNION ALL
    SELECT c.slate_date, c.scope, NULL::integer, c.posted_order, c.combo_set, c.board_set_at FROM covered c
  ), m AS (
    SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order, h.jurisdiction, h.session, h.result_digits,
           CASE WHEN h.result_digits = b.posted_order THEN 'straight' ELSE 'box' END AS match_type
    FROM b
    JOIN public.histories h
      ON h.date_et = b.slate_date AND h.comboset_sorted = b.combo_set AND h.jurisdiction IS NOT NULL
     AND (b.scope = 'allday' OR h.session = b.scope)
    WHERE EXISTS (SELECT 1 FROM public.draw_cutoffs c
                  WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday'))
      -- 1c: a board that could have read its own result carries no mark at all.
      AND NOT EXISTS (SELECT 1 FROM public.board_after_draw(p_from, p_to) l
                      WHERE l.no_marks AND l.slate_date = b.slate_date AND l.scope = b.scope)
  ), finds AS (   -- covered: one row per number, its best type, the number itself left behind
    SELECT m.slate_date, m.scope, bool_or(m.match_type = 'straight') AS exact
    FROM m WHERE m.rank IS NULL GROUP BY m.slate_date, m.scope, m.posted_order
  )
  SELECT m.slate_date, m.scope, m.rank, m.posted_order, m.jurisdiction, m.session, m.result_digits, m.match_type FROM m WHERE m.rank IS NOT NULL
  UNION ALL
  SELECT f.slate_date, f.scope, NULL::integer, repeat('#', (row_number() OVER (PARTITION BY f.slate_date, f.scope ORDER BY random()))::integer), '',
         CASE WHEN f.scope = 'evening' THEN 'evening' ELSE 'midday' END, '', CASE WHEN f.exact THEN 'straight' ELSE 'box' END
  FROM finds f;
$function$;
-- Rollback: run the member_matches statement of 2026_12_16_late_boards_after_draw.sql again (the shape that was live before this).
