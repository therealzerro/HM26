-- MYNUM-MATCH-1 checks. Made-up draws only.
CREATE FUNCTION today() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'America/New_York')::date $$;
CREATE FUNCTION who(i int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid $$;
CREATE FUNCTION one(p_digits text, p_mode text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(public.member_tracked_list()) x WHERE x ->> 'digits' = p_digits AND x ->> 'mode' = p_mode $$;
INSERT INTO public.people VALUES (who(1), true, '{FL,OH}'), (who(2), false, '{FL}'), (who(3), true, '{FL}');
INSERT INTO public.histories (jurisdiction, session, date_et, result_digits) VALUES
  ('FL', 'midday', today() - 1, '123'), ('FL', 'evening', today() - 2, '321'), ('OH', 'midday', today() - 20, '123'), ('TX', 'evening', today() - 3, '132'), ('GA', 'midday', today() - 3, '124'),
  ('FL', 'evening', today() - 5, '112'), ('FL', 'midday', today() - 5, '211'), ('FL', 'evening', today() - 6, '122'),
  ('FL', 'midday', today() - 40, '123'), ('NJ', 'evening', today() - 4, '123'), ('NJ', 'evening', today() - 4, '213'), (NULL, 'midday', today() - 1, '123');
INSERT INTO public.member_tracked (user_id, digits, mode, states, created_at) SELECT who(1), d, m, s, now() - interval '30 days' FROM (VALUES ('123', 'mine', '{}'::text[]), ('123', 'all', '{}'), ('123', 'pick', '{TX}'), ('112', 'all', '{}'), ('777', 'all', '{}')) v(d, m, s);
INSERT INTO public.member_tracked (user_id, digits, mode, states, created_at) SELECT who(2), d, 'mine', '{}', now() - interval '30 days' + n * interval '1 minute' FROM (VALUES ('123', 1), ('456', 2), ('457', 3), ('112', 4)) v(d, n);
DO $$ DECLARE x jsonb; BEGIN
  PERFORM set_config('test.uid', who(1)::text, false);
  x := one('123', 'mine'); ASSERT x ->> 'straight' = '2' AND x ->> 'box' = '1', 'my states: FL and OH, the draw of 40 days ago is before tracking: ' || x;
  ASSERT x #>> '{matches,0,digits}' = '123' AND x #>> '{matches,1,digits}' = '321' AND x #>> '{matches,2,stream}' = 'OH' AND jsonb_array_length(x -> 'matches') = 3, 'newest first, one row a draw';
  ASSERT jsonb_array_length(x -> 'draws') = 2, 'the week list is still a week';
  x := one('123', 'all'); ASSERT x ->> 'straight' = '3' AND x ->> 'box' = '3', 'all states, and two numbers of one evening both count: ' || x;
  x := one('123', 'pick'); ASSERT x ->> 'straight' = '0' AND x ->> 'box' = '1', 'the picked state only: ' || x;
  x := one('112', 'all'); ASSERT x ->> 'straight' = '1' AND x ->> 'box' = '1', 'a double: 211 is a box, 122 is another number: ' || x;
  x := one('777', 'all'); ASSERT x ->> 'straight' = '0' AND x ->> 'box' = '0' AND x -> 'matches' = '[]' AND x -> 'draws' = '[]', 'none drawn';
  ASSERT (SELECT bool_and((e ->> 'straight')::int + (e ->> 'box')::int = jsonb_array_length(e -> 'matches')) FROM jsonb_array_elements(public.member_tracked_list()) e), 'the two counts add up to the draws: none counted twice';
  PERFORM set_config('test.uid', who(2)::text, false);
  x := one('123', 'mine'); ASSERT x ->> 'straight' = '1' AND x ->> 'box' = '1', 'Free: its own state';
  x := one('112', 'mine'); ASSERT x ->> 'active' = 'false' AND x ->> 'straight' = '0' AND x -> 'matches' = '[]', 'over the Free limit: kept, not counted';
  PERFORM set_config('test.uid', who(3)::text, false); ASSERT public.member_tracked_list() = '[]', 'nothing tracked'; PERFORM set_config('test.uid', '', false); ASSERT public.member_tracked_list() = '[]', 'signed out: nothing';
  INSERT INTO public.member_tracked (user_id, digits, mode, created_at) VALUES (who(3), '123', 'mine', now()); INSERT INTO public.histories (jurisdiction, session, date_et, result_digits) VALUES ('FL', 'midday', today() - 1, '123');
  PERFORM set_config('test.uid', who(3)::text, false); ASSERT one('123', 'mine') ->> 'straight' = '0', 'a draw that closed before tracking began is not his';
  INSERT INTO public.histories (jurisdiction, session, date_et, result_digits) SELECT 'ME', 'evening', today() - 9, '777' FROM generate_series(1, 70); PERFORM set_config('test.uid', who(1)::text, false);
  x := one('777', 'all'); ASSERT x ->> 'straight' = '70' AND jsonb_array_length(x -> 'matches') = 60, 'the count is whole, the list stops at 60';
END $$;
SELECT 'MYNUM-MATCH-1: all checks pass' AS "done";
