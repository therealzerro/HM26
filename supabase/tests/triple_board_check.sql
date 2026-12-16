-- Triple check, run AFTER 2026_12_16_triple_board.sql is applied. It changes nothing: the block ends by raising, so the database
-- rolls all of it back. Counts and yes/no only, never a number or a place. Needs one confirmed account that is not Pro and one that is.
-- Expected line (n, days and of are the day's own):
--   signed_out_n=null | free_keys={n} free_n_ok=true | pro_keys={n,rows} pro_n_ok=true rows_ok=true | days=<d> of=<o> ends_yesterday=true keys_ok=true
--   | anon_triple=false anon_days=true rows_closed=true
DO $$
DECLARE f uuid; p uuid; r jsonb; n int; today date := (now() AT TIME ZONE 'America/New_York')::date; out text;
BEGIN
  SELECT id INTO f FROM auth.users u WHERE email_confirmed_at IS NOT NULL AND NOT public.is_pro(u.id) ORDER BY created_at LIMIT 1;
  SELECT id INTO p FROM auth.users u WHERE email_confirmed_at IS NOT NULL AND public.is_pro(u.id) ORDER BY created_at LIMIT 1;
  IF f IS NULL OR p IS NULL THEN RAISE EXCEPTION 'RESULT need one Free and one Pro account'; END IF;
  SELECT count(posted_order) INTO n FROM public.triple_boards(today, today);

  PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true);
  out := 'signed_out_n=' || coalesce(public.member_triple()->>'n', 'null');

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', f, 'role', 'authenticated')::text, true); PERFORM set_config('request.jwt.claim.sub', f::text, true);
  r := public.member_triple();
  out := out || ' | free_keys=' || (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(r) k)::text
             || ' free_n_ok=' || ((r->>'n')::int IS NOT DISTINCT FROM CASE WHEN public.site_board_released(today, 'allday') THEN n END);

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p, 'role', 'authenticated')::text, true); PERFORM set_config('request.jwt.claim.sub', p::text, true);
  r := public.member_triple();
  out := out || ' | pro_keys=' || (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(r) k)::text || ' pro_n_ok=' || ((r->>'n')::int = n) || ' rows_ok=' || (jsonb_array_length(r->'rows') = n);

  r := public.triple_board_days();
  out := out || ' | days=' || (r->>'days') || ' of=' || (r->>'of') || ' ends_yesterday=' || ((r->>'through')::date = today - 1)
             || ' keys_ok=' || ((SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(r) k) = ARRAY['days', 'from', 'of', 'through']);
  out := out || ' | anon_triple=' || has_function_privilege('anon', 'public.member_triple()', 'execute') || ' anon_days=' || has_function_privilege('anon', 'public.triple_board_days()', 'execute')
             || ' rows_closed=' || NOT (has_function_privilege('anon', 'public.triple_boards(date, date)', 'execute') OR has_function_privilege('authenticated', 'public.triple_boards(date, date)', 'execute'));
  RAISE EXCEPTION 'RESULT %', out;
END $$;
