-- M5-R2 3b check, run AFTER 2026_12_16_m5r2_covered_matches_and_record_counts.sql is applied. It changes nothing: the block
-- ends by raising, so the database rolls all of it back. It builds one made-up evening board for TODAY (posted at 12:01 AM,
-- before any draw) and one made-up result for it, as a Free account. Run it before 8:30 AM Eastern the next day (any time of
-- day works: today's Evening board is covered for Free until then). Needs one confirmed account that is not Pro.
-- Expected line:
--   before=0 | after=1 number=<the matched one> rank_null=true type=box unmatched_seen=0 board_rows=0
--   | straight_type=straight | signed_out=0 | anon_exec=false | counts_add_up=true counts_signed_out=true
DO $$
DECLARE mem uuid; d date := (now() AT TIME ZONE 'America/New_York')::date; st text; r record; n int; c json; out text := '';
        nums text[] := ARRAY['012', '345', '678', '129', '456', '780'];
BEGIN
  SELECT u.id INTO mem FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = u.id) ORDER BY u.created_at LIMIT 1;
  IF mem IS NULL THEN RAISE EXCEPTION 'RESULT need a confirmed account that is not Pro'; END IF;
  DELETE FROM public.internal_accounts WHERE user_id = mem;
  SELECT c2.stream INTO st FROM public.draw_cutoffs c2 WHERE c2.cutoff_et >= TIME '16:00' ORDER BY c2.cutoff_et DESC LIMIT 1;
  DELETE FROM public.histories WHERE date_et = d AND session = 'evening';
  DELETE FROM public.adaptive_tracking WHERE slate_date = d AND scope = 'evening';
  FOR n IN 1..6 LOOP
    INSERT INTO public.adaptive_tracking (slate_date, scope, rank, combo, combo_set, posted_order, created_at)
    VALUES (d, 'evening', n, nums[n], '{' || array_to_string(ARRAY(SELECT x FROM unnest(string_to_array(nums[n], NULL)) x ORDER BY x), ',') || '}', nums[n], (d + TIME '00:01') AT TIME ZONE 'America/New_York');
  END LOOP;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', mem::text, true);
  SELECT count(*) INTO n FROM public.member_matches(d, d) WHERE scope = 'evening'; out := out || ' before=' || n;
  INSERT INTO public.histories (date_et, jurisdiction, game, session, result_digits, comboset_sorted)
  VALUES (d, st, 'check', 'evening', '543', (SELECT combo_set FROM public.adaptive_tracking WHERE slate_date = d AND scope = 'evening' AND rank = 2));
  SELECT count(*) INTO n FROM public.member_matches(d, d) WHERE scope = 'evening';
  SELECT * INTO r FROM public.member_matches(d, d) WHERE scope = 'evening' LIMIT 1;
  out := out || ' | after=' || n || ' number=' || coalesce(r.posted_order, '-') || ' rank_null=' || (r.rank IS NULL) || ' type=' || coalesce(r.match_type, '-');
  SELECT count(*) INTO n FROM public.member_matches(d, d) WHERE scope = 'evening' AND posted_order <> '345'; out := out || ' unmatched_seen=' || n;
  SELECT count(*) INTO n FROM public.member_boards(d, d) WHERE scope = 'evening'; out := out || ' board_rows=' || n;
  UPDATE public.histories SET result_digits = '345' WHERE date_et = d AND session = 'evening' AND game = 'check';
  SELECT * INTO r FROM public.member_matches(d, d) WHERE scope = 'evening' LIMIT 1; out := out || ' | straight_type=' || coalesce(r.match_type, '-');
  c := public.member_record_counts();
  PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true);
  SELECT count(*) INTO n FROM public.member_matches(d, d); out := out || ' | signed_out=' || n;
  out := out || ' | anon_exec=' || has_function_privilege('anon', 'public.member_matches(date, date)', 'execute');
  out := out || ' | counts_add_up=' || ((c->>'straight')::int + (c->>'any_order')::int + (c->>'no_match')::int = 6 * (c->>'boards')::int)
             || ' counts_signed_out=' || (public.member_record_counts() IS NULL);
  RAISE EXCEPTION 'RESULT%', out;
END $$;
