-- LATE BOARDS, 1b (Ledger amendment 2026-12-16 8:39 AM; operator confirmed). ONE function decides; every surface asks it.
-- STATUS: APPLIED 2026-12-16 on the operator's yes in the session (2026-12-16, about 11 AM Eastern); history row 20261216150804 late_boards_after_draw. Do not edit: a change is a new migration.
--
-- board_before_draw (new): THE test, the 12/14 rule moved out of site_public_matches unchanged (Ledger 9:57 AM: no second test).
--   A board is before a draw when it was set before that draw's bet cutoff: the latest cutoff of the stream and part of the day.
-- board_after_draw (new): the boards that fail it for at least one draw they cover. late_draws names those draws (stream|session);
--   after_draw is true when no draw is left that the board came before. So a board set between draws is split draw by draw: its
--   later matches are verified, its earlier ones are labelled and left out of the total.
--   It returns a date, a board's name, a time and draw names; never a number. So the phone app and the reels may ask it with
--   the public key. no_marks = 1c: the engine could have read the board's own result. Three boards of June 15, 2026.
-- member_matches: the same rows, less the matches of a no_marks board. Labels are the screens' work, from member_board_times.
-- member_record_counts: boards that came after every draw are counted on their own as set_after; a draw before the board is no match.
-- member_board_times: three columns more (after_draw, late_draws, no_marks), so it is dropped and made again.
-- site_public_boards: a board set after a draw is no longer left out; one column more at the end, after_draw.
-- site_public_matches: a match whose draw the board came after is kept, with after_draw true (one column more), except a no_marks board's. No cutoff on file = still not shown.

CREATE FUNCTION public.board_before_draw(p_set_at timestamptz, p_date date, p_stream text, p_session text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE(p_set_at < ((p_date + max(c.cutoff_et)) AT TIME ZONE 'America/New_York'), false)
  FROM public.draw_cutoffs c WHERE c.stream = p_stream AND (c.cutoff_et < TIME '16:00') = (p_session = 'midday');
$$;

CREATE FUNCTION public.board_after_draw(p_from date, p_to date)
RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_draw boolean, late_draws text[], no_marks boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at
    FROM public.adaptive_tracking a
    WHERE a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening')
      AND a.slate_date BETWEEN GREATEST(p_from, DATE '2026-04-09') AND p_to
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), whole AS (
    SELECT p.slate_date, p.scope, min(p.first_row_at) AS board_set_at FROM picks p GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ), draw AS (
    SELECT DISTINCT c.stream, CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session FROM public.draw_cutoffs c
  ), said AS (
    SELECT w.slate_date, w.scope, w.board_set_at, d.stream, d.session, public.board_before_draw(w.board_set_at, w.slate_date, d.stream, d.session) AS before
    FROM whole w JOIN draw d ON w.scope = 'allday' OR d.session = w.scope
    WHERE w.board_set_at > ((w.slate_date + TIME '08:31') AT TIME ZONE 'America/New_York')   -- no cutoff is earlier
  )
  SELECT s.slate_date, s.scope, s.board_set_at, NOT bool_or(s.before),
         array_agg(s.stream || '|' || s.session ORDER BY s.stream, s.session) FILTER (WHERE NOT s.before), s.slate_date = DATE '2026-06-15'
  FROM said s GROUP BY s.slate_date, s.scope, s.board_set_at HAVING NOT bool_and(s.before);
$$;
REVOKE ALL ON FUNCTION public.board_before_draw(timestamptz, date, text, text), public.board_after_draw(date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.board_before_draw(timestamptz, date, text, text) FROM anon, authenticated;   -- the project grants new functions to them by default
-- site_build: a view's reader must itself be allowed to call the functions inside the view.
GRANT EXECUTE ON FUNCTION public.board_after_draw(date, date) TO anon, authenticated, service_role, site_build;
GRANT EXECUTE ON FUNCTION public.board_before_draw(timestamptz, date, text, text) TO service_role, site_build;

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
                WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday'))
    -- 1c: a board that could have read its own result carries no mark at all.
    AND NOT EXISTS (SELECT 1 FROM public.board_after_draw(p_from, p_to) l
                    WHERE l.no_marks AND l.slate_date = b.slate_date AND l.scope = b.scope);
$$;

CREATE OR REPLACE FUNCTION public.member_record_counts() RETURNS json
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
  ), late AS (
    SELECT l.slate_date, l.scope FROM d, public.board_after_draw(d.lo, d.hi) l WHERE l.after_draw
  ), kept AS (
    SELECT w.* FROM whole w WHERE NOT EXISTS (SELECT 1 FROM late l WHERE l.slate_date = w.slate_date AND l.scope = w.scope)
  ), cut AS (
    SELECT DISTINCT c.stream, CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session
    FROM public.draw_cutoffs c
  ), signal AS (
    SELECT p.slate_date, p.scope, p.rank,
           COALESCE(max(CASE WHEN h.result_digits = p.posted_order THEN 2 WHEN h.result_digits IS NOT NULL THEN 1 END), 0) AS best
    FROM picks p JOIN kept w USING (slate_date, scope)
    LEFT JOIN (public.histories h JOIN cut ON cut.stream = h.jurisdiction AND cut.session = h.session)
      ON h.date_et = p.slate_date AND h.comboset_sorted = p.combo_set AND (p.scope = 'allday' OR h.session = p.scope)
     AND public.board_before_draw(w.board_set_at, p.slate_date, h.jurisdiction, h.session)
    GROUP BY p.slate_date, p.scope, p.rank
  )
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'from', (SELECT lo FROM d), 'through', (SELECT hi FROM d),
    'boards', (SELECT count(*) FROM kept),
    'set_after', (SELECT count(*) FROM late),
    'straight', (SELECT count(*) FROM signal WHERE best = 2),
    'any_order', (SELECT count(*) FROM signal WHERE best = 1),
    'no_match', (SELECT count(*) FROM signal WHERE best = 0)) END;
$$;

DROP FUNCTION public.member_board_times();
CREATE FUNCTION public.member_board_times()
RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_results boolean,
               after_draw boolean, late_draws text[], no_marks boolean)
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
                   AND (w.scope = 'allday' OR h.session = w.scope) AND h.created_at < w.board_set_at),
         COALESCE(l.after_draw, false), COALESCE(l.late_draws, '{}'), COALESCE(l.no_marks, false)
  FROM whole w
  LEFT JOIN public.board_after_draw(public.member_history_from(), (now() AT TIME ZONE 'America/New_York')::date) l
    ON l.slate_date = w.slate_date AND l.scope = w.scope
  WHERE w.board_set_at > ((w.slate_date + TIME '08:31') AT TIME ZONE 'America/New_York');
$$;
REVOKE ALL ON FUNCTION public.member_board_times() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_board_times() TO authenticated, service_role;

CREATE OR REPLACE VIEW public.site_public_boards AS
WITH picks AS (
  SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.created_at) AS first_row_at, max(a.energy_score) AS energy
  FROM public.adaptive_tracking a
  WHERE a.posted_order IS NOT NULL AND a.scope = ANY (ARRAY['allday'::text, 'midday'::text, 'evening'::text])
    AND a.slate_date >= '2026-04-09'::date AND public.site_board_released(a.slate_date, a.scope)
  GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
), whole AS (
  SELECT picks.slate_date, picks.scope, min(picks.first_row_at) AS board_set_at FROM picks GROUP BY picks.slate_date, picks.scope
  HAVING count(*) = 6 AND count(DISTINCT picks.rank) = 6 AND min(picks.rank) = 1 AND max(picks.rank) = 6
)
SELECT p.slate_date, p.scope, p.rank, p.posted_order, w.board_set_at, p.energy, COALESCE(l.after_draw, false) AS after_draw
FROM picks p JOIN whole w USING (slate_date, scope)
LEFT JOIN public.board_after_draw(DATE '2026-04-09', (now() AT TIME ZONE 'America/New_York')::date) l ON l.slate_date = p.slate_date AND l.scope = p.scope;

CREATE OR REPLACE VIEW public.site_public_matches AS
SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order, h.jurisdiction, h.session,
  CASE WHEN h.result_digits = b.posted_order THEN 'straight'::text ELSE 'box'::text END AS match_type,
  NOT public.board_before_draw(b.board_set_at, b.slate_date, h.jurisdiction, h.session) AS after_draw
FROM public.site_public_boards b
JOIN public.adaptive_tracking a ON a.slate_date = b.slate_date AND a.scope = b.scope AND a.rank = b.rank AND a.posted_order = b.posted_order
JOIN public.histories h ON h.date_et = b.slate_date AND h.comboset_sorted = a.combo_set AND (b.scope = 'allday' OR h.session = b.scope)
WHERE EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday'))
  AND NOT EXISTS (SELECT 1 FROM public.board_after_draw(DATE '2026-04-09', (now() AT TIME ZONE 'America/New_York')::date) l
                  WHERE l.no_marks AND l.slate_date = b.slate_date AND l.scope = b.scope);

-- ROLLBACK: DROP FUNCTION public.member_board_times(); then run member_matches, member_record_counts and member_board_times (with
--   its grants) from 2026_12_16_m5r2_covered_matches_and_record_counts.sql; then
--   site_public_matches from 2026_12_14_mkt107_site_late_board_rule.sql with ", false AS after_draw" added, and the old body of site_public_boards from
--   2026_12_15_mkt111_site_board.sql with ", false AS after_draw" kept as its last column (a column cannot be dropped by
--   "create or replace", and other views read this one); last, DROP FUNCTION public.board_after_draw(date, date), public.board_before_draw(timestamptz, date, text, text);
