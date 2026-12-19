INSERT INTO public.pro_roster_imports VALUES (now() - interval '3 days'), (now() - interval '1 day');
INSERT INTO auth.users (email, email_confirmed_at, last_sign_in_at) VALUES
  ('before@x.com', now() - interval '9 days', now()),               -- in before the email, and again after it: not counted
  ('after@x.com', now() - interval '1 hour', now()),                -- first sign-in after it: counted
  ('asked@x.com', NULL, NULL),                                      -- asked for a link, never came
  ('other@x.com', now() - interval '1 hour', now()),                -- not on the roster
  ('gone@x.com', now() - interval '1 hour', now()),                 -- left the roster
  ('test@x.com', now() - interval '1 hour', now()),                 -- a test account
  ('second@x.com', now() - interval '1 hour', now()),               -- Pro through a row whose own address was in before: the earliest counts
  ('first@x.com', now() - interval '8 days', now() - interval '8 days'),
  ('elsewhere@x.com', now() - interval '30 minutes', now());        -- in under another address, Pro through the row: counted
INSERT INTO public.pro_subscribers (email, status) VALUES ('before@x.com','active'),('After@x.com ','active'),('asked@x.com','active'),('none@x.com','active'),('gone@x.com','churned'),('test@x.com','active'),('first@x.com','active'),('rowonly@x.com','active');
INSERT INTO public.pro_entitlements SELECT u.id, 'facebook', NULL, 'active', s.id FROM auth.users u, public.pro_subscribers s WHERE (u.email, s.email) IN (('second@x.com','first@x.com'), ('elsewhere@x.com','rowonly@x.com'));
CREATE FUNCTION pg_temp.ask(f text) RETURNS jsonb LANGUAGE sql AS $$ SELECT public.console_people('00000000-0000-0000-0000-000000000001', '', f, 0) $$;
DO $t$ DECLARE j jsonb; l text; k text; BEGIN
  j := pg_temp.ask('roster_since');
  ASSERT (j->'who'->>'roster_since')::int = 0 AND j->'r1_at' = 'null', 'no R1 sent: nobody is counted';
  INSERT INTO public.list_mail_sends VALUES ('R1','test','test', now()), ('R1','press','failed', now()), ('R2','press','sent', now()), ('R1','press','sent', now() - interval '5 days'), ('R1','press','sent', now() - interval '2 hours');
  j := pg_temp.ask('roster_since');
  SELECT string_agg(trim(lower(x->>'email')), ',' ORDER BY lower(x->>'email')) INTO l FROM jsonb_array_elements(j->'roster_rows') x;
  ASSERT l = 'after@x.com,rowonly@x.com', 'since: ' || coalesce(l, 'nobody');
  ASSERT (j->>'r1_at')::timestamptz BETWEEN now() - interval '121 minutes' AND now() - interval '119 minutes', 'the last sent R1, not a test, a failure or R2';
  ASSERT (j->>'roster_at')::timestamptz > now() - interval '25 hours', 'the last upload';
  ASSERT (j->'who'->>'roster')::int = 6 AND (j->'who'->>'roster_in')::int = 4 AND (j->'who'->>'roster_out')::int = 2, 'roster ' || (j->>'who');
  FOR k IN SELECT jsonb_object_keys(j->'who') LOOP ASSERT (pg_temp.ask(k)->>'found')::int = (j->'who'->>k)::int, 'count and list differ: ' || k; END LOOP;
  ASSERT NOT has_function_privilege('anon', 'public.console_people(uuid,text,text,int)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.console_people(uuid,text,text,int)', 'EXECUTE'), 'closed to browsers';
  RAISE WARNING 'ALL CHECKS PASS';
END $t$;
