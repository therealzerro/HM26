-- PROFILE-1, checked on a THROWAWAY local Postgres only (scripts/sqlcheck/run.sh). Never on live.
-- sh scripts/sqlcheck/run.sh supabase/tests/member_requests_local_stubs.sql supabase/tests/profile1_local_stubs.sql supabase/migrations/2026_12_17_ops15e_member_requests.sql supabase/migrations/2026_12_17_profile1_photo_storage.sql supabase/migrations/2026_12_17_profile1_support.sql supabase/tests/profile1_local_check.sql
\pset format unaligned
\pset tuples_only on
CREATE OR REPLACE FUNCTION pg_temp.ok(p_name text, p_pass boolean) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_pass THEN 'PASS ' ELSE 'FAIL ' END || p_name $$;
CREATE OR REPLACE FUNCTION public.t_try(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RETURN 'OK'; EXCEPTION WHEN others THEN RETURN SQLSTATE || ' ' || SQLERRM; END $$;
GRANT EXECUTE ON FUNCTION public.t_try(text) TO anon, authenticated;
INSERT INTO auth.users (id, email, created_at, last_sign_in_at) VALUES
  ('00000000-0000-4000-8000-0000000000ff', 'op@x.test', now(), now()),
  ('aaaaaaa1-0000-4000-8000-000000000001', 'a@x.test', now(), now()),
  ('bbbbbbb2-0000-4000-8000-000000000002', 'b@x.test', now(), now());
INSERT INTO public.internal_accounts VALUES ('00000000-0000-4000-8000-0000000000ff', 'operator') ON CONFLICT DO NOTHING;

-- photo bucket
SELECT pg_temp.ok('1. the bucket is private, 64 KB, WebP or JPEG', (SELECT NOT public AND file_size_limit = 65536 AND allowed_mime_types = ARRAY['image/webp', 'image/jpeg'] FROM storage.buckets WHERE id = 'member-photos'));
SELECT pg_temp.ok('2. four policies, all owner-only', (SELECT count(*) = 4 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'member_photos_%' AND roles = '{authenticated}'));
INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'bbbbbbb2-0000-4000-8000-000000000002/photo');
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaa1-0000-4000-8000-000000000001', false);
SELECT pg_temp.ok('3. a member writes their own folder', public.t_try($$INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'aaaaaaa1-0000-4000-8000-000000000001/photo')$$) = 'OK');
SELECT pg_temp.ok('4. ... and not another account''s folder', public.t_try($$INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'bbbbbbb2-0000-4000-8000-000000000002/x')$$) LIKE '42501%');
SELECT pg_temp.ok('5. a member reads only their own photo', (SELECT array_agg(name) = ARRAY['aaaaaaa1-0000-4000-8000-000000000001/photo'] FROM storage.objects));
SELECT pg_temp.ok('6. a member cannot remove another account''s photo', (SELECT count(*) FROM (SELECT 1) x WHERE public.t_try($$DELETE FROM storage.objects WHERE name LIKE 'bbbbbbb2%'$$) = 'OK') = 1);
RESET ROLE;
SELECT pg_temp.ok('6b. ... it is still there', (SELECT count(*) = 1 FROM storage.objects WHERE name LIKE 'bbbbbbb2%'));
SET ROLE anon; SELECT set_config('test.uid', '', false);
SELECT pg_temp.ok('7. signed out: no photo is read', (SELECT count(*) = 0 FROM storage.objects));
SELECT pg_temp.ok('8. signed out: nothing is written', public.t_try($$INSERT INTO storage.objects (bucket_id, name) VALUES ('member-photos', 'x/photo')$$) LIKE '42501%');
RESET ROLE;

-- support
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaa1-0000-4000-8000-000000000001', false);
SELECT pg_temp.ok('9. a member sends: ok, with the account''s own email', (SELECT public.member_support_send('signin', '  The link does nothing.  ') = '{"ok": true, "email": "a@x.test"}'::jsonb));
SELECT pg_temp.ok('10. a member cannot read the table', public.t_try('SELECT 1 FROM public.member_support') LIKE '42501%');
SELECT pg_temp.ok('11. an empty message or a bad topic is refused', public.t_try($$SELECT public.member_support_send('other', '   ')$$) <> 'OK' AND public.t_try($$SELECT public.member_support_send('hack', 'x')$$) <> 'OK');
SELECT pg_temp.ok('12. over 1,000 characters is refused', public.t_try($$SELECT public.member_support_send('other', repeat('x', 1001))$$) <> 'OK');
SELECT public.member_support_send('other', 'two'); SELECT public.member_support_send('other', 'three'); SELECT public.member_support_send('email_change', 'Please change my email to: n@x.test');
SELECT pg_temp.ok('13. the fifth of the day goes in', (SELECT public.member_support_send('results', 'five') ->> 'ok') = 'true');
SELECT pg_temp.ok('14. the sixth is refused with the limit, nothing written', (SELECT public.member_support_send('results', 'six') = '{"ok": false, "limit": true}'::jsonb));
SELECT set_config('test.uid', 'bbbbbbb2-0000-4000-8000-000000000002', false);
SELECT pg_temp.ok('15. the limit is per account', (SELECT public.member_support_send('pro', 'mine') ->> 'ok') = 'true');
RESET ROLE;
SET ROLE anon; SELECT set_config('test.uid', '', false);
SELECT pg_temp.ok('16. signed out: cannot send', public.t_try($$SELECT public.member_support_send('other', 'x')$$) <> 'OK');
RESET ROLE;
SELECT pg_temp.ok('17. stored: 6 rows, trimmed, kind support', (SELECT count(*) = 6 AND bool_and(kind = 'support') FROM public.member_support) AND EXISTS (SELECT 1 FROM public.member_support WHERE body = 'The link does nothing.'));
SELECT pg_temp.ok('18. the console list: operator only, open first', public.t_try($$SELECT public.console_support_list('aaaaaaa1-0000-4000-8000-000000000001')$$) <> 'OK'
  AND jsonb_array_length(public.console_support_list('00000000-0000-4000-8000-0000000000ff')) = 6);
-- (a write and a read in one statement share one snapshot: the write goes first, on its own)
CREATE TEMP TABLE d19 AS SELECT public.console_support_done('00000000-0000-4000-8000-0000000000ff', 1) AS j;
SELECT pg_temp.ok('19. done: marks one, logged by number, never by email', (SELECT j = '{"done": 1}'::jsonb FROM d19)
  AND (SELECT status = 'done' FROM public.member_support WHERE id = 1)
  AND EXISTS (SELECT 1 FROM public.operator_log WHERE action = 'support_done' AND target = 'message #1' AND meta::text NOT LIKE '%@%'));
SELECT pg_temp.ok('20. done twice is refused', public.t_try($$SELECT public.console_support_done('00000000-0000-4000-8000-0000000000ff', 1)$$) <> 'OK');
SELECT pg_temp.ok('21. the member page counts the messages', (public.member_personal_counts('aaaaaaa1-0000-4000-8000-000000000001') ->> 'member_support')::int = 5);
CREATE TEMP TABLE d22 AS SELECT public.console_member_delete('00000000-0000-4000-8000-0000000000ff', 'b@x.test', 'BBBBBBB2', 'asked') AS j;
SELECT pg_temp.ok('22. deleting the account takes its messages (cascade), and counts them', (SELECT (j -> 'removed' ->> 'member_support')::int = 1 FROM d22)
  AND NOT EXISTS (SELECT 1 FROM public.member_support WHERE email = 'b@x.test'));
