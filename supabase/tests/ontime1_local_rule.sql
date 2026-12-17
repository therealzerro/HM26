-- The one rule, copied by script from the two applied migrations (a jest test holds the copy to them).
CREATE FUNCTION public.board_before_draw(p_set_at timestamptz, p_date date, p_stream text, p_session text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE(p_set_at < ((p_date + max(c.cutoff_et)) AT TIME ZONE 'America/New_York'), false)
  FROM public.draw_cutoffs c WHERE c.stream = p_stream AND (c.cutoff_et < TIME '16:00') = (p_session = 'midday');
$$;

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

