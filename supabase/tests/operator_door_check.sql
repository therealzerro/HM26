-- Step 4.3 check, run AFTER the migration. It ends in RAISE, so nothing it does is kept. Prints yes/no only, never the address.
-- Expected: operator_gets_it=true empty_until_stored=true member_gets=operator_only member_row_refused=true bad_address_refused=true | anon_call=false member_reads_table=false
DO $$
DECLARE op uuid; mem uuid := gen_random_uuid(); out text := ''; refused boolean;
BEGIN
  SELECT a.user_id INTO op FROM public.internal_accounts a WHERE a.kind = 'operator' LIMIT 1;
  INSERT INTO auth.users (id, email, email_confirmed_at, created_at, aud, role) VALUES (mem, 'door-check@example.com', now(), now(), 'authenticated', 'authenticated');
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', op, 'role', 'authenticated')::text, true); PERFORM set_config('request.jwt.claim.sub', op::text, true);
  UPDATE public.internal_accounts SET console_url = 'https://console.example' WHERE user_id = op;
  out := out || ' operator_gets_it=' || (public.operator_preview_state()->>'console' = 'https://console.example');
  UPDATE public.internal_accounts SET console_url = NULL WHERE user_id = op;
  out := out || ' empty_until_stored=' || (public.operator_preview_state()->'console' = 'null'::jsonb);
  UPDATE public.internal_accounts SET console_url = 'https://console.example' WHERE user_id = op;
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', mem, 'role', 'authenticated')::text, true); PERFORM set_config('request.jwt.claim.sub', mem::text, true);
  out := out || ' member_gets=' || CASE WHEN public.operator_preview_state() = '{"operator": false}'::jsonb THEN 'operator_only' ELSE 'MORE' END;
  refused := false; BEGIN INSERT INTO public.internal_accounts (user_id, kind, console_url) VALUES (mem, 'test', 'https://console.example'); EXCEPTION WHEN check_violation THEN refused := true; END;
  out := out || ' member_row_refused=' || refused;
  refused := false; BEGIN UPDATE public.internal_accounts SET console_url = 'javascript:alert(1)' WHERE user_id = op; EXCEPTION WHEN check_violation THEN refused := true; END;
  out := out || ' bad_address_refused=' || refused;
  out := out || ' | anon_call=' || has_function_privilege('anon', 'public.operator_preview_state()', 'execute') || ' member_reads_table=' || has_table_privilege('authenticated', 'public.internal_accounts', 'select');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
