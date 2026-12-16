-- LATE BOARDS, FINAL (Ledger 2026-12-16 10:35 AM on the operator's 10:29 word; the operator's yes to build it, 2026-12-16).
-- APPLIED 2026-12-16 on the operator's yes (history row 20261216162531), check file run after it: every value as expected. Needs 2026_12_16_late_boards_after_draw.sql and 2026_12_15_ops13_console_pro.sql.
--
-- board_after_draw: the same columns. no_marks is now a TEST, not only a date: a pair or box table rebuild logged after the
--   board's first stored result and before the board was made, so the board could have been built with its own draw's result.
--   The three boards of June 15, 2026 stay named, so a trimmed log can never let them back in.
-- member_record_counts: every graded board counts, late or not, except a no_marks one. set_after is gone: timing is for the operator.
-- console_boards (new): the on-time and late split, for the operator's console only.
-- Nothing else changes: the 30-day totals are counted from member_matches, which already leaves out only the no_marks boards.

CREATE OR REPLACE FUNCTION public.board_after_draw(p_from date, p_to date)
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
  ), late AS (
    SELECT s.slate_date, s.scope, s.board_set_at, NOT bool_or(s.before) AS after_draw,
           array_agg(s.stream || '|' || s.session ORDER BY s.stream, s.session) FILTER (WHERE NOT s.before) AS late_draws
    FROM said s GROUP BY s.slate_date, s.scope, s.board_set_at HAVING NOT bool_and(s.before)
  )
  SELECT l.slate_date, l.scope, l.board_set_at, l.after_draw, l.late_draws,
         l.slate_date = DATE '2026-06-15' OR EXISTS (
           SELECT 1 FROM public.audit_logs g
           WHERE g.action IN ('rebuild_datasets_zk6', 'rebuild_pair_datasets_zk6') AND g.created_at < l.board_set_at
             AND g.created_at > (SELECT min(h.created_at) FROM public.histories h
                                 WHERE h.date_et = l.slate_date AND h.jurisdiction IS NOT NULL AND (l.scope = 'allday' OR h.session = l.scope)))
  FROM late l;
$$;

CREATE OR REPLACE FUNCTION public.member_record_counts() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH d AS (SELECT DATE '2026-04-09' AS lo, (now() AT TIME ZONE 'America/New_York')::date - 2 AS hi),
  picks AS (
    SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.combo_set) AS combo_set
    FROM public.adaptive_tracking a, d
    WHERE auth.uid() IS NOT NULL AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening') AND a.slate_date BETWEEN d.lo AND d.hi
    GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
  ), bare AS (
    SELECT l.slate_date, l.scope FROM d, public.board_after_draw(d.lo, d.hi) l WHERE l.no_marks
  ), kept AS (
    SELECT p.slate_date, p.scope FROM picks p
    WHERE NOT EXISTS (SELECT 1 FROM bare b WHERE b.slate_date = p.slate_date AND b.scope = p.scope)
    GROUP BY p.slate_date, p.scope
    HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
  ), cut AS (
    SELECT DISTINCT c.stream, CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session
    FROM public.draw_cutoffs c
  ), signal AS (
    SELECT p.slate_date, p.scope, p.rank,
           COALESCE(max(CASE WHEN h.result_digits = p.posted_order THEN 2 WHEN h.result_digits IS NOT NULL THEN 1 END), 0) AS best
    FROM picks p JOIN kept USING (slate_date, scope)
    LEFT JOIN (public.histories h JOIN cut ON cut.stream = h.jurisdiction AND cut.session = h.session)
      ON h.date_et = p.slate_date AND h.comboset_sorted = p.combo_set AND (p.scope = 'allday' OR h.session = p.scope)
    GROUP BY p.slate_date, p.scope, p.rank
  )
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'from', (SELECT lo FROM d), 'through', (SELECT hi FROM d),
    'boards', (SELECT count(*) FROM kept),
    'straight', (SELECT count(*) FROM signal WHERE best = 2),
    'any_order', (SELECT count(*) FROM signal WHERE best = 1),
    'no_match', (SELECT count(*) FROM signal WHERE best = 0)) END;
$$;

-- The operator's split. A match here is one board, number and draw, as the member screens list them.
CREATE OR REPLACE FUNCTION public.console_boards(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_lo date := DATE '2026-04-09'; v_hi date := (now() AT TIME ZONE 'America/New_York')::date - 1;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (
    WITH picks AS (
      SELECT a.slate_date, a.scope, a.rank, a.posted_order, min(a.combo_set) AS combo_set FROM public.adaptive_tracking a
      WHERE a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening') AND a.slate_date BETWEEN v_lo AND v_hi
      GROUP BY a.slate_date, a.scope, a.rank, a.posted_order
    ), l AS (SELECT * FROM public.board_after_draw(v_lo, v_hi)),
    board AS (
      SELECT p.slate_date, p.scope, CASE WHEN l.no_marks THEN 'out' WHEN l.after_draw THEN 'after_all' WHEN l.slate_date IS NOT NULL THEN 'after_some' ELSE 'on_time' END AS kind, l.late_draws
      FROM picks p LEFT JOIN l ON l.slate_date = p.slate_date AND l.scope = p.scope
      GROUP BY p.slate_date, p.scope, l.slate_date, l.no_marks, l.after_draw, l.late_draws
      HAVING count(*) = 6 AND count(DISTINCT p.rank) = 6 AND min(p.rank) = 1 AND max(p.rank) = 6
    ), cut AS (SELECT DISTINCT c.stream, CASE WHEN c.cutoff_et < TIME '16:00' THEN 'midday' ELSE 'evening' END AS session FROM public.draw_cutoffs c),
    hit AS (
      SELECT DISTINCT b.slate_date, b.scope, p.rank, h.jurisdiction, h.session, h.result_digits, h.result_digits = p.posted_order AS straight,
             b.late_draws IS NOT NULL AND (h.jurisdiction || '|' || h.session) = ANY (b.late_draws) AS late
      FROM board b JOIN picks p USING (slate_date, scope)
      JOIN public.histories h ON h.date_et = b.slate_date AND h.comboset_sorted = p.combo_set AND (b.scope = 'allday' OR h.session = b.scope)
      JOIN cut ON cut.stream = h.jurisdiction AND cut.session = h.session WHERE b.kind <> 'out'
    ), day AS (SELECT v_hi - i AS d FROM generate_series(0, 29) i)
    SELECT jsonb_build_object('from', v_lo, 'through', v_hi,
      'on_time', (SELECT count(*) FROM board WHERE kind = 'on_time'), 'after_some', (SELECT count(*) FROM board WHERE kind = 'after_some'),
      'after_all', (SELECT count(*) FROM board WHERE kind = 'after_all'), 'left_out', (SELECT count(*) FROM board WHERE kind = 'out'),
      'matches_on_time', (SELECT count(*) FROM hit WHERE NOT late), 'matches_late', (SELECT count(*) FROM hit WHERE late),
      'straight_on_time', (SELECT count(*) FROM hit WHERE NOT late AND straight), 'straight_late', (SELECT count(*) FROM hit WHERE late AND straight),
      'by_day', (SELECT jsonb_agg(jsonb_build_object('key', to_char(day.d, 'YYYY-MM-DD'),
          'on_time', (SELECT count(*) FROM board b WHERE b.slate_date = day.d AND b.kind = 'on_time'),
          'late', (SELECT count(*) FROM board b WHERE b.slate_date = day.d AND b.kind <> 'on_time'),
          'matches_on_time', (SELECT count(*) FROM hit x WHERE x.slate_date = day.d AND NOT x.late),
          'matches_late', (SELECT count(*) FROM hit x WHERE x.slate_date = day.d AND x.late)) ORDER BY day.d DESC) FROM day)));
END $f$;
REVOKE ALL ON FUNCTION public.console_boards(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_boards(uuid) TO service_role;

-- ROLLBACK: run board_after_draw and member_record_counts again from 2026_12_16_late_boards_after_draw.sql (as CREATE OR REPLACE);
--   DROP FUNCTION public.console_boards(uuid);
