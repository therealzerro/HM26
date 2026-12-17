-- CTA-2 item 11 (Ledger 12/16 11:13 PM ET): the member's own week. DRAFT. NOT APPLIED: applying it is the operator's own word.
-- Needs 2026_12_17_cta2_ladder.sql applied first (member_tracked_on). ADDITIVE ONLY: one new function, no table, nothing changed.
-- Apply BEFORE the member web build that uses it; without it that build shows no card.
--
--   member_week()   the last full week, Monday to Sunday, Eastern. Read each time, so a late result re-grades by itself.
--     Pro    plays logged, how many matched straight and in any order, how many still wait for a result, and every draw of a tracked
--            number in that week (only draws whose cutoff came after the tracking began, as in member_tracked_list).
--     Free   the count of plays logged and the state when all were in one. No grade and no tracked draw is sent, so the covered card
--            cannot hint at one.
--   Counts only. No money, no other member, no board.

CREATE OR REPLACE FUNCTION public.member_week() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE
  me uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_to date := v_today - extract(isodow FROM v_today)::int;   -- the Sunday before this week's Monday
  v_from date := v_to - 6;
  v_pro boolean; v_n int; v_s int; v_a int; v_w int; v_states int; v_state text; v_tracked int; v_draws jsonb;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  v_pro := public.is_pro(me);
  SELECT count(*), count(DISTINCT p.jurisdiction), min(p.jurisdiction) INTO v_n, v_states, v_state
    FROM public.member_plays p WHERE p.user_id = me AND p.deleted_at IS NULL AND p.draw_date BETWEEN v_from AND v_to;
  IF NOT v_pro THEN
    RETURN jsonb_build_object('pro', false, 'from', v_from, 'to', v_to, 'plays', v_n, 'state', CASE WHEN v_states = 1 THEN v_state END);
  END IF;
  SELECT count(*) FILTER (WHERE g.grade = 'straight'), count(*) FILTER (WHERE g.grade = 'any_order'), count(*) FILTER (WHERE g.grade = 'pending') INTO v_s, v_a, v_w
    FROM (SELECT public.play_grade(p.digits, p.kind, p.draw_date, p.jurisdiction, p.session) AS grade
          FROM public.member_plays p WHERE p.user_id = me AND p.deleted_at IS NULL AND p.draw_date BETWEEN v_from AND v_to) g;
  SELECT count(*) INTO v_tracked FROM public.member_tracked_on(me) t WHERE t.active;
  WITH t AS (SELECT o.digits, o.jurisdiction, o.created_at, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(o.digits, '') c) AS mine FROM public.member_tracked_on(me) o WHERE o.active),
  h AS MATERIALIZED (
    SELECT row_number() OVER () AS id, x.date_et, x.jurisdiction, x.session, x.result_digits, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(x.result_digits, '') c) AS ds
    FROM public.histories x WHERE x.jurisdiction IS NOT NULL AND x.session IN ('midday', 'evening') AND x.date_et BETWEEN v_from AND v_to AND x.result_digits ~ '^[0-9]{3}$'),
  d AS (   -- one line per number and draw, even when it is tracked for a state and for every state
    SELECT DISTINCT t.digits AS tracked, h.id, h.date_et, h.jurisdiction, h.session, h.result_digits
    FROM t JOIN h ON h.ds = t.mine AND (t.jurisdiction IS NULL OR h.jurisdiction = t.jurisdiction) AND public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at)
  SELECT coalesce(jsonb_agg(jsonb_build_object('tracked', d.tracked, 'date', d.date_et, 'stream', d.jurisdiction, 'session', d.session, 'digits', d.result_digits)
                            ORDER BY d.date_et, d.session DESC, d.jurisdiction, d.tracked), '[]'::jsonb) INTO v_draws FROM d;
  RETURN jsonb_build_object('pro', true, 'from', v_from, 'to', v_to, 'plays', v_n, 'state', CASE WHEN v_states = 1 THEN v_state END,
    'straight', v_s, 'any_order', v_a, 'waiting', v_w, 'tracked', v_tracked, 'draws', v_draws);
END $f$;
REVOKE ALL ON FUNCTION public.member_week() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_week() TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_week();
