-- P4 check, run AFTER 2026_12_16_p4_member_events.sql is applied. It changes nothing: the block ends by raising, so the
-- database rolls all of it back. Counts and yes/no only. Needs two confirmed accounts to exist.
-- Expected line:
--   two_taps=2 bad_name=0 operator_adds=0 signed_out_adds=0 | funnel_refused=true opens_up=2 claims_up=1 saved_up=1 origin_seen=true
--   | anon_exec=false authed_exec=true funnel_authed=false table_read=false columns=3
DO $$
DECLARE op uuid; mem uuid; r0 jsonb; r jsonb; ok boolean; n0 int; n1 int; out text := '';
BEGIN
  SELECT id INTO op  FROM auth.users WHERE email_confirmed_at IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE email_confirmed_at IS NOT NULL AND id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two confirmed accounts'; END IF;
  DELETE FROM public.internal_accounts; INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');
  r0 := public.console_funnel(op, 30);

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', mem, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', mem::text, true);
  SELECT coalesce(sum(n), 0) INTO n0 FROM public.member_event_days;
  PERFORM public.member_count('block_open.pill'); PERFORM public.member_count('block_open.pill');
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.member_event_days; out := out || ' two_taps=' || (n1 - n0); n0 := n1;
  PERFORM public.member_count('block_open.someone@example.com'); PERFORM public.member_count(NULL);
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.member_event_days; out := out || ' bad_name=' || (n1 - n0);
  PERFORM public.member_count('claim.pill'); PERFORM public.member_count('number_saved');
  SELECT coalesce(sum(n), 0) INTO n0 FROM public.member_event_days;

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', op, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', op::text, true);
  PERFORM public.member_count('block_open.pill');
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.member_event_days; out := out || ' operator_adds=' || (n1 - n0);
  PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM public.member_count('block_open.pill');
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.member_event_days; out := out || ' signed_out_adds=' || (n1 - n0);

  ok := false; BEGIN PERFORM public.console_funnel(mem, 30); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' | funnel_refused=' || ok;
  r := public.console_funnel(op, 30);
  out := out || ' opens_up=' || ((r->>'block_opens')::int - (r0->>'block_opens')::int) || ' claims_up=' || ((r->>'claims')::int - (r0->>'claims')::int)
             || ' saved_up=' || ((r->>'numbers_saved')::int - (r0->>'numbers_saved')::int)
             || ' origin_seen=' || EXISTS (SELECT 1 FROM jsonb_array_elements(r->'by_origin') x WHERE x->>'origin' = 'pill');
  out := out || ' | anon_exec=' || has_function_privilege('anon', 'public.member_count(text)', 'execute')
             || ' authed_exec=' || has_function_privilege('authenticated', 'public.member_count(text)', 'execute')
             || ' funnel_authed=' || has_function_privilege('authenticated', 'public.console_funnel(uuid, integer)', 'execute')
             || ' table_read=' || has_table_privilege('authenticated', 'public.member_event_days', 'select')
             || ' columns=' || (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'member_event_days');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
