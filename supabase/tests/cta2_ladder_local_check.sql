-- CTA-2 ladder, checked on a THROWAWAY local Postgres only. Never on live: it writes plays and tracked numbers.
-- sh scripts/sqlcheck/run.sh supabase/tests/pro_week_local_stubs.sql supabase/tests/cta2_ladder_local_stubs.sql supabase/migrations/2026_12_17_pro_week_1.sql \
--   supabase/migrations/2026_12_17_web2_s4_played_log.sql supabase/migrations/2026_12_17_cta2_ladder.sql supabase/tests/cta2_ladder_local_check.sql
\set ON_ERROR_STOP 1
GRANT authenticated TO postgres; GRANT anon TO postgres;
CREATE TEMP TABLE out (k text, ok boolean, said text); GRANT ALL ON out TO PUBLIC;
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
CREATE FUNCTION pg_temp.me(p text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('test.uid', CASE WHEN p = '' THEN '' ELSE '00000000-0000-4000-8000-0000000000' || p END, false) $$;
INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-0000000000' || x)::uuid, x || '@example.com' FROM unnest(ARRAY['a1', 'b2', 'c3', 'd4', 'ff']) x;
INSERT INTO public.profiles VALUES ('00000000-0000-4000-8000-0000000000a1', 'NJ', NULL), ('00000000-0000-4000-8000-0000000000b2', 'GA', NULL), ('00000000-0000-4000-8000-0000000000d4', 'GA', NULL);
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES ('00000000-0000-4000-8000-0000000000a1', 'facebook', NULL, 'check');
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator');
DO $$
DECLARE t date := (now() AT TIME ZONE 'America/New_York')::date; r text; j jsonb; b uuid := '00000000-0000-4000-8000-0000000000b2'; v_id uuid;
BEGIN
  INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted, game)
    SELECT d, s, 'evening', x, x, 'G' FROM (VALUES (t - 1, 'GA', '321'), (t - 1, 'NJ', '123'), (t - 45, 'GA', '213'), (t - 46, 'GA', '132'), (t - 60, 'NJ', '312'), (t + 1, 'GA', '999')) v(d, s, x);
  -- Free logs a play
  PERFORM pg_temp.me('b2');
  r := pg_temp.try(format($q$SELECT public.member_play_save(NULL, '123', 'straight', 'GA', 'evening', %L, 'typed')$q$, t + 1));
  INSERT INTO out VALUES ('Free: a play is saved', r = 'OK', r);
  INSERT INTO out VALUES ('window never opened: no Pro week from a play', NOT public.is_pro(b), NULL);
  INSERT INTO public.member_plays (user_id, digits, kind, jurisdiction, session, draw_date, source, close_at, created_at, updated_at)
    SELECT b, '456', 'straight', 'GA', 'evening', t - n, 'typed', now() - interval '1 hour', now() - interval '2 hours', now() - interval '2 hours' FROM unnest(ARRAY[1, 6, 7, 30]) n;
  INSERT INTO out VALUES ('Free reads 7 days back (today and 6 before)', (SELECT count(*) = 3 AND min(draw_date) = t - 6 FROM public.member_plays(t - 120, t + 1)), (SELECT min(draw_date)::text FROM public.member_plays(t - 120, t + 1)));
  j := public.member_ladder_facts();
  INSERT INTO out VALUES ('facts: the week, the state, the older plays kept', (j->>'plays_week')::int = 3 AND j->>'week_state' = 'GA' AND (j->>'plays_kept')::int = 2, j::text);
  -- Free removes an open play of theirs
  SELECT id INTO v_id FROM public.member_plays(t, t + 1) WHERE draw_date = t + 1;
  INSERT INTO out VALUES ('Free removes an open play', pg_temp.try(format('SELECT public.member_play_delete(%L)', v_id)) = 'OK', NULL);
  -- tracked numbers, Free
  INSERT INTO out VALUES ('Free: 3 in own state', (public.member_track_add('123', 'GA')->>'ok')::boolean AND (public.member_track_add('456', 'GA')->>'ok')::boolean AND (public.member_track_add('789', 'GA')->>'ok')::boolean, NULL);
  INSERT INTO out VALUES ('Free: the 4th is refused as count', public.member_track_add('111', 'GA')->>'why' = 'count', NULL);
  INSERT INTO out VALUES ('Free: another state is refused as state', public.member_track_add('111', 'NJ')->>'why' = 'state', NULL);
  INSERT INTO out VALUES ('Free: every state is refused as state', public.member_track_add('111', NULL)->>'why' = 'state', NULL);
  INSERT INTO out VALUES ('same number again: no second row', (public.member_track_add('123', 'GA')->>'already')::boolean AND (SELECT count(*) = 3 FROM public.member_tracked), NULL);
  INSERT INTO out VALUES ('unknown state refused', pg_temp.try($q$SELECT public.member_track_add('111', 'XX')$q$) LIKE '%Choose a state%', NULL);
  INSERT INTO out VALUES ('yesterday''s draw is not an alert for a number tracked today', (SELECT bool_and(jsonb_array_length(x->'draws') = 0) FROM jsonb_array_elements(public.member_tracked_list()) x), NULL);
  UPDATE public.member_tracked SET created_at = now() - interval '5 days' WHERE digits = '123';
  INSERT INTO out VALUES ('tracked before the draw: the draw is listed, own state only', (SELECT x->'draws' FROM jsonb_array_elements(public.member_tracked_list()) x WHERE x->>'digits' = '123')->0->>'digits' = '321'
    AND (SELECT jsonb_array_length(x->'draws') FROM jsonb_array_elements(public.member_tracked_list()) x WHERE x->>'digits' = '123') = 1, NULL);
  -- search and results, Free
  j := public.member_number_draws('123');
  INSERT INTO out VALUES ('Free search: own state, 45 days counting today', (j->>'n')::int = 1 AND j->>'stream' = 'GA' AND (j->>'from')::date = t - 44, j::text);
  INSERT INTO out VALUES ('Free results: every state, back to the record''s own floor', (SELECT count(*) = 3 AND min(date_et) = t - 45 FROM public.member_results(t - 200, t)), (SELECT count(*)::text FROM public.member_results(t - 200, t)));
  -- no state chosen
  PERFORM pg_temp.me('c3');
  INSERT INTO out VALUES ('no state yet: track asks for it, search asks for it', public.member_track_add('123', 'GA')->>'why' = 'home' AND (public.member_number_draws('123')->>'need_state')::boolean, NULL);
  INSERT INTO out VALUES ('another member sees none of it', public.member_tracked_list() = '[]'::jsonb AND (public.member_ladder_facts()->>'plays_week')::int = 0, NULL);
  DELETE FROM public.member_tracked WHERE false;
  PERFORM public.member_track_remove((SELECT id FROM public.member_tracked WHERE digits = '123'));
  INSERT INTO out VALUES ('another member cannot remove it', (SELECT count(*) = 3 FROM public.member_tracked), NULL);
  -- Pro
  PERFORM pg_temp.me('a1');
  INSERT INTO out VALUES ('Pro: every state and any state', (public.member_track_add('123', NULL)->>'ok')::boolean AND (public.member_track_add('123', 'GA')->>'ok')::boolean AND (public.member_track_add('456', 'NJ')->>'ok')::boolean AND (public.member_track_add('457', 'NJ')->>'ok')::boolean, NULL);
  j := public.member_number_draws('123');
  INSERT INTO out VALUES ('Pro search: every state, all of it', (j->>'n')::int = 5 AND j->>'stream' IS NULL, j->>'n');
  INSERT INTO out VALUES ('Pro results unchanged', (SELECT count(*) = 5 FROM public.member_results(t - 200, t)), NULL);
  UPDATE public.member_tracked SET created_at = now() - interval '5 days' WHERE user_id = auth.uid() AND jurisdiction IS NULL;
  INSERT INTO out VALUES ('Pro: every-state alert lists both states', (SELECT jsonb_array_length(x->'draws') FROM jsonb_array_elements(public.member_tracked_list()) x WHERE x->>'jurisdiction' IS NULL) = 2, NULL);
  -- Pro ends: rows kept, only own-state ones stay on
  UPDATE public.pro_entitlements SET status = 'revoked' WHERE user_id = auth.uid();
  INSERT INTO out VALUES ('Pro ended: all 4 kept, own-state 2 on, the rest paused and silent', (SELECT count(*) = 4 AND count(*) FILTER (WHERE (x->>'active')::boolean) = 2
    AND bool_and((x->>'active')::boolean OR x->'draws' = '[]'::jsonb) FROM jsonb_array_elements(public.member_tracked_list()) x), public.member_tracked_list()::text);
  -- the first-play Pro week
  PERFORM pg_temp.me('b2');
  UPDATE public.pro_week_offer SET starts_at = now() - interval '1 day', ends_at = now() + interval '1 day';
  j := public.member_play_save(NULL, '222', 'straight', 'GA', 'evening', t + 1, 'typed');
  INSERT INTO out VALUES ('window open: a play starts nothing (sign-in does)', NOT (j->>'pro_week')::boolean AND NOT public.is_pro(b), j::text);
  UPDATE public.pro_week_offer SET ends_at = now() - interval '1 hour';
  j := public.member_play_save(NULL, '223', 'straight', 'GA', 'evening', t + 1, 'typed');
  INSERT INTO out VALUES ('window closed: the first play starts the Pro week, day 7 at 11:59 PM ET', (j->>'pro_week')::boolean AND public.is_pro(b)
    AND (SELECT expires_at = ((t + 6) + time '23:59') AT TIME ZONE 'America/New_York' FROM public.pro_entitlements WHERE user_id = b), j::text);
  INSERT INTO out VALUES ('in the Pro week the older plays are back', (SELECT count(*) FROM public.member_plays(t - 120, t + 1)) = 6, NULL);
  UPDATE public.pro_entitlements SET starts_at = now() - interval '9 days', expires_at = now() - interval '1 minute' WHERE user_id = b;
  j := public.member_play_save(NULL, '224', 'straight', 'GA', 'evening', t + 1, 'typed');
  INSERT INTO out VALUES ('once per account, ever', NOT (j->>'pro_week')::boolean AND NOT public.is_pro(b) AND (SELECT count(*) FROM public.pro_entitlements WHERE user_id = b) = 1, NULL);
  PERFORM pg_temp.me('ff');
  j := public.member_play_save(NULL, '224', 'straight', 'GA', 'evening', t + 1, 'typed');
  INSERT INTO out VALUES ('operator account: no Pro week', NOT (j->>'pro_week')::boolean, NULL);
  -- counts and delete
  INSERT INTO out VALUES ('personal counts carry tracked numbers', (public.member_personal_counts(b)->>'member_tracked')::int = 3, NULL);
  DELETE FROM public.pro_entitlements WHERE user_id = b; DELETE FROM auth.users WHERE id = b;
  INSERT INTO out VALUES ('account deleted: its tracked numbers go', (SELECT count(*) FROM public.member_tracked WHERE user_id = b) = 0, NULL);
END $$;
SET ROLE anon;
INSERT INTO out SELECT 'anon: ' || f, pg_temp.try('SELECT public.' || f) LIKE '42501%', NULL FROM unnest(ARRAY['member_ladder()', 'member_tracked_list()', $q$member_track_add('1','GA')$q$, $q$member_number_draws('123')$q$, 'member_ladder_facts()', $q$member_first_play_grant(NULL)$q$]) f;
SET ROLE authenticated;
INSERT INTO out SELECT 'member may not call the inner: ' || f, pg_temp.try('SELECT public.' || f) LIKE '42501%', pg_temp.try('SELECT public.' || f) FROM unnest(ARRAY['member_first_play_grant(NULL)', 'member_tracked_on(NULL)', 'member_log_from()', 'member_personal_counts(NULL)']) f;
INSERT INTO out SELECT 'member may not touch the table', pg_temp.try('SELECT * FROM public.member_tracked') LIKE '42501%', NULL;
RESET ROLE;
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END, k, CASE WHEN ok THEN '' ELSE said END FROM out ORDER BY ok, k;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' FROM out;
