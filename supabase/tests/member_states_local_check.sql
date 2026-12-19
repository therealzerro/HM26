-- WEBAPP-UI-3: the states list and the tracked-number choices, on a THROWAWAY local Postgres only (scripts/sqlcheck/member_states.sh).
-- The first part runs BEFORE the migration (old rows), the second after it.
\set ON_ERROR_STOP 1
GRANT authenticated TO postgres; GRANT anon TO postgres;
CREATE TEMP TABLE out (k text, ok boolean, said text); GRANT ALL ON out TO PUBLIC;
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
CREATE FUNCTION pg_temp.me(p text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('test.uid', CASE WHEN p = '' THEN '' ELSE '00000000-0000-4000-8000-0000000000' || p END, false) $$;
DO $$
DECLARE t date := (now() AT TIME ZONE 'America/New_York')::date; b uuid := '00000000-0000-4000-8000-0000000000b2'; a uuid := '00000000-0000-4000-8000-0000000000a1'; j jsonb; r text;
BEGIN
  -- what stood before
  INSERT INTO out VALUES ('backfill: the list starts with the saved state', (SELECT states = ARRAY['GA'] FROM public.profiles WHERE user_id = b), NULL);
  INSERT INTO out VALUES ('backfill: a tracked state is now "Pick states", every state is "All states"', (SELECT string_agg(mode || ':' || array_to_string(states, '+'), ' ' ORDER BY digits) FROM public.member_tracked WHERE user_id = a) = 'pick:NJ all:', NULL);
  -- the cap, Free
  PERFORM pg_temp.me('b2');
  j := public.member_states(); INSERT INTO out VALUES ('Free: cap 2', (j->>'cap')::int = 2 AND j->'used' = '["GA"]', j::text);
  INSERT INTO out VALUES ('Free: a second state', (public.member_states_set(ARRAY['GA', 'FL'])->>'ok')::boolean, NULL);
  j := public.member_states_set(ARRAY['GA', 'FL', 'NJ']); INSERT INTO out VALUES ('Free: a third is refused, nothing is changed', j->>'why' = 'count' AND j->'states' = '["GA", "FL"]', j::text);
  INSERT INTO out VALUES ('the first state is the saved state every other reader uses', (SELECT home_stream = 'GA' FROM public.profiles WHERE user_id = b), NULL);
  PERFORM public.member_states_set(ARRAY['FL', 'GA', 'FL']); INSERT INTO out VALUES ('order is kept, each once', (SELECT states = ARRAY['FL', 'GA'] AND home_stream = 'FL' FROM public.profiles WHERE user_id = b), NULL);
  INSERT INTO out VALUES ('an unknown state is refused', pg_temp.try($q$SELECT public.member_states_set(ARRAY['XX'])$q$) LIKE '%Choose a state%', NULL);
  -- the live build writes home_stream alone
  UPDATE public.profiles SET home_stream = 'NJ' WHERE user_id = b;
  INSERT INTO out VALUES ('the live build''s save puts its state first', (SELECT states = ARRAY['NJ', 'GA'] FROM public.profiles WHERE user_id = b), NULL);
  INSERT INTO public.profiles (user_id, home_stream) VALUES ('00000000-0000-4000-8000-0000000000c3', 'TX');
  INSERT INTO out VALUES ('the live build''s first save makes the list', (SELECT states = ARRAY['TX'] FROM public.profiles WHERE user_id = '00000000-0000-4000-8000-0000000000c3'), NULL);
  PERFORM public.member_states_set(ARRAY['GA', 'FL']);
  -- tracked numbers, Free
  INSERT INTO out VALUES ('Free: my states', (public.member_track_save('123', 'mine')->>'ok')::boolean, NULL);
  INSERT INTO out VALUES ('Free: one of them picked', (public.member_track_save('456', 'pick', ARRAY['FL'])->>'ok')::boolean, NULL);
  INSERT INTO out VALUES ('Free: all states is Pro', public.member_track_save('789', 'all')->>'why' = 'state', NULL);
  INSERT INTO out VALUES ('Free: a state outside the list is Pro', public.member_track_save('789', 'pick', ARRAY['NJ'])->>'why' = 'state', NULL);
  INSERT INTO out VALUES ('the live build''s call still works', (public.member_track_add('789', 'GA')->>'ok')::boolean AND public.member_track_add('789', NULL)->>'why' = 'state', NULL);
  INSERT INTO out VALUES ('Free: the 4th is refused as count', public.member_track_save('111', 'mine')->>'why' = 'count', NULL);
  INSERT INTO out VALUES ('same number, same choice: no second row', (public.member_track_save('123', 'mine')->>'already')::boolean, NULL);
  UPDATE public.member_tracked SET created_at = now() - interval '5 days' WHERE user_id = b;
  INSERT INTO out VALUES ('"drawn" means drawn in that choice: both my states, not NJ', (SELECT string_agg(d->>'stream', ' ' ORDER BY d->>'stream') FROM jsonb_array_elements(public.member_tracked_list()) x, jsonb_array_elements(x->'draws') d WHERE x->>'digits' = '123') = 'FL GA', NULL);
  PERFORM public.member_states_set(ARRAY['NJ']);
  INSERT INTO out VALUES ('the list changes, "my states" follows it', (SELECT string_agg(d->>'stream', ' ') FROM jsonb_array_elements(public.member_tracked_list()) x, jsonb_array_elements(x->'draws') d WHERE x->>'digits' = '123') = 'NJ', NULL);
  INSERT INTO out VALUES ('a picked state no longer on Free''s list is kept and paused', (SELECT bool_and(NOT (x->>'active')::boolean) AND count(*) = 2 FROM jsonb_array_elements(public.member_tracked_list()) x WHERE x->>'mode' = 'pick'), NULL);
  -- Pro, then the end of Pro
  PERFORM pg_temp.me('a1');
  j := public.member_states_set(ARRAY['NJ', 'GA', 'FL', 'TX', 'NY', 'OH', 'PA', 'MI']); INSERT INTO out VALUES ('Pro: eight', (j->>'ok')::boolean AND jsonb_array_length(j->'used') = 8, j::text);
  INSERT INTO out VALUES ('Pro: a ninth is refused', public.member_states_set(ARRAY['NJ', 'GA', 'FL', 'TX', 'NY', 'OH', 'PA', 'MI', 'VA'])->>'why' = 'count', NULL);
  INSERT INTO out VALUES ('Pro: several picked states on one number', (public.member_track_save('123', 'pick', ARRAY['GA', 'NJ'])->>'ok')::boolean, NULL);
  UPDATE public.member_tracked SET created_at = now() - interval '5 days' WHERE user_id = a;
  INSERT INTO out VALUES ('they are drawn in those two only', (SELECT string_agg(d->>'stream', ' ' ORDER BY d->>'stream') FROM jsonb_array_elements(public.member_tracked_list()) x, jsonb_array_elements(x->'draws') d WHERE x->>'digits' = '123' AND x->>'mode' = 'pick' AND jsonb_array_length(x->'picked') = 2) = 'GA NJ', NULL);
  r := pg_temp.try('SELECT public.member_week()'); INSERT INTO out VALUES ('the Monday card still answers', r = 'OK', r);
  UPDATE public.pro_entitlements SET status = 'revoked' WHERE user_id = a;
  j := public.member_states(); INSERT INTO out VALUES ('Pro ended: all eight kept, the first two used', jsonb_array_length(j->'states') = 8 AND j->'used' = '["NJ", "GA"]', j::text);
  j := public.member_states_set(ARRAY['NJ', 'FL', 'TX', 'NY', 'OH', 'PA', 'MI']); INSERT INTO out VALUES ('Pro ended: one taken away is allowed', (j->>'ok')::boolean AND j->'used' = '["NJ", "FL"]', j::text);
  INSERT INTO out VALUES ('Pro ended: one added is not', public.member_states_set(ARRAY['NJ', 'FL', 'TX', 'NY', 'OH', 'PA', 'VA'])->>'why' = 'count', NULL);
  PERFORM pg_temp.me('d4'); INSERT INTO out VALUES ('no state yet: "my states" asks for one', public.member_track_save('123', 'mine')->>'why' = 'home' AND public.member_states()->'states' = '[]', NULL);
  PERFORM public.member_count('block_open.states'); INSERT INTO out VALUES ('the offer is counted under its name', EXISTS (SELECT 1 FROM public.member_event_days WHERE name = 'block_open.states'), NULL);
END $$;
SET ROLE authenticated;
INSERT INTO out VALUES ('a member cannot write the list around the limit', pg_temp.try($q$UPDATE public.profiles SET states = ARRAY['GA']$q$) LIKE '42501%', NULL);
INSERT INTO out VALUES ('nor read another''s cap', pg_temp.try($q$SELECT public.member_states_used('00000000-0000-4000-8000-0000000000b2')$q$) LIKE '42501%', NULL);
RESET ROLE; SET ROLE anon;
INSERT INTO out VALUES ('signed out: refused', pg_temp.try('SELECT public.member_states()') LIKE '42501%' AND pg_temp.try($q$SELECT public.member_states_set(ARRAY['GA'])$q$) LIKE '42501%', NULL);
RESET ROLE;
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS r, k, CASE WHEN ok THEN '' ELSE said END AS said FROM out;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) AS passed FROM out;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM out WHERE ok IS NOT TRUE) THEN RAISE EXCEPTION 'CHECK FAILED'; END IF; END $$;
