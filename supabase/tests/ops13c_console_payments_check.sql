-- OPS-13c check, run AFTER 2026_12_16_ops13c_console_payments.sql is applied. It changes nothing: the block ends by raising,
-- so the database rolls all of it back. Needs two accounts to exist. No address is printed.
-- Expected line:
--   member_create_refused=true | pending=pending short=underpaid no_pro=false topped_up=paid pro=true repeat=repeat grants=1
--   | expired=expired late=late late_no_second_grant=1 adjust_no_reason_refused=true by_hand=paid grants=2 stacked=true
--   | refund=refunded still_pro=true cancel_paid_refused=true wrong_currency=underpaid unknown_ref=no such order
--   | events_all_after=true log_rows=5 | anon_exec=false authed_exec=false authed_reads=false
DO $$
DECLARE op uuid; mem uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); ok boolean; t text; out text := ''; n int;
BEGIN
  SELECT id INTO op  FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two accounts'; END IF;
  DELETE FROM public.internal_accounts; DELETE FROM public.operator_log; DELETE FROM public.pro_entitlements WHERE user_id IN (op, mem);
  INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');
  ok := false; BEGIN PERFORM public.order_create(mem, a, left(mem::text, 8), 'p30', 30, 500, 'USD', 'test', 'ra'); EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
  out := out || ' member_create_refused=' || ok;
  PERFORM public.order_create(op, a, left(mem::text, 8), 'p30', 30, 500, 'USD', 'test', 'ra');
  PERFORM public.order_create(op, b, left(mem::text, 8), 'p30', 30, 500, 'USD', 'test', 'rb');
  PERFORM public.order_create(op, c, left(mem::text, 8), 'p30', 30, 500, 'USD', 'test', 'rc');

  out := out || ' | pending=' || public.order_confirm('test', 'd1', 'ra', 'pending', 0, 'USD', 'h');
  out := out || ' short=' || public.order_confirm('test', 'd2', 'ra', 'paid', 499, 'USD', 'h') || ' no_pro=' || public.is_pro(mem);
  out := out || ' topped_up=' || public.order_confirm('test', 'd3', 'ra', 'paid', 500, 'USD', 'h') || ' pro=' || public.is_pro(mem);
  out := out || ' repeat=' || public.order_confirm('test', 'd3', 'ra', 'paid', 500, 'USD', 'h');
  SELECT count(*) INTO n FROM public.pro_entitlements WHERE user_id = mem AND source = 'pass'; out := out || ' grants=' || n;

  out := out || ' | expired=' || public.order_confirm('test', 'd4', 'rb', 'expired', 0, 'USD', 'h') || ' late=' || public.order_confirm('test', 'd5', 'rb', 'paid', 500, 'USD', 'h');
  SELECT count(*) INTO n FROM public.pro_entitlements WHERE user_id = mem AND source = 'pass'; out := out || ' late_no_second_grant=' || n;
  ok := false; BEGIN PERFORM public.console_order_adjust(op, b, 'mark_paid', ''); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' adjust_no_reason_refused=' || ok;
  out := out || ' by_hand=' || public.console_order_adjust(op, b, 'mark_paid', 'late but whole');
  SELECT count(*) INTO n FROM public.pro_entitlements WHERE user_id = mem AND source = 'pass'; out := out || ' grants=' || n;
  out := out || ' stacked=' || (SELECT max(expires_at) > now() + interval '59 days' FROM public.pro_entitlements WHERE user_id = mem);

  out := out || ' | refund=' || public.console_order_adjust(op, a, 'refund_mark', 'asked') || ' still_pro=' || public.is_pro(mem);
  ok := false; BEGIN PERFORM public.console_order_adjust(op, b, 'cancel', 'no'); EXCEPTION WHEN raise_exception THEN ok := true; END; out := out || ' cancel_paid_refused=' || ok;
  out := out || ' wrong_currency=' || public.order_confirm('test', 'd6', 'rc', 'paid', 500, 'CAD', 'h') || ' unknown_ref=' || public.order_confirm('test', 'd7', 'zz', 'paid', 500, 'USD', 'h');
  out := out || ' | events_all_after=' || (SELECT bool_and(state_after IS NOT NULL) FROM public.order_events WHERE order_id IS NOT NULL) || ' log_rows=' || (SELECT count(*) FROM public.operator_log);
  out := out || ' | anon_exec=' || has_function_privilege('anon', 'public.order_confirm(text, text, text, text, integer, text, text)', 'execute')
             || ' authed_exec=' || has_function_privilege('authenticated', 'public.order_create(uuid, uuid, text, text, integer, integer, text, text, text)', 'execute')
             || ' authed_reads=' || has_table_privilege('authenticated', 'public.orders', 'select');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
