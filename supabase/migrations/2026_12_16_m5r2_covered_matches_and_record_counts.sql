-- M5-R2 section 3 and LAUNCH-1 section 4d (Ledger 2026-12-16).
-- STATUS: DRAFT, NOT APPLIED. Needs the operator's yes. The web app works before it is applied: a Free member then simply
-- sees no match from a board that is still covered (as today), and the record block is not drawn.
--
-- 1. member_matches (same name, same columns, replaced in place; nothing dropped, no grant changed)
--      Unchanged: every match of every board this member may open.
--      New, for a member who may NOT open a board yet: a number of that board that MATCHED a graded draw.
--        The row holds that number, the draw it matched, the board's name and the match type. `rank` is NULL: the place on
--        the board is not told. No unmatched number, no score, no reading, no time of posting, no count of the rest.
--      A draw is "graded" when its result is on the ledger: the row comes from the result itself, so none can exist before it.
--      Same history window as before. Pro is unaffected: Pro opens every board.
-- 2. member_record_counts (new): four counts over every posted board since April 9, 2026, through two days ago, so a day
--      whose last results are entered the next morning is never counted as "no match". The same answer for every member.
--      Each posted number is counted once: exact order, else any order, else no match. The three add up to boards x 6.

-- 3. LATE BOARDS COUNT IN THE WEB APP (operator, 2026-12-16: "on the web app late boards DO count as verified!").
--      member_boards, member_matches and member_record_counts no longer leave out a board that was stored after its own date,
--      after its results, or after a stream's cutoff. This matches the phone app's Track record. A draw still needs its
--      stream and part of the day in draw_cutoffs (the list of streams we show). The public site's views are NOT changed.
-- 4. member_board_times (new): for every board NOT stored by 8:30 AM Eastern on its own date, when it was stored, and whether
--      results of its part of the day were already on the ledger. The app prints that time instead of "8:30 AM". It returns
--      no number, so it answers for a covered board too.

CREATE OR REPLACE FUNCTION public.member_boards(p_from date, p_to date)
RETURNS TABLE (slate_date date, scope text, rank integer, posted_order text, combo_set text,
               energy_score integer, signal_box real, signal_pburst real, signal_co real, signal_burst real,
               board_set_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order,
           min(a.combo_set) AS combo_set, max(a.energy_score) AS energy_score,
           max(a.signal_box) AS signal_box, max(a.signal_pburst) AS signal_pburst,
           max(a.signal_co) AS signal_co, max(a.signal_burst) AS signal_burst,
           min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a
    WHERE a.posted_order IS NOT NULL
      AND a.slate_date BETWEEN GREATEST(p_from, public.member_history_from()) AND p_to
      AND p_to - p_from <= 400
      AND public.member_board_visible(a.slate_date, a.scope)
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at
    FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  )
  SELECT p.slate_date, p.scope, p.rank, p.posted_order, p.combo_set,
         p.energy_score, p.signal_box, p.signal_pburst, p.signal_co, p.signal_burst, w.board_set_at
  FROM picks p JOIN whole w USING (slate_date, scope);
$$;

CREATE OR REPLACE FUNCTION public.member_matches(p_from date, p_to date)
RETURNS TABLE (slate_date date, scope text, rank integer, posted_order text,
               jurisdiction text, session text, result_digits text, match_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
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
  )
  SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order, h.jurisdiction, h.session, h.result_digits,
         CASE WHEN h.result_digits = b.posted_order THEN 'straight' ELSE 'box' END
  FROM b
  JOIN public.histories h
    ON h.date_et = b.slate_date AND h.comboset_sorted = b.combo_set AND h.jurisdiction IS NOT NULL
   AND (b.scope = 'allday' OR h.session = b.scope)
  WHERE EXISTS (SELECT 1 FROM public.draw_cutoffs c
                WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday'));
$$;

CREATE FUNCTION public.member_record_counts() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH d AS (SELECT DATE '2026-04-09' AS lo, (now() AT TIME ZONE 'America/New_York')::date - 2 AS hi),
  picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.combo_set) AS combo_set, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a, d
    WHERE auth.uid() IS NOT NULL AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening') AND a.slate_date BETWEEN d.lo AND d.hi
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ), cut AS (
    SELECT DISTINCT c.stream, CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session
    FROM public.draw_cutoffs c
  ), signal AS (
    SELECT p.slate_date, p.scope, p.rank,
           COALESCE(max(CASE WHEN h.result_digits = p.posted_order THEN 2 WHEN h.result_digits IS NOT NULL THEN 1 END), 0) AS best
    FROM picks p JOIN whole w USING (slate_date, scope)
    LEFT JOIN (public.histories h JOIN cut ON cut.stream = h.jurisdiction AND cut.session = h.session)
      ON h.date_et = p.slate_date AND h.comboset_sorted = p.combo_set AND (p.scope = 'allday' OR h.session = p.scope)
    GROUP BY p.slate_date, p.scope, p.rank
  )
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'from', (SELECT lo FROM d), 'through', (SELECT hi FROM d),
    'boards', (SELECT count(*) FROM whole),
    'straight', (SELECT count(*) FROM signal WHERE best = 2),
    'any_order', (SELECT count(*) FROM signal WHERE best = 1),
    'no_match', (SELECT count(*) FROM signal WHERE best = 0)) END;
$$;

CREATE FUNCTION public.member_board_times()
RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_results boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a
    WHERE auth.uid() IS NOT NULL AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening')
      AND a.slate_date >= public.member_history_from() AND a.slate_date <= (now() AT TIME ZONE 'America/New_York')::date
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  )
  SELECT w.slate_date, w.scope, w.board_set_at,
         EXISTS (SELECT 1 FROM public.histories h WHERE h.date_et = w.slate_date AND h.jurisdiction IS NOT NULL
                   AND (w.scope = 'allday' OR h.session = w.scope) AND h.created_at < w.board_set_at)
  FROM whole w
  WHERE w.board_set_at > ((w.slate_date + TIME '08:31') AT TIME ZONE 'America/New_York');
$$;
REVOKE ALL ON FUNCTION public.member_record_counts(), public.member_board_times() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_record_counts(), public.member_board_times() TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_record_counts(), public.member_board_times();
--   then run member_boards and member_matches, as CREATE OR REPLACE, from 2026_12_14_mkt108_m5a_member_read_functions.sql (same signature).
