-- WEB-2 section 4 — THE PLAYED LOG (plan docs/plans/WEB2_S4_PLAYED_LOG.md, accepted by Ledger 12/16 7:06 PM with change 2).
-- DRAFT, NOT APPLIED. Applying it is the operator's word (PUBLISH BATCH). Needs: draw_cutoffs (MKT-107), is_pro (OPS-12),
-- is_internal_account (OPS-12), console_require_operator (OPS-13), histories. All applied.
--
-- CHANGE 2 (Ledger 7:06 PM): a play closes at its draw's BET CUTOFF, never when the result is entered. Results are often entered
-- hours after the draw; closing then would let a member log a number after it was drawn and be graded a match: a false record.
--   * close = that draw's bet cutoff from draw_cutoffs (Eastern). Where one part of the day holds two draws (TX Morning and
--     Midday, GA Evening and Night, ...), the EARLIER cutoff closes the part of the day: a play is graded against every draw in it,
--     so it must close before the first of them.
--   * no cutoff on file for that stream and part of the day: Midday closes 11:00 AM ET, Evening 6:00 PM ET. Ledger's rule:
--     12:00 PM / 6:00 PM, or the earliest known draw time for that slot in any state, whichever is earlier. Earliest known
--     (site/drawTimes.ts, read 12/15, in Eastern): Midday = Texas Morning 11:00 AM ET (< 12:00); Evening = 6:59 PM ET (> 6:00).
--     __tests__/playedLog.test.ts recomputes both from site/drawTimes.ts and fails if these two constants drift.
--   * the server refuses a play, an edit or a delete at or after its close. A play can be edited until close and not after.
--   * the close is stored on the row when it is written, and the ticker takes only plays whose last write came before it.
-- No stored grade: a play is graded when it is read, against histories, so a late import or a correction re-grades by itself.
-- No money field anywhere.

CREATE TABLE IF NOT EXISTS public.member_plays (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL,
  digits        text NOT NULL CHECK (digits ~ '^[0-9]{3}$'),
  kind          text NOT NULL CHECK (kind IN ('straight', 'any_order')),
  jurisdiction  text NOT NULL,
  session       text NOT NULL CHECK (session IN ('midday', 'evening')),
  draw_date     date NOT NULL,
  source        text NOT NULL CHECK (source IN ('signal', 'number_book', 'typed')),
  close_at      timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  CHECK (created_at < close_at AND updated_at < close_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS member_plays_one ON public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS member_plays_user_date ON public.member_plays (user_id, draw_date DESC);
CREATE INDEX IF NOT EXISTS member_plays_date ON public.member_plays (draw_date) WHERE deleted_at IS NULL;
ALTER TABLE public.member_plays ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_plays FROM PUBLIC, anon, authenticated;

-- Sharing: off by default; asked once, at the member's first match.
CREATE TABLE IF NOT EXISTS public.member_play_prefs (
  user_id         uuid PRIMARY KEY,
  share_plays     boolean NOT NULL DEFAULT false,
  share_asked_at  timestamptz
);
ALTER TABLE public.member_play_prefs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_play_prefs FROM PUBLIC, anon, authenticated;

-- THE close. One function; every write and the ticker ask it.
CREATE OR REPLACE FUNCTION public.play_close_at(p_date date, p_stream text, p_session text) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT ((p_date + COALESCE(min(c.cutoff_et), CASE WHEN p_session = 'midday' THEN TIME '11:00' ELSE TIME '18:00' END)) AT TIME ZONE 'America/New_York')
  FROM public.draw_cutoffs c WHERE c.stream = p_stream AND (c.cutoff_et < TIME '16:00') = (p_session = 'midday');
$f$;

-- Is there such a draw? The stream must be known: on the cutoff list, or with a result on record in the last 30 days (a stream
-- with no cutoff on file then closes at the fallback time above). Which parts of the day a stream draws is the app's list
-- (site/streams.ts); the sheet offers only those. When every cutoff on file for this part of the day is marked no-Sunday,
-- there is no draw on a Sunday. (Checked 12/17: every stream's every part of the day has a cutoff on file; the fallback is
-- for a row that goes missing or a stream added later.)
CREATE OR REPLACE FUNCTION public.play_draw_refusal(p_date date, p_stream text, p_session text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE
    WHEN p_session IS NULL OR p_session NOT IN ('midday', 'evening') THEN 'Choose Midday or Evening.'
    WHEN NOT EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = p_stream)
     AND NOT EXISTS (SELECT 1 FROM public.histories h WHERE h.jurisdiction = p_stream AND h.date_et > p_date - 30) THEN 'Choose a state from the list.'
    WHEN extract(dow FROM p_date) = 0
     AND EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = p_stream AND (c.cutoff_et < TIME '16:00') = (p_session = 'midday'))
     AND NOT EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = p_stream AND (c.cutoff_et < TIME '16:00') = (p_session = 'midday') AND NOT c.no_sunday)
      THEN 'That draw is not held on Sunday.'
  END;
$f$;

-- The draws a play may be written for: today and tomorrow, Midday and Evening, with whether each is still open.
CREATE OR REPLACE FUNCTION public.member_play_slots(p_stream text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  RETURN (SELECT jsonb_agg(jsonb_build_object('draw_date', d, 'session', s, 'close_at', public.play_close_at(d, p_stream, s),
            'open', public.play_draw_refusal(d, p_stream, s) IS NULL AND now() < public.play_close_at(d, p_stream, s),
            'refusal', public.play_draw_refusal(d, p_stream, s)) ORDER BY d, s DESC)
          FROM unnest(ARRAY[v_today, v_today + 1]) d, unnest(ARRAY['midday', 'evening']) s);
END $f$;

-- Write or edit one play (Pro only). p_id NULL = a new play.
CREATE OR REPLACE FUNCTION public.member_play_save(p_id uuid, p_digits text, p_kind text, p_stream text, p_session text, p_date date, p_source text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE
  v_user uuid := auth.uid(); v_today date := (now() AT TIME ZONE 'America/New_York')::date;
  v_close timestamptz; v_old public.member_plays; v_no text; v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_pro(v_user) THEN RAISE EXCEPTION 'The Played log is for Pro members.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_digits, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'Enter three digits.'; END IF;
  IF p_kind NOT IN ('straight', 'any_order') THEN RAISE EXCEPTION 'Choose straight or any order.'; END IF;
  IF p_source NOT IN ('signal', 'number_book', 'typed') THEN RAISE EXCEPTION 'bad request'; END IF;
  IF p_date IS NULL OR p_date < v_today OR p_date > v_today + 1 THEN RAISE EXCEPTION 'Choose today or tomorrow.'; END IF;
  v_no := public.play_draw_refusal(p_date, p_stream, p_session);
  IF v_no IS NOT NULL THEN RAISE EXCEPTION '%', v_no; END IF;
  v_close := public.play_close_at(p_date, p_stream, p_session);
  IF now() >= v_close THEN RAISE EXCEPTION 'This draw is closed. Plays close at the draw''s cutoff.'; END IF;
  IF p_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.member_plays WHERE id = p_id AND user_id = v_user AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'That play is not on your log.'; END IF;
    IF now() >= v_old.close_at THEN RAISE EXCEPTION 'This play is closed and can no longer be changed.'; END IF;
  END IF;
  IF (SELECT count(*) FROM public.member_plays WHERE user_id = v_user AND draw_date = p_date AND deleted_at IS NULL AND id IS DISTINCT FROM p_id) >= 100 THEN
    RAISE EXCEPTION 'The log holds 100 plays a day.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.member_plays WHERE user_id = v_user AND digits = p_digits AND kind = p_kind AND jurisdiction = p_stream
             AND session = p_session AND draw_date = p_date AND deleted_at IS NULL AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'That play is already on your log.';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at)
    VALUES (v_user, p_digits, p_kind, p_stream, p_session, p_date, p_source, v_close) RETURNING id INTO v_id;
  ELSE
    UPDATE public.member_plays SET digits = p_digits, kind = p_kind, jurisdiction = p_stream, session = p_session, draw_date = p_date,
           close_at = v_close, updated_at = now() WHERE id = p_id RETURNING id INTO v_id;
  END IF;
  RETURN jsonb_build_object('id', v_id, 'close_at', v_close);
END $f$;

CREATE OR REPLACE FUNCTION public.member_play_delete(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_close timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_pro(auth.uid()) THEN RAISE EXCEPTION 'The Played log is for Pro members.' USING ERRCODE = '42501'; END IF;
  SELECT close_at INTO v_close FROM public.member_plays WHERE id = p_id AND user_id = auth.uid() AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That play is not on your log.'; END IF;
  IF now() >= v_close THEN RAISE EXCEPTION 'This play is closed and stays on your log.'; END IF;
  UPDATE public.member_plays SET deleted_at = now() WHERE id = p_id;
END $f$;

-- Graded on read. straight = a straight play whose draw came out in its exact order; any_order = the same three digits in any
-- order (a straight play in another order included, as boards are graded); pending = no result for that draw yet; none = otherwise.
CREATE OR REPLACE FUNCTION public.play_grade(p_digits text, p_kind text, p_date date, p_stream text, p_session text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH r AS (
    SELECT h.result_digits FROM public.histories h
    WHERE h.date_et = p_date AND h.jurisdiction = p_stream AND h.session = p_session AND h.result_digits ~ '^[0-9]{3}$'
  ), srt AS (SELECT (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(p_digits, '') c) AS mine)
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM r) THEN 'pending'
    WHEN p_kind = 'straight' AND EXISTS (SELECT 1 FROM r WHERE r.result_digits = p_digits) THEN 'straight'
    WHEN EXISTS (SELECT 1 FROM r, srt WHERE (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(r.result_digits, '') c) = srt.mine) THEN 'any_order'
    ELSE 'none' END;
$f$;

-- The member's own plays, graded. Pro only (a member who was Pro and is now Free still sees nothing: the log is a Pro screen).
CREATE OR REPLACE FUNCTION public.member_plays(p_from date, p_to date)
RETURNS TABLE (id uuid, digits text, kind text, jurisdiction text, session text, draw_date date, source text, close_at timestamptz,
               open boolean, grade text, results text[], created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT p.id, p.digits, p.kind, p.jurisdiction, p.session, p.draw_date, p.source, p.close_at, now() < p.close_at,
         public.play_grade(p.digits, p.kind, p.draw_date, p.jurisdiction, p.session),
         ARRAY(SELECT h.result_digits FROM public.histories h WHERE h.date_et = p.draw_date AND h.jurisdiction = p.jurisdiction
               AND h.session = p.session AND h.result_digits ~ '^[0-9]{3}$' ORDER BY h.created_at),
         p.created_at
  FROM public.member_plays p
  WHERE auth.uid() IS NOT NULL AND public.is_pro(auth.uid()) AND p.user_id = auth.uid() AND p.deleted_at IS NULL
    AND p.draw_date BETWEEN p_from AND p_to AND p_to - p_from <= 400
  ORDER BY p.draw_date DESC, p.session DESC, p.created_at DESC;
$f$;

CREATE OR REPLACE FUNCTION public.member_play_prefs() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE coalesce(
    (SELECT jsonb_build_object('share', f.share_plays, 'asked', f.share_asked_at IS NOT NULL, 'tag', right(md5(auth.uid()::text), 2))
     FROM public.member_play_prefs f WHERE f.user_id = auth.uid()),
    jsonb_build_object('share', false, 'asked', false, 'tag', right(md5(auth.uid()::text), 2))) END;
$f$;

CREATE OR REPLACE FUNCTION public.member_play_share(p_on boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF auth.uid() IS NULL OR p_on IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.member_play_prefs (user_id, share_plays, share_asked_at) VALUES (auth.uid(), p_on, now())
  ON CONFLICT (user_id) DO UPDATE SET share_plays = EXCLUDED.share_plays, share_asked_at = coalesce(public.member_play_prefs.share_asked_at, now());
  RETURN public.member_play_prefs();
END $f$;

-- Ticker line 6: matched plays of members who chose to share, for one day. Only plays whose last write came before their close.
-- Carries the 2-character tag (from a hash of the account id, never the id), the number, the grade and the draw. No name, no
-- email, no count of plays, no amount. Operator and test accounts are left out. Any signed-in member may read it (Free too).
CREATE OR REPLACE FUNCTION public.ticker_plays(p_date date)
RETURNS TABLE (tag text, digits text, grade text, jurisdiction text, session text, draw_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT x.tag, x.digits, x.grade, x.jurisdiction, x.session, x.draw_date FROM (
    SELECT right(md5(p.user_id::text), 2) AS tag, p.digits, public.play_grade(p.digits, p.kind, p.draw_date, p.jurisdiction, p.session) AS grade,
           p.jurisdiction, p.session, p.draw_date, p.updated_at
    FROM public.member_plays p JOIN public.member_play_prefs f ON f.user_id = p.user_id AND f.share_plays
    WHERE auth.uid() IS NOT NULL AND p.draw_date = p_date AND p.deleted_at IS NULL
      AND p.created_at < p.close_at AND p.updated_at < p.close_at
      AND p.close_at = public.play_close_at(p.draw_date, p.jurisdiction, p.session)   -- a cutoff moved earlier after the play: not shared
      AND NOT public.is_internal_account(p.user_id)
  ) x WHERE x.grade IN ('straight', 'any_order')
  ORDER BY (x.grade = 'straight') DESC, x.updated_at DESC LIMIT 12;
$f$;

-- The operator's row: plays logged and plays matched per day, last 30 days. No member detail.
CREATE OR REPLACE FUNCTION public.console_plays(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (WITH p AS (
      SELECT p.draw_date, public.play_grade(p.digits, p.kind, p.draw_date, p.jurisdiction, p.session) AS grade, p.user_id
      FROM public.member_plays p WHERE p.deleted_at IS NULL AND p.draw_date > v_today - 30 AND NOT public.is_internal_account(p.user_id)
    ), day AS (SELECT v_today + 1 - i AS d FROM generate_series(0, 30) i)
    SELECT jsonb_build_object('members', (SELECT count(DISTINCT user_id) FROM p), 'sharing', (SELECT count(*) FROM public.member_play_prefs f WHERE f.share_plays AND NOT public.is_internal_account(f.user_id)),
      'by_day', (SELECT jsonb_agg(jsonb_build_object('key', to_char(day.d, 'YYYY-MM-DD'),
          'logged', (SELECT count(*) FROM p WHERE p.draw_date = day.d),
          'matched', (SELECT count(*) FROM p WHERE p.draw_date = day.d AND p.grade IN ('straight', 'any_order')),
          'straight', (SELECT count(*) FROM p WHERE p.draw_date = day.d AND p.grade = 'straight')) ORDER BY day.d DESC) FROM day)));
END $f$;

REVOKE ALL ON FUNCTION public.play_close_at(date, text, text), public.play_draw_refusal(date, text, text), public.play_grade(text, text, date, text, text),
  public.member_play_slots(text), public.member_play_save(uuid, text, text, text, text, date, text), public.member_play_delete(uuid),
  public.member_plays(date, date), public.member_play_prefs(), public.member_play_share(boolean), public.ticker_plays(date), public.console_plays(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_play_slots(text), public.member_play_save(uuid, text, text, text, text, date, text), public.member_play_delete(uuid),
  public.member_plays(date, date), public.member_play_prefs(), public.member_play_share(boolean), public.ticker_plays(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.play_close_at(date, text, text), public.play_draw_refusal(date, text, text), public.play_grade(text, text, date, text, text),
  public.console_plays(uuid) TO service_role;

-- CHECK AFTER APPLYING (read-only; no play is written by the check):
--   SELECT public.play_close_at(DATE '2026-12-18', 'TX', 'midday');   -- 2026-12-18 10:30 ET (Morning cutoff, the earlier of two)
--   SELECT public.play_close_at(DATE '2026-12-18', 'GA', 'evening');  -- the earlier of GA's two evening cutoffs
--   SELECT public.play_draw_refusal(DATE '2026-12-20', 'SC', 'midday'); -- 'That draw is not held on Sunday.' (12/20 is a Sunday)
--   SELECT public.play_grade('123', 'straight', <a past date>, <stream>, <session>) on a known result: straight / any_order / none.
--   as anon: SELECT public.member_plays(current_date, current_date);  -- permission denied
-- ROLLBACK
--   DROP FUNCTION public.console_plays(uuid), public.ticker_plays(date), public.member_play_share(boolean), public.member_play_prefs(),
--     public.member_plays(date, date), public.play_grade(text, text, date, text, text), public.member_play_delete(uuid),
--     public.member_play_save(uuid, text, text, text, text, date, text), public.member_play_slots(text), public.play_draw_refusal(date, text, text),
--     public.play_close_at(date, text, text);
--   DROP TABLE public.member_play_prefs; DROP TABLE public.member_plays;
