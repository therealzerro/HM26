-- OPS-13b check, run AFTER 2026_12_16_ops13b_console_members_list_log.sql is applied. It changes nothing: the block ends
-- by raising, so the database rolls all of it back. Counts and yes/no only; no address. Needs two accounts to exist.
-- Expected line:
--   members_refused=true list_refused=true log_refused=true | total_is_one_less=true page_rows_le_50=true find_by_id=1 find_nobody=0
--   | seen_written=true seen_same_day_no_write=true access_still_answers=true | list_total_up=1 list_unsub_up=1
--   | log_rows=1 log_account_found=true log_paged=0 | anon_exec=false authed_exec=false seen_direct=false
DO $$
DECLARE op uuid; mem uuid; r jsonb; r0 jsonb; ok boolean; t1 timestamptz; t2 timestamptz; out text := ''; n0 int; n1 int;
BEGIN
  SELECT id INTO op  FROM auth.users WHERE email_confirmed_at IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE email_confirmed_at IS NOT NULL AND id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two confirmed accounts'; END IF;
  DELETE FROM public.internal_accounts; DELETE FROM public.operator_log;
  SELECT count(*) INTO n0 FROM public.console_member_rows();
  INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');

  ok := false; BEGIN PERFORM public.console_members(mem, '', 0); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' members_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_list(mem); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' list_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_log(mem, NULL); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' log_refused=' || ok;

  r := public.console_members(op, '', 0);
  out := out || ' | total_is_one_less=' || ((r->>'total')::int = n0 - 1) || ' page_rows_le_50=' || (jsonb_array_length(r->'rows') <= 50);
  out := out || ' find_by_id=' || (public.console_members(op, left(mem::text, 8), 0)->>'found') || ' find_nobody=' || (public.console_members(op, 'no-such-address-here', 0)->>'found');

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', mem, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', mem::text, true);
  UPDATE public.profiles SET last_seen_at = now() - interval '3 days' WHERE user_id = mem;
  r := public.member_access()::jsonb;
  SELECT last_seen_at INTO t1 FROM public.profiles WHERE user_id = mem;
  out := out || ' | seen_written=' || coalesce(t1 > now() - interval '1 minute', false);
  UPDATE public.profiles SET last_seen_at = now() - interval '1 second' WHERE user_id = mem;  -- same day, unless run in the first second after midnight ET
  SELECT last_seen_at INTO t1 FROM public.profiles WHERE user_id = mem;
  PERFORM public.member_access(); SELECT last_seen_at INTO t2 FROM public.profiles WHERE user_id = mem;
  out := out || ' seen_same_day_no_write=' || (t1 = t2) || ' access_still_answers=' || (r ? 'boards_today' AND r ? 'pro');

  r0 := public.console_list(op);
  INSERT INTO public.web_leads (email, source_page, consent_text_version, unsubscribed_at) VALUES ('ops13b-check@example.com', 'join', 'check', now());
  r := public.console_list(op);
  out := out || ' | list_total_up=' || ((r->>'total')::int - (r0->>'total')::int) || ' list_unsub_up=' || ((r->>'unsubscribed')::int - (r0->>'unsubscribed')::int);

  PERFORM public.console_pro_grant(op, left(mem::text, 8), 1, 'check');
  r := public.console_log(op, NULL);
  out := out || ' | log_rows=' || jsonb_array_length(r) || ' log_account_found=' || (r->0->>'account' = upper(left(mem::text, 8)))
             || ' log_paged=' || jsonb_array_length(public.console_log(op, (r->0->>'id')::bigint));

  out := out || ' | anon_exec=' || has_function_privilege('anon', 'public.console_members(uuid, text, integer)', 'execute')
             || ' authed_exec=' || has_function_privilege('authenticated', 'public.console_list(uuid)', 'execute')
             || ' seen_direct=' || has_function_privilege('authenticated', 'public.member_seen()', 'execute');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
