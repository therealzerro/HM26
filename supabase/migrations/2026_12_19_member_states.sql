-- WEBAPP-UI-3 items 1 and 4 (Ledger 12/18): "Your state(s)", one list on the account, and tracked numbers that read it.
-- DRAFT. NOT APPLIED: applying it is the operator's own word (Gate 2). Apply BEFORE the member web build that uses it.
-- Safe under the build that is live now: every function it calls keeps its name, its arguments and its answers.
--
--   profiles.states            the list, first choice first, at most 8. home_stream stays and is always the list's first state, so every
--                              reader of it (list mail, the members view, the live app) goes on being right.
--   member_ladder()            + states_free 2, states_pro 8 (constants/ladder.ts is the mirror).
--   member_states()            {states, used, cap, pro}. After Pro ends the extra states are KEPT and only the first 2 are used.
--   member_states_set(list)    the member's own row only. Adding past the plan's cap is an answer, {ok:false, why:'count'}; taking one
--                              away or changing the order is always allowed.
--   member_tracked             + mode: 'mine' (the list above, read each time), 'all', 'pick' (states[]). Rows there now keep their state as
--                              'pick', or 'all' where they were tracked for every state.
--   member_track_save(...)     the three choices. member_track_add(digits, state) stays for the build that is live now.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS states text[] NOT NULL DEFAULT '{}';
UPDATE public.profiles SET states = ARRAY[home_stream] WHERE home_stream IS NOT NULL AND states = '{}';
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_states_known;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_states_known CHECK (cardinality(states) <= 8 AND array_position(states, NULL) IS NULL AND states <@ ARRAY['AR','AZ','CA','CO','CT','DC','DE','FL','GA','IA','ID','IL','IN','KS','KY','LA','ME,NH,VT','MI','MN','MO','MS','NC','NE','NJ','NM','NY','OH','OK','ON','PA','QC','SC','TN','TX','VA','W.Canada','WA','WI','WV']::text[]);
-- No browser role gets a write on this column: the limit is checked in member_states_set.

-- The two never part. The live app (and an old page left open) writes home_stream alone: that state goes first and takes the place of the first.
CREATE OR REPLACE FUNCTION public.profiles_states_sync() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $f$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.states) = 0 AND NEW.home_stream IS NOT NULL THEN NEW.states := ARRAY[NEW.home_stream]; END IF;
  ELSIF NEW.states IS NOT DISTINCT FROM OLD.states AND NEW.home_stream IS DISTINCT FROM OLD.home_stream THEN
    NEW.states := CASE WHEN NEW.home_stream IS NULL THEN '{}'::text[] ELSE ARRAY[NEW.home_stream] || array_remove(OLD.states[2:], NEW.home_stream) END;
  END IF;
  NEW.home_stream := NEW.states[1];
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS profiles_states_sync ON public.profiles;
CREATE TRIGGER profiles_states_sync BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_states_sync();

CREATE OR REPLACE FUNCTION public.member_ladder() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$
  SELECT '{"log_days": 7, "tracked_free": 3, "tracked_pro": 50, "search_days": 45, "trial_days": 7, "states_free": 2, "states_pro": 8}'::jsonb;
$f$;
CREATE OR REPLACE FUNCTION public.member_states_cap(p_user uuid) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT (public.member_ladder() ->> CASE WHEN public.is_pro(p_user) THEN 'states_pro' ELSE 'states_free' END)::int;
$f$;
-- The states that count now: the first of the list, up to the plan's cap.
CREATE OR REPLACE FUNCTION public.member_states_used(p_user uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce((SELECT p.states[1:public.member_states_cap(p_user)] FROM public.profiles p WHERE p.user_id = p_user), '{}'::text[]);
$f$;
CREATE OR REPLACE FUNCTION public.member_states() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE jsonb_build_object(
    'states', coalesce((SELECT p.states FROM public.profiles p WHERE p.user_id = auth.uid()), '{}'::text[]),
    'used', public.member_states_used(auth.uid()), 'cap', public.member_states_cap(auth.uid()), 'pro', public.is_pro(auth.uid())) END;
$f$;
CREATE OR REPLACE FUNCTION public.member_states_set(p_states text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_old text[]; v_new text[];
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('member_states:' || me::text));   -- two taps at once may not pass the limit together
  SELECT p.states INTO v_old FROM public.profiles p WHERE p.user_id = me;
  SELECT coalesce(array_agg(x.s ORDER BY x.i), '{}'::text[]) INTO v_new   -- each once, in the order given
    FROM (SELECT u.s, min(u.i) AS i FROM unnest(coalesce(p_states, '{}'::text[])) WITH ORDINALITY u(s, i) WHERE u.s IS NOT NULL GROUP BY u.s) x;
  IF NOT v_new <@ coalesce(v_old, '{}'::text[]) AND cardinality(v_new) > public.member_states_cap(me) THEN RETURN public.member_states() || jsonb_build_object('ok', false, 'why', 'count'); END IF;
  BEGIN
    INSERT INTO public.profiles (user_id, states) VALUES (me, v_new)
      ON CONFLICT (user_id) DO UPDATE SET states = excluded.states, updated_at = now();
  EXCEPTION WHEN check_violation THEN RAISE EXCEPTION 'Choose a state from the list.';
  END;
  RETURN public.member_states() || '{"ok": true}'::jsonb;
END $f$;

-- Tracked numbers: the three choices.
ALTER TABLE public.member_tracked ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'pick', ADD COLUMN IF NOT EXISTS states text[] NOT NULL DEFAULT '{}';
UPDATE public.member_tracked SET mode = 'all' WHERE mode = 'pick' AND states = '{}' AND jurisdiction IS NULL;
UPDATE public.member_tracked SET states = ARRAY[jurisdiction] WHERE mode = 'pick' AND states = '{}' AND jurisdiction IS NOT NULL;
ALTER TABLE public.member_tracked DROP CONSTRAINT IF EXISTS member_tracked_mode;
ALTER TABLE public.member_tracked ADD CONSTRAINT member_tracked_mode CHECK (CASE mode WHEN 'pick' THEN cardinality(states) BETWEEN 1 AND 8 WHEN 'all' THEN states = '{}' WHEN 'mine' THEN states = '{}' ELSE false END);
DROP INDEX IF EXISTS public.member_tracked_one;
CREATE UNIQUE INDEX member_tracked_one ON public.member_tracked (user_id, digits, mode, states);

-- Which rows count now, and where each looks (look NULL = every state). Pro: all. Free: the first 3 that look only inside the states in use.
DROP FUNCTION IF EXISTS public.member_tracked_on(uuid);
CREATE FUNCTION public.member_tracked_on(p_user uuid) RETURNS TABLE (id uuid, digits text, mode text, picked text[], states text[], created_at timestamptz, active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH me AS (SELECT public.is_pro(p_user) AS pro, public.member_states_used(p_user) AS used),
  r AS (SELECT t.id, t.digits, t.mode, t.states AS picked, t.created_at, me.pro, CASE t.mode WHEN 'all' THEN NULL WHEN 'mine' THEN me.used ELSE t.states END AS look,
               me.pro OR (cardinality(me.used) > 0 AND t.mode <> 'all' AND (t.mode = 'mine' OR t.states <@ me.used)) AS may
        FROM public.member_tracked t, me WHERE t.user_id = p_user)
  SELECT r.id, r.digits, r.mode, r.picked, r.look, r.created_at,
         r.pro OR (r.may AND row_number() OVER (PARTITION BY r.may ORDER BY r.created_at, r.id) <= (public.member_ladder() ->> 'tracked_free')::int)
  FROM r;
$f$;

-- Add one. A limit is an answer, not an error: {ok:false, why:'count'|'state'|'home'|'full'}.
CREATE OR REPLACE FUNCTION public.member_track_save(p_digits text, p_mode text, p_states text[] DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_pro boolean; v_used text[]; v_states text[]; v_n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  IF coalesce(p_digits, '') !~ '^[0-9]{3}$' THEN RAISE EXCEPTION 'Enter three digits.'; END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('mine', 'all', 'pick') THEN RAISE EXCEPTION 'bad request'; END IF;
  SELECT coalesce(array_agg(DISTINCT s ORDER BY s), '{}'::text[]) INTO v_states FROM unnest(CASE WHEN p_mode = 'pick' THEN p_states ELSE '{}'::text[] END) s WHERE s IS NOT NULL;
  IF p_mode = 'pick' AND (cardinality(v_states) NOT BETWEEN 1 AND 8 OR EXISTS (SELECT 1 FROM unnest(v_states) s
       WHERE NOT EXISTS (SELECT 1 FROM public.draw_cutoffs c WHERE c.stream = s)
         AND NOT EXISTS (SELECT 1 FROM public.histories h WHERE h.jurisdiction = s AND h.date_et > (now() AT TIME ZONE 'America/New_York')::date - 30)))
    THEN RAISE EXCEPTION 'Choose a state from the list.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('member_tracked:' || me::text));   -- two taps at once may not pass the limit together
  v_pro := public.is_pro(me); v_used := public.member_states_used(me);
  IF EXISTS (SELECT 1 FROM public.member_tracked t WHERE t.user_id = me AND t.digits = p_digits AND t.mode = p_mode AND t.states = v_states) THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  IF p_mode = 'mine' AND cardinality(v_used) = 0 THEN RETURN jsonb_build_object('ok', false, 'why', 'home'); END IF;
  IF NOT v_pro THEN
    IF cardinality(v_used) = 0 THEN RETURN jsonb_build_object('ok', false, 'why', 'home'); END IF;
    IF p_mode = 'all' OR NOT v_states <@ v_used THEN RETURN jsonb_build_object('ok', false, 'why', 'state'); END IF;
    SELECT count(*) INTO v_n FROM public.member_tracked t WHERE t.user_id = me AND t.mode <> 'all' AND t.states <@ v_used;
    IF v_n >= (public.member_ladder() ->> 'tracked_free')::int THEN RETURN jsonb_build_object('ok', false, 'why', 'count'); END IF;
  ELSE
    SELECT count(*) INTO v_n FROM public.member_tracked t WHERE t.user_id = me;
    IF v_n >= (public.member_ladder() ->> 'tracked_pro')::int THEN RETURN jsonb_build_object('ok', false, 'why', 'full'); END IF;
  END IF;
  INSERT INTO public.member_tracked (user_id, digits, jurisdiction, mode, states)
    VALUES (me, p_digits, CASE WHEN cardinality(v_states) = 1 THEN v_states[1] END, p_mode, v_states);
  RETURN jsonb_build_object('ok', true);
END $f$;
-- The build that is live now: one state, or every state.
CREATE OR REPLACE FUNCTION public.member_track_add(p_digits text, p_stream text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  SELECT public.member_track_save(p_digits, CASE WHEN p_stream IS NULL THEN 'all' ELSE 'pick' END, CASE WHEN p_stream IS NULL THEN '{}'::text[] ELSE ARRAY[p_stream] END);
$f$;

-- The list, as before, with the choice made. `jurisdiction` stays for the live build: the one state, or null.
CREATE OR REPLACE FUNCTION public.member_tracked_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  WITH t AS (SELECT o.*, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(o.digits, '') c) AS mine FROM public.member_tracked_on(auth.uid()) o),
  h AS MATERIALIZED (   -- one pass over the week's draws
    SELECT x.date_et, x.jurisdiction, x.session, x.result_digits, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(x.result_digits, '') c) AS ds
    FROM public.histories x WHERE auth.uid() IS NOT NULL AND x.jurisdiction IS NOT NULL AND x.session IN ('midday', 'evening')
      AND x.date_et > (now() AT TIME ZONE 'America/New_York')::date - 7 AND x.result_digits ~ '^[0-9]{3}$')
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'digits', t.digits, 'mode', t.mode, 'picked', t.picked, 'since', t.created_at, 'active', t.active,
    'jurisdiction', CASE WHEN cardinality(t.states) = 1 THEN t.states[1] END,
    'draws', CASE WHEN t.active THEN coalesce((SELECT jsonb_agg(jsonb_build_object('date', h.date_et, 'stream', h.jurisdiction, 'session', h.session, 'digits', h.result_digits)
                                                                ORDER BY h.date_et DESC, h.session, h.jurisdiction)
        FROM h WHERE h.ds = t.mine AND (t.states IS NULL OR h.jurisdiction = ANY (t.states))
          AND public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at), '[]'::jsonb) ELSE '[]'::jsonb END)
    ORDER BY t.created_at DESC, t.id), '[]'::jsonb) FROM t;
$f$;

-- The Monday card (2026_12_17_cta2_week.sql), reading the same choice. Nothing else in it is changed.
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
  WITH t AS (SELECT o.digits, o.states, o.created_at, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(o.digits, '') c) AS mine FROM public.member_tracked_on(me) o WHERE o.active),
  h AS MATERIALIZED (
    SELECT row_number() OVER () AS id, x.date_et, x.jurisdiction, x.session, x.result_digits, (SELECT string_agg(c, '' ORDER BY c) FROM regexp_split_to_table(x.result_digits, '') c) AS ds
    FROM public.histories x WHERE x.jurisdiction IS NOT NULL AND x.session IN ('midday', 'evening') AND x.date_et BETWEEN v_from AND v_to AND x.result_digits ~ '^[0-9]{3}$'),
  d AS (   -- one line per number and draw, even when it is tracked for a state and for every state
    SELECT DISTINCT t.digits AS tracked, h.id, h.date_et, h.jurisdiction, h.session, h.result_digits
    FROM t JOIN h ON h.ds = t.mine AND (t.states IS NULL OR h.jurisdiction = ANY (t.states)) AND public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at)
  SELECT coalesce(jsonb_agg(jsonb_build_object('tracked', d.tracked, 'date', d.date_et, 'stream', d.jurisdiction, 'session', d.session, 'digits', d.result_digits)
                            ORDER BY d.date_et, d.session DESC, d.jurisdiction, d.tracked), '[]'::jsonb) INTO v_draws FROM d;
  RETURN jsonb_build_object('pro', true, 'from', v_from, 'to', v_to, 'plays', v_n, 'state', CASE WHEN v_states = 1 THEN v_state END,
    'straight', v_s, 'any_order', v_a, 'waiting', v_w, 'tracked', v_tracked, 'draws', v_draws);
END $f$;

-- The Pro offer opened from "Your state(s)" is counted under its own name.
ALTER TABLE public.member_event_days DROP CONSTRAINT IF EXISTS member_event_days_name_check;
ALTER TABLE public.member_event_days ADD CONSTRAINT member_event_days_name_check CHECK (name ~ '^((block_open|door_facebook|door_site|claim)\.(board|pairs|patterns|budget|record|check|pill|account|more|triple|home|howto|log|track|track_state|search_days|search_state|states)|number_saved|state_picked)$');

REVOKE ALL ON FUNCTION public.member_ladder(), public.member_states_cap(uuid), public.member_states_used(uuid), public.member_states(), public.member_states_set(text[]), public.member_tracked_on(uuid),
  public.member_track_save(text, text, text[]), public.member_track_add(text, text), public.member_tracked_list(), public.member_week(), public.profiles_states_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_ladder(), public.member_states(), public.member_states_set(text[]), public.member_track_save(text, text, text[]), public.member_track_add(text, text),
  public.member_tracked_list(), public.member_week() TO authenticated, service_role;

-- CHECK AFTER APPLYING (read-only):
--   SELECT count(*) FROM public.profiles WHERE home_stream IS DISTINCT FROM states[1];   -- 0
--   SELECT count(*) FROM public.member_tracked WHERE mode = 'pick' AND states IS DISTINCT FROM ARRAY[jurisdiction];   -- 0
-- ROLLBACK: delete tracked rows of mode 'mine' and of several states first (the older functions cannot read them); drop trigger and function
--   profiles_states_sync, member_states, member_states_set, member_track_save, member_tracked_on; re-run member_ladder, member_tracked_on,
--   member_track_add and member_tracked_list from 2026_12_17_cta2_ladder.sql and member_week from 2026_12_17_cta2_week.sql; drop
--   member_states_used, member_states_cap; then drop the columns profiles.states, member_tracked.mode and .states and put member_tracked_one back.
