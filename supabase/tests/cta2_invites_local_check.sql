-- CTA-2 item 9, checked on a THROWAWAY local Postgres only. Never on live: it makes accounts and Pro months.
-- sh scripts/sqlcheck/run.sh supabase/tests/pro_week_local_stubs.sql supabase/tests/cta2_ladder_local_stubs.sql supabase/tests/cta2_invites_local_stubs.sql \
--   supabase/migrations/2026_12_17_pro_week_1.sql supabase/migrations/2026_12_17_cta2_invites.sql supabase/tests/cta2_invites_local_check.sql
\set ON_ERROR_STOP 1
GRANT authenticated TO postgres; GRANT anon TO postgres;
CREATE TEMP TABLE out (k text, ok boolean, said text); GRANT ALL ON out TO PUBLIC;
CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE p_sql; RETURN 'OK'; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
CREATE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-0000000000' || p)::uuid $$;
CREATE FUNCTION pg_temp.me(p text) RETURNS void LANGUAGE sql AS $$ SELECT set_config('test.uid', CASE WHEN p = '' THEN '' ELSE '00000000-0000-4000-8000-0000000000' || p END, false) $$;
-- a1 invites; b2, c3 join by the link; d4 joins without; e5 has Facebook Pro and invites f6; 07 is a test account's friend
INSERT INTO auth.users (id, email, email_confirmed_at) SELECT pg_temp.u(x), x || '@example.com', now() FROM unnest(ARRAY['a1', 'b2', 'c3', 'd4', 'e5', 'f6', '07', 'ff']) x;
INSERT INTO public.internal_accounts VALUES (pg_temp.u('ff'), 'operator');
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES (pg_temp.u('e5'), 'facebook', NULL, 'check');
DO $$
DECLARE j jsonb; a text; e text; o text; i int;
BEGIN
  PERFORM pg_temp.me('a1'); j := public.member_invite(); a := j ->> 'tag';
  INSERT INTO out VALUES ('a member has one link, the same each time', a ~ '^inv_[a-z0-9]{8}$' AND public.member_invite() ->> 'tag' = a, j::text);
  PERFORM pg_temp.me('e5'); e := public.member_invite() ->> 'tag';
  PERFORM pg_temp.me('ff'); o := public.member_invite() ->> 'tag';
  INSERT INTO public.member_signup_source (user_id, source_tag) VALUES (pg_temp.u('b2'), a), (pg_temp.u('c3'), a), (pg_temp.u('d4'), 'fb_page'), (pg_temp.u('f6'), e), (pg_temp.u('07'), o);

  PERFORM pg_temp.me('b2'); PERFORM public.member_invite_day(); PERFORM public.member_invite_day(); PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'three opens on one day count once', count(*) = 1, count(*)::text FROM public.member_visit_days WHERE user_id = pg_temp.u('b2');
  INSERT INTO out SELECT 'nothing is given on day one', count(*) = 0, count(*)::text FROM public.member_free_months;
  UPDATE public.member_visit_days SET day_et = day_et - 2 WHERE user_id = pg_temp.u('b2'); PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'nor on day two', count(*) = 0, count(*)::text FROM public.member_free_months;
  INSERT INTO public.member_visit_days SELECT user_id, day_et - 1 FROM public.member_visit_days WHERE user_id = pg_temp.u('b2') ON CONFLICT DO NOTHING;
  j := public.member_invite_day();
  INSERT INTO out VALUES ('day three: the friend''s month starts', (j ->> 'started')::boolean AND public.is_pro(pg_temp.u('b2')), j::text);
  INSERT INTO out VALUES ('and the member''s', public.is_pro(pg_temp.u('a1')), '');
  INSERT INTO out SELECT 'each is 30 days, source invite', count(*) = 2 AND bool_and(expires_at - starts_at = interval '30 days'), count(*)::text FROM public.pro_entitlements WHERE source = 'invite';
  INSERT INTO out SELECT 'the visit days are gone once counted', count(*) = 0, count(*)::text FROM public.member_visit_days WHERE user_id = pg_temp.u('b2');
  PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'once per friend', count(*) = 2, count(*)::text FROM public.member_free_months;

  PERFORM pg_temp.me('c3'); FOR i IN 1..3 LOOP INSERT INTO public.member_visit_days VALUES (pg_temp.u('c3'), current_date - 10 - i); END LOOP; PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'a second friend: the months follow each other', max(expires_at) > now() + interval '59 days' AND max(starts_at) = min(expires_at), max(expires_at)::text FROM public.pro_entitlements WHERE user_id = pg_temp.u('a1');
  PERFORM pg_temp.me('a1'); j := public.member_invite();
  INSERT INTO out VALUES ('the member sees counts, no names', (j ->> 'joined')::int = 2 AND (j ->> 'months')::int = 2 AND j::text !~ 'example|0000', j::text);

  PERFORM pg_temp.me('d4'); FOR i IN 1..4 LOOP PERFORM public.member_invite_day(); END LOOP;
  INSERT INTO out SELECT 'no invite: no day is kept, nothing is given', (SELECT count(*) FROM public.member_visit_days WHERE user_id = pg_temp.u('d4')) = 0 AND NOT public.is_pro(pg_temp.u('d4')), '';

  PERFORM pg_temp.me('f6'); FOR i IN 1..3 LOOP INSERT INTO public.member_visit_days VALUES (pg_temp.u('f6'), current_date - 10 - i); END LOOP; PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'a Facebook subscriber''s month waits', count(*) = 1, count(*)::text FROM public.member_free_months WHERE user_id = pg_temp.u('e5') AND given_at IS NULL;
  UPDATE public.pro_entitlements SET expires_at = now() + interval '7 days' WHERE user_id = pg_temp.u('e5') AND source = 'facebook';
  PERFORM pg_temp.me('e5'); PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'and starts when that Pro ends', count(*) = 1, max(starts_at)::text FROM public.pro_entitlements WHERE user_id = pg_temp.u('e5') AND source = 'invite' AND starts_at > now() + interval '6 days';

  PERFORM pg_temp.me('07'); FOR i IN 1..3 LOOP PERFORM public.member_invite_day(); END LOOP;
  INSERT INTO out SELECT 'a test account''s link gives nothing', count(*) = 0, count(*)::text FROM public.member_free_months WHERE user_id IN (pg_temp.u('07'), pg_temp.u('ff'));

  -- the yearly limit: ten more on a1's record, then one real friend
  INSERT INTO auth.users (id, email, email_confirmed_at) SELECT pg_temp.u(lpad((20 + x)::text, 2, '0')), x || 'x@example.com', now() FROM generate_series(1, 11) x;
  INSERT INTO public.member_free_months (user_id, friend_id, given_at) SELECT pg_temp.u('a1'), pg_temp.u(lpad((20 + x)::text, 2, '0')), now() FROM generate_series(1, 10) x;
  INSERT INTO public.member_signup_source (user_id, source_tag) VALUES (pg_temp.u('31'), a);
  INSERT INTO public.member_visit_days SELECT pg_temp.u('31'), current_date - 10 - x FROM generate_series(1, 3) x;
  PERFORM pg_temp.me('31'); PERFORM public.member_invite_day();
  INSERT INTO out SELECT 'past 12 in a year: the friend gets theirs, the member does not', public.is_pro(pg_temp.u('31')) AND count(*) = 12, count(*)::text FROM public.member_free_months WHERE user_id = pg_temp.u('a1');

  j := public.console_invites(pg_temp.u('ff'));
  INSERT INTO out VALUES ('console: links, joined, finished; no test account', (j ->> 'links')::int = 2 AND (j ->> 'joined')::int = 4 AND (j ->> 'finished')::int = 4, j::text);
  INSERT INTO out SELECT 'console: one "invite" line, no code', bool_or(tag = 'invite') AND NOT bool_or(coalesce(tag, '') LIKE 'inv\_%'), '' FROM public.console_member_rows();
  INSERT INTO out VALUES ('personal counts carry the three tables', public.member_personal_counts(pg_temp.u('a1')) ->> 'member_invites' = '1' AND (public.member_personal_counts(pg_temp.u('a1')) ->> 'member_free_months')::int = 12, '');
  DELETE FROM auth.users WHERE id = pg_temp.u('b2');
  INSERT INTO out SELECT 'a friend''s account deleted: the member keeps the month', count(*) = 12, count(*)::text FROM public.member_free_months WHERE user_id = pg_temp.u('a1');
END $$;
SET ROLE authenticated; SELECT pg_temp.me('a1');
INSERT INTO out SELECT 'member may not: ' || s, r LIKE '42501%', r FROM (SELECT s, pg_temp.try('SELECT ' || s) r FROM unnest(ARRAY['* FROM public.member_invites', '* FROM public.member_free_months',
  '* FROM public.member_visit_days', 'public.member_free_months_start(NULL)', 'public.console_invites(NULL)', 'public.member_personal_counts(NULL)', '* FROM public.console_member_rows()']) s) x;
RESET ROLE; SET ROLE anon;
INSERT INTO out SELECT 'anon: ' || s, r LIKE '42501%', r FROM (SELECT s, pg_temp.try('SELECT ' || s) r FROM unnest(ARRAY['public.member_invite()', 'public.member_invite_day()']) s) x;
RESET ROLE;
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END, k, CASE WHEN ok THEN '' ELSE said END AS said FROM out ORDER BY ok, k;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' FROM out;
