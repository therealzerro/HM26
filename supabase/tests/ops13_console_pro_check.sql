-- OPS-13 check, run AFTER 2026_12_15_ops13_console_pro.sql is applied. It changes nothing: everything happens inside
-- one block that ends by raising, so the database rolls all of it back. It prints counts and yes/no only; no email.
-- Needs two accounts to exist (it borrows two account ids for the length of the block).
-- Expected line:
--   member_whoami_refused=true member_overview_refused=true member_grant_refused=true null_refused=true log_rows=0
--   | op_whoami=true overview_claims=1 approve_no_reason_refused=true approve=granted member_pro=true log_rows=1
--   | find_by_id=true find_by_bad_id=false grant_short_reason_refused=true grant_days_0_refused=true grant_ok=true log_rows=2
--   | history_rows=2 end_no_reason_refused=true ended=true end_twice_refused=true log_rows=4 log_has_reason=true
--   | operator_left_out_of_active=true preview_left_out=true
--   | anon_exec=false authed_exec=false authed_reads_log=false anon_reads_log=false
DO $$
DECLARE op uuid; mem uuid; r jsonb; t text; ok boolean; claim uuid; ent uuid; out text := '';
BEGIN
  SELECT id INTO op  FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two accounts'; END IF;
  DELETE FROM public.internal_accounts; DELETE FROM public.operator_log;
  DELETE FROM public.pro_entitlements WHERE user_id IN (op, mem); DELETE FROM public.pro_claims WHERE user_id IN (op, mem);
  INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');

  -- a member is refused everywhere, and nothing is logged
  ok := false; BEGIN PERFORM public.console_whoami(mem); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' member_whoami_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_pro_overview(mem); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' member_overview_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_pro_grant(mem, mem::text, 30, 'self grant'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' member_grant_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_whoami(NULL); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' null_refused=' || ok;
  out := out || ' log_rows=' || (SELECT count(*) FROM public.operator_log);

  -- the operator: claims queue, approve
  out := out || ' | op_whoami=' || (public.console_whoami(op)->>'operator');
  INSERT INTO public.pro_claims (user_id) VALUES (mem) RETURNING id INTO claim;
  out := out || ' overview_claims=' || jsonb_array_length(public.console_pro_overview(op)->'claims');
  ok := false; BEGIN PERFORM public.console_pro_decide(op, claim, true, ' '); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' approve_no_reason_refused=' || ok;
  t := public.console_pro_decide(op, claim, true, 'Facebook subscription confirmed');
  out := out || ' approve=' || t || ' member_pro=' || public.is_pro(mem) || ' log_rows=' || (SELECT count(*) FROM public.operator_log);

  -- find, grant by hand
  out := out || ' | find_by_id=' || (public.console_find_member(left(mem::text, 8)) = mem) || ' find_by_bad_id=' || (public.console_find_member('zzzzzzzz') IS NOT NULL);
  ok := false; BEGIN PERFORM public.console_pro_grant(op, left(mem::text, 8), 30, 'x'); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' grant_short_reason_refused=' || ok;
  ok := false; BEGIN PERFORM public.console_pro_grant(op, left(mem::text, 8), 0, 'support'); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' grant_days_0_refused=' || ok;
  out := out || ' grant_ok=' || (public.console_pro_grant(op, left(mem::text, 8), 7, 'support') > now());
  out := out || ' log_rows=' || (SELECT count(*) FROM public.operator_log);   -- on its own: a statement that writes the row does not see it

  -- history, end
  r := public.console_pro_history(op, left(mem::text, 8));
  out := out || ' | history_rows=' || jsonb_array_length(r->'rows');
  SELECT id INTO ent FROM public.pro_entitlements WHERE user_id = mem AND source = 'admin' AND status = 'active' LIMIT 1;
  ok := false; BEGIN PERFORM public.console_pro_end(op, ent, ''); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' end_no_reason_refused=' || ok;
  PERFORM public.console_pro_end(op, ent, 'asked to stop');
  out := out || ' ended=' || ((SELECT status FROM public.pro_entitlements WHERE id = ent) = 'revoked');
  ok := false; BEGIN PERFORM public.console_pro_end(op, ent, 'again'); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' end_twice_refused=' || ok;
  -- end by hand a second grant, so four writes stand in the log
  SELECT id INTO ent FROM public.pro_entitlements WHERE user_id = mem AND status = 'active' LIMIT 1;
  PERFORM public.console_pro_end(op, ent, 'check');
  out := out || ' log_rows=' || (SELECT count(*) FROM public.operator_log)
             || ' log_has_reason=' || (SELECT bool_and(length(reason) >= 3 AND operator_id = op) FROM public.operator_log);

  -- counts leave out the operator's own rows and preview rows
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, created_by) VALUES
    (op, 'admin', now(), now() + interval '9 days', 'active', 'check'), (op, 'operator_preview', now(), now() + interval '1 day', 'active', 'check');
  r := public.console_pro_overview(op);
  out := out || ' | operator_left_out_of_active=' || (jsonb_array_length(r->'active') = 0) || ' preview_left_out=' || (NOT (r->'by_source') ? 'operator_preview');

  out := out || ' | anon_exec=' || has_function_privilege('anon', 'public.console_pro_grant(uuid, text, integer, text)', 'execute')
             || ' authed_exec=' || has_function_privilege('authenticated', 'public.console_pro_overview(uuid)', 'execute')
             || ' authed_reads_log=' || has_table_privilege('authenticated', 'public.operator_log', 'select')
             || ' anon_reads_log=' || has_table_privilege('anon', 'public.operator_log', 'select');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
