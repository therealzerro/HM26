-- LATE BOARDS, FINAL RULE check, run AFTER 2026_12_16_late_boards_counted.sql is applied. It changes nothing: the block ends by
-- raising, so the database rolls all of it back. Counts and yes/no only. Needs one confirmed account that is not the operator.
-- Expected line (the counts after "boards=" grow by a day each day; these are for 2026-12-16):
--   no_marks=3 all_june_15=true | boards=597 straight=167 any=704 none=2711 | six_each=true no_timing=true signed_out_null=true
--   | refused=true same_boards=true days=30 left_out=3 | anon_console=false authed_console=false service_console=true
DO $$
DECLARE op uuid; mem uuid; c jsonb; b jsonb; ok boolean; n int; n_in int; hi date := (now() AT TIME ZONE 'America/New_York')::date - 2; out text := '';
BEGIN
  SELECT user_id INTO op FROM public.internal_accounts WHERE kind = 'operator' LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE email_confirmed_at IS NOT NULL AND id IS DISTINCT FROM op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need the operator and one other confirmed account'; END IF;

  SELECT count(*), count(*) FILTER (WHERE slate_date = DATE '2026-06-15') INTO n, n_in FROM public.board_after_draw(DATE '2026-04-09', hi + 1) WHERE no_marks;
  out := out || ' no_marks=' || n || ' all_june_15=' || (n = n_in);

  PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true);
  ok := public.member_record_counts() IS NULL;
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', mem, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', mem::text, true);
  c := public.member_record_counts()::jsonb;
  out := out || ' | boards=' || (c->>'boards') || ' straight=' || (c->>'straight') || ' any=' || (c->>'any_order') || ' none=' || (c->>'no_match');
  out := out || ' | six_each=' || ((c->>'straight')::int + (c->>'any_order')::int + (c->>'no_match')::int = 6 * (c->>'boards')::int)
             || ' no_timing=' || (NOT (c ? 'set_after')) || ' signed_out_null=' || ok;

  ok := false; BEGIN PERFORM public.console_boards(mem); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' | refused=' || ok;
  b := public.console_boards(op);
  -- the console runs one day further than the record block: take that day's counted boards off before comparing
  SELECT count(*) INTO n FROM (SELECT a.scope FROM public.adaptive_tracking a WHERE a.slate_date = hi + 1 AND a.posted_order IS NOT NULL AND a.scope IN ('allday', 'midday', 'evening')
    AND NOT EXISTS (SELECT 1 FROM public.board_after_draw(hi + 1, hi + 1) l WHERE l.no_marks AND l.scope = a.scope)
    GROUP BY a.scope HAVING count(DISTINCT a.rank) = 6 AND count(DISTINCT (a.rank, a.posted_order)) = 6) x;
  out := out || ' same_boards=' || ((b->>'on_time')::int + (b->>'after_some')::int + (b->>'after_all')::int - n = (c->>'boards')::int)
             || ' days=' || jsonb_array_length(b->'by_day') || ' left_out=' || (b->>'left_out');
  out := out || ' | anon_console=' || has_function_privilege('anon', 'public.console_boards(uuid)', 'execute')
             || ' authed_console=' || has_function_privilege('authenticated', 'public.console_boards(uuid)', 'execute')
             || ' service_console=' || has_function_privilege('service_role', 'public.console_boards(uuid)', 'execute');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
