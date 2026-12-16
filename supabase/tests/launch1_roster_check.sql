-- LAUNCH-1 section 6: the roster check. Run AFTER the migration. It ends in RAISE, so nothing it does is kept.
-- It prints yes/no values and the small numbers it made itself. Never a roster count, a name or an email.
-- Expected: not_on_roster_is_free=true look_joining=1 look_leaving=0 look_wrote=false no_reason=refused empty=refused bad_row=refused member_upload=refused
--   | on_roster_is_pro=true facebook_rows=1 left_leaving=1 grace_is_pro=true grace_7_days=true after_grace_pro=false back_is_pro=true ended_by_hand_pro=false
--   | claim_no_key=old_link short_name=name claim=pending name_fits_one_row=true old_key=old_link approved_pro=true tied_to_row=true
--   | screen_adds_up=true days=14 log_has_no_numbers=true | anon=false member=false
DO $$
DECLARE op uuid; mem uuid; mail text; rows jsonb; r jsonb; k text; c uuid; out text := '';
  fake jsonb := jsonb_build_object('email', 'roster-check@example.com', 'date', '2026-12-01', 'name', 'Sample  Person');
BEGIN
  SELECT a.user_id INTO op FROM public.internal_accounts a WHERE a.kind = 'operator' LIMIT 1;
  -- A made-up member: confirmed email, not on the roster.
  mem := gen_random_uuid(); mail := 'roster-member@example.com';
  INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at, created_at, aud, role) VALUES (mem, mail, now(), now(), now(), 'authenticated', 'authenticated');
  SELECT coalesce(jsonb_agg(jsonb_build_object('email', s.email, 'date', s.date_subscribed::text, 'name', coalesce(s.facebook_name, ''))), '[]'::jsonb) INTO rows FROM public.pro_subscribers s WHERE s.status = 'active';
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', mem, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', mem::text, true);

  out := out || ' | not_on_roster_is_free=' || ((public.member_access()::jsonb->>'pro') = 'false');
  -- A look writes nothing; an upload without a reason, with no rows, or with a bad row is refused.
  r := public.console_roster_upload(op, rows || jsonb_build_array(jsonb_build_object('email', '  Roster-Member@Example.com ', 'date', '2026-12-02', 'name', 'Made Up')), false, '');
  out := out || ' look_joining=' || (r->>'joining') || ' look_leaving=' || (r->>'leaving') || ' look_wrote=' || EXISTS (SELECT 1 FROM public.pro_subscribers s WHERE s.email = mail);
  BEGIN PERFORM public.console_roster_upload(op, rows || jsonb_build_array(fake), true, ''); out := out || ' no_reason=TAKEN'; EXCEPTION WHEN raise_exception THEN out := out || ' no_reason=refused'; END;
  BEGIN PERFORM public.console_roster_upload(op, '[]'::jsonb, true, 'check'); out := out || ' empty=TAKEN'; EXCEPTION WHEN raise_exception THEN out := out || ' empty=refused'; END;
  BEGIN PERFORM public.console_roster_upload(op, rows || '[{"email":"nobody","date":"2026-12-01"}]'::jsonb, true, 'check'); out := out || ' bad_row=TAKEN'; EXCEPTION WHEN raise_exception THEN out := out || ' bad_row=refused'; END;
  BEGIN PERFORM public.console_roster_upload(mem, rows, false, ''); out := out || ' member_upload=TAKEN'; EXCEPTION WHEN insufficient_privilege THEN out := out || ' member_upload=refused'; END;

  -- On the roster: Pro at the next open, from Facebook, one row, however often the app opens.
  PERFORM public.console_roster_upload(op, rows || jsonb_build_array(jsonb_build_object('email', '  Roster-Member@Example.com ', 'date', '2026-12-02', 'name', 'Made Up')), true, 'check');
  r := public.member_access()::jsonb; PERFORM public.member_access();
  out := out || ' | on_roster_is_pro=' || (r->>'pro') || ' facebook_rows=' || (SELECT count(*) FROM public.pro_entitlements e WHERE e.user_id = mem AND e.source = 'facebook' AND e.expires_at IS NULL);
  -- Off the roster: 7 days, then Free. Back on it: no end.
  r := public.console_roster_upload(op, rows || jsonb_build_array(fake), true, 'check');
  UPDATE public.pro_entitlements SET confirmed_at = now() - interval '1 day' WHERE user_id = mem;   -- in life the two uploads are days apart
  PERFORM public.console_roster_upload(op, rows || jsonb_build_array(fake), true, 'check');
  out := out || ' left_leaving=' || (r->>'leaving') || ' grace_is_pro=' || (public.member_access()::jsonb->>'pro')
             || ' grace_7_days=' || (SELECT e.expires_at BETWEEN now() + interval '6 days 23 hours' AND now() + interval '7 days 1 hour' FROM public.pro_entitlements e WHERE e.user_id = mem);
  UPDATE public.pro_entitlements SET starts_at = now() - interval '9 days', expires_at = now() - interval '1 minute' WHERE user_id = mem;
  out := out || ' after_grace_pro=' || (public.member_access()::jsonb->>'pro');
  PERFORM public.console_roster_upload(op, rows || jsonb_build_array(fake, jsonb_build_object('email', mail, 'date', '2026-12-02', 'name', 'Made Up')), true, 'check');
  out := out || ' back_is_pro=' || (public.member_access()::jsonb->>'pro');
  -- Ended by hand: it stays ended, on the roster or not.
  UPDATE public.pro_entitlements SET status = 'revoked' WHERE user_id = mem;
  out := out || ' ended_by_hand_pro=' || (public.member_access()::jsonb->>'pro');

  -- The claim link: only the live key, the typed name kept and matched to its one row, the old key dead.
  DELETE FROM public.pro_entitlements WHERE user_id = mem; PERFORM public.console_roster_upload(op, rows || jsonb_build_array(fake), true, 'check');
  out := out || ' | claim_no_key=' || public.pro_claim_with_name(mem, 'nope', 'Sample Person');
  k := public.console_claim_key(op, 'check')->>'key';
  out := out || ' short_name=' || public.pro_claim_with_name(mem, k, ' x ') || ' claim=' || public.pro_claim_with_name(mem, k, ' sample   PERSON ');
  SELECT x->>'id' INTO c FROM jsonb_array_elements(public.console_pro_overview(op)->'claims') x WHERE x->>'account' = upper(left(mem::text, 8)) AND x->>'row' = 'name' AND x->>'name' = 'sample PERSON';
  out := out || ' name_fits_one_row=' || (c IS NOT NULL);
  PERFORM public.console_claim_key(op, 'check');
  out := out || ' old_key=' || public.pro_claim_with_name(mem, k, 'Sample Person');
  PERFORM public.console_pro_decide(op, c, true, 'check');
  out := out || ' approved_pro=' || (public.member_access()::jsonb->>'pro') || ' tied_to_row=' || (SELECT e.roster_id IS NOT NULL FROM public.pro_entitlements e WHERE e.user_id = mem);

  r := public.console_roster(op);
  out := out || ' | screen_adds_up=' || ((r->>'on_roster')::int = (r->>'signed_in')::int + (r->>'not_yet')::int) || ' days=' || jsonb_array_length(r->'by_day')
             || ' log_has_no_numbers=' || NOT EXISTS (SELECT 1 FROM public.operator_log g WHERE g.action IN ('roster_uploaded', 'claim_link_changed') AND g.meta <> '{}'::jsonb);
  out := out || ' | anon=' || (has_function_privilege('anon', 'public.console_roster(uuid)', 'execute') OR has_function_privilege('anon', 'public.member_roster_pro()', 'execute') OR has_table_privilege('anon', 'public.pro_claim_keys', 'select'))
             || ' member=' || (has_function_privilege('authenticated', 'public.console_roster_upload(uuid, jsonb, boolean, text)', 'execute') OR has_function_privilege('authenticated', 'public.pro_claim_with_name(uuid, text, text)', 'execute') OR has_table_privilege('authenticated', 'public.pro_claim_keys', 'select'));
  RAISE EXCEPTION 'RESULT%', out;
END $$;
