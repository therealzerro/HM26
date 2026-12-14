-- MKT-108 M5, stage 2a — what a signed-in member may read, decided on the server.
-- STATUS: APPLIED 2026-12-14 as mkt108_m5a_member_read_functions (operator's yes).
--
-- ADDITIVE ONLY. No existing table, view, policy or grant is changed. The tables
-- still answer the public key after this migration; closing them is stage 2b and
-- waits for the M1-g deploys (the Admin app and the reel rig read them today).
--
-- THE RULES THESE FUNCTIONS APPLY (Ledger M5 rulings 2026-12-14, operator rulings 2026-12-14)
--   Boards   Free: the same release clock as the public site (site_board_released):
--                  All-Day 8:45 AM ET, Midday 4:30 PM ET, Evening 8:30 AM ET next day.
--            Pro:  all three as soon as they are written.
--   History  Free: the last 45 days (the public site's window: today minus 45).
--            Pro:  the full record back to April 9, 2026.
--            The same window for boards (Replay), matches (Track record) and results.
--   Late-board rule: identical to site_public_boards / site_public_matches, for
--            Free and Pro alike. A board first written after its date ended, or
--            after that date's results were stored, is not posted. A match counts
--            only when the board was set before that stream's latest cutoff.
--   Signal Check  Free: 1 per Eastern day, counted here. Pro: not limited.
--
-- Every function: SECURITY DEFINER, empty search_path, EXECUTE for `authenticated`
-- only. A caller with no signed-in user (auth.uid() is null) gets nothing.
-- Nothing here touches the engine, grading or any stored row except the member's
-- own Signal Check counter.

-- ── access ──────────────────────────────────────────────────────────────────
CREATE FUNCTION public.member_history_from() RETURNS date
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN 'infinity'::date
    WHEN public.is_pro() THEN DATE '2026-04-09'
    ELSE GREATEST(DATE '2026-04-09', (now() AT TIME ZONE 'America/New_York')::date - 45)
  END;
$$;

CREATE FUNCTION public.member_board_visible(p_date date, p_scope text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT auth.uid() IS NOT NULL
     AND p_scope IN ('allday', 'midday', 'evening')
     AND p_date >= public.member_history_from()
     AND (public.is_pro() OR public.site_board_released(p_date, p_scope));
$$;

-- ── boards (member home, Slates, Replay, Number Book "add from slate") ─────────
CREATE FUNCTION public.member_boards(p_from date, p_to date)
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
  ), posted AS (
    SELECT w.slate_date, w.scope, w.board_set_at
    FROM whole w
    WHERE (w.board_set_at AT TIME ZONE 'America/New_York')::date <= w.slate_date
      AND NOT EXISTS (SELECT 1 FROM public.histories h
                      WHERE h.date_et = w.slate_date AND h.jurisdiction IS NOT NULL
                        AND (w.scope = 'allday' OR h.session = w.scope)
                        AND h.created_at < w.board_set_at)
  )
  SELECT p.slate_date, p.scope, p.rank, p.posted_order, p.combo_set,
         p.energy_score, p.signal_box, p.signal_pburst, p.signal_co, p.signal_burst, w.board_set_at
  FROM picks p JOIN posted w USING (slate_date, scope);
$$;

-- ── matches (Track record, "today's matches", the number-detail state trail) ────
CREATE FUNCTION public.member_matches(p_from date, p_to date)
RETURNS TABLE (slate_date date, scope text, rank integer, posted_order text,
               jurisdiction text, session text, result_digits text, match_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT DISTINCT b.slate_date, b.scope, b.rank, b.posted_order, h.jurisdiction, h.session, h.result_digits,
         CASE WHEN h.result_digits = b.posted_order THEN 'straight' ELSE 'box' END
  FROM public.member_boards(p_from, p_to) b
  JOIN public.histories h
    ON h.date_et = b.slate_date AND h.comboset_sorted = b.combo_set AND h.jurisdiction IS NOT NULL
   AND (b.scope = 'allday' OR h.session = b.scope)
  JOIN LATERAL (SELECT max(c.cutoff_et) AS latest FROM public.draw_cutoffs c
                WHERE c.stream = h.jurisdiction AND (c.cutoff_et < TIME '16:00') = (h.session = 'midday')) cut
    ON cut.latest IS NOT NULL
  WHERE b.board_set_at < ((b.slate_date + cut.latest) AT TIME ZONE 'America/New_York');
$$;

-- ── results (the Results screen) ────────────────────────────────────────────
CREATE FUNCTION public.member_results(p_from date, p_to date, p_stream text DEFAULT NULL)
RETURNS TABLE (date_et date, jurisdiction text, game text, session text, result_digits text, comboset_sorted text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT h.date_et, h.jurisdiction, h.game, h.session, h.result_digits, h.comboset_sorted
  FROM public.histories h
  WHERE auth.uid() IS NOT NULL
    AND h.jurisdiction IS NOT NULL
    AND h.date_et BETWEEN GREATEST(p_from, public.member_history_from()) AND p_to
    AND p_to - p_from <= 400
    AND (p_stream IS NULL OR h.jurisdiction = p_stream);
$$;

-- ── Signal Check counter ────────────────────────────────────────────────────
CREATE TABLE public.member_signal_checks (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  day_et  date NOT NULL,
  used    integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (user_id, day_et)
);
ALTER TABLE public.member_signal_checks ENABLE ROW LEVEL SECURITY;   -- no policies: functions only
REVOKE ALL ON public.member_signal_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_signal_checks TO service_role;

-- Use one check. Free: allowed once per Eastern day. Pro: always allowed, not counted.
CREATE FUNCTION public.member_signal_check_use() RETURNS json
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_day  date := (now() AT TIME ZONE 'America/New_York')::date;
  v_used integer;
BEGIN
  IF v_user IS NULL THEN RETURN json_build_object('allowed', false, 'left', 0); END IF;
  IF public.is_pro() THEN RETURN json_build_object('allowed', true, 'left', NULL); END IF;
  INSERT INTO public.member_signal_checks AS m (user_id, day_et, used) VALUES (v_user, v_day, 1)
  ON CONFLICT (user_id, day_et) DO UPDATE SET used = m.used + 1 WHERE m.used < 1
  RETURNING m.used INTO v_used;
  RETURN json_build_object('allowed', v_used IS NOT NULL, 'left', 0);
END;
$$;

-- What the member's screens need to know about their own access. Unlocks nothing by itself.
CREATE FUNCTION public.member_access() RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'pro', public.is_pro(),
    'history_from', public.member_history_from(),
    'signal_checks_left', CASE WHEN public.is_pro() THEN NULL ELSE
      GREATEST(0, 1 - COALESCE((SELECT m.used FROM public.member_signal_checks m
                                WHERE m.user_id = auth.uid() AND m.day_et = (now() AT TIME ZONE 'America/New_York')::date), 0)) END,
    'today_et', (now() AT TIME ZONE 'America/New_York')::date) END;
$$;

-- ── grants: signed-in members only ──────────────────────────────────────────
REVOKE ALL ON FUNCTION public.member_history_from(), public.member_board_visible(date, text),
  public.member_boards(date, date), public.member_matches(date, date), public.member_results(date, date, text),
  public.member_signal_check_use(), public.member_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_history_from(), public.member_board_visible(date, text),
  public.member_boards(date, date), public.member_matches(date, date), public.member_results(date, date, text),
  public.member_signal_check_use(), public.member_access() TO authenticated, service_role;

-- ROLLBACK
--   DROP FUNCTION public.member_access(), public.member_signal_check_use(), public.member_results(date, date, text),
--     public.member_matches(date, date), public.member_boards(date, date),
--     public.member_board_visible(date, text), public.member_history_from();
--   DROP TABLE public.member_signal_checks;
