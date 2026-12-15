-- OPS-12 check, run AFTER the migration is applied. It changes nothing: everything happens inside one block
-- that ends by raising, so the database rolls all of it back. It prints counts and yes/no only.
-- Needs two accounts to exist (it borrows two account ids for the length of the block; no email is read).
DO $$
DECLARE op uuid; mem uuid; r jsonb; refused boolean := false; n0 int; n1 int; out text := '';
BEGIN
  SELECT id INTO op  FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two accounts'; END IF;
  DELETE FROM public.internal_accounts; DELETE FROM public.pro_entitlements WHERE user_id IN (op, mem);
  INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');
  -- a real grant on both, to prove "Free" is Free for the operator and Pro stays Pro for the member
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES (op, 'admin', now(), now() + interval '9 days', 'active', 'check'), (mem, 'admin', now(), now() + interval '9 days', 'active', 'check');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true);
  out := out || ' member_state_operator=' || (public.operator_preview_state()->>'operator');
  BEGIN PERFORM public.operator_preview_set(true); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  out := out || ' member_switch_refused=' || refused || ' member_is_pro=' || public.is_pro(mem);
  out := out || ' member_preview_rows=' || (SELECT count(*) FROM public.pro_entitlements WHERE user_id = mem AND source = 'operator_preview');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', op, 'role', 'authenticated')::text, true);
  out := out || ' | op_state=' || public.operator_preview_state()::text || ' op_free_despite_real_grant=' || (NOT public.is_pro(op));
  r := public.operator_preview_set(true);  out := out || ' op_to_pro=' || (r->>'pro') || ' is_pro=' || public.is_pro(op);
  r := public.operator_preview_set(true);  out := out || ' active_preview_rows_after_2x=' || (SELECT count(*) FROM public.pro_entitlements WHERE user_id = op AND source = 'operator_preview' AND status = 'active');
  SELECT jsonb_array_length(public.pro_admin_overview()->'active') INTO n1;
  out := out || ' overview_active_rows=' || n1 || ' (expect 1: the member only)';
  r := public.operator_preview_set(false); out := out || ' op_to_free=' || (r->>'pro') || ' is_pro=' || public.is_pro(op);

  -- a preview row on a non-operator never counts
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES (mem, 'operator_preview', now(), now() + interval '1 day', 'active', 'check');
  DELETE FROM public.pro_entitlements WHERE user_id = mem AND source = 'admin';
  out := out || ' | stray_preview_row_on_member_is_pro=' || public.is_pro(mem);
  -- a test account cannot switch
  UPDATE public.internal_accounts SET kind = 'test' WHERE user_id = op; refused := false;
  BEGIN PERFORM public.operator_preview_set(true); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  out := out || ' test_account_switch_refused=' || refused;
  out := out || ' | anon_can_call_set=' || has_function_privilege('anon', 'public.operator_preview_set(boolean)', 'execute')
             || ' authed_can_read_list=' || has_table_privilege('authenticated', 'public.internal_accounts', 'select');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
