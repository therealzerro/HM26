-- LAUNCH-1 section 2 check, run AFTER 2026_12_16_launch1_sign_in_links.sql is applied. It changes nothing: the block ends by
-- raising, so the database rolls all of it back. It sends no mail: it only moves the time stamps. Needs two confirmed accounts.
-- Expected line:
--   link=1 both=2 same_value=0 other_column=0 | full_low=false full_high=true | refused=true today_up=3 cap=300 days=7
--   | anon_full=true anon_console=false table_read=false
DO $$
DECLARE op uuid; mem uuid; n0 int; n1 int; t0 int; r jsonb; ok boolean; out text := '';
BEGIN
  SELECT id INTO op  FROM auth.users WHERE email_confirmed_at IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT id INTO mem FROM auth.users WHERE email_confirmed_at IS NOT NULL AND id <> op ORDER BY created_at LIMIT 1;
  IF op IS NULL OR mem IS NULL THEN RAISE EXCEPTION 'RESULT need two confirmed accounts'; END IF;
  DELETE FROM public.internal_accounts; INSERT INTO public.internal_accounts (user_id, kind) VALUES (op, 'operator');
  DELETE FROM public.sign_in_link_hours;
  t0 := (public.console_links(op)->>'today')::int; n0 := 0;
  UPDATE auth.users SET recovery_sent_at = clock_timestamp() WHERE id = mem;
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.sign_in_link_hours; out := out || ' link=' || (n1 - n0); n0 := n1;
  UPDATE auth.users SET recovery_sent_at = clock_timestamp(), confirmation_sent_at = clock_timestamp() WHERE id = mem;
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.sign_in_link_hours; out := out || ' both=' || (n1 - n0); n0 := n1;
  UPDATE auth.users SET recovery_sent_at = recovery_sent_at WHERE id = mem;
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.sign_in_link_hours; out := out || ' same_value=' || (n1 - n0); n0 := n1;
  UPDATE auth.users SET updated_at = now() WHERE id = mem;
  SELECT coalesce(sum(n), 0) INTO n1 FROM public.sign_in_link_hours; out := out || ' other_column=' || (n1 - n0);
  r := public.console_links(op);
  out := out || ' | full_low=' || public.sign_in_links_full();
  INSERT INTO public.sign_in_link_hours AS h (hour, n) VALUES (date_trunc('hour', now()), 280) ON CONFLICT (hour) DO UPDATE SET n = h.n + 280;
  out := out || ' full_high=' || public.sign_in_links_full();
  ok := false; BEGIN PERFORM public.console_links(mem); EXCEPTION WHEN insufficient_privilege THEN ok := true; END; out := out || ' | refused=' || ok;
  out := out || ' today_up=' || ((r->>'today')::int - t0) || ' cap=' || (r->>'cap') || ' days=' || jsonb_array_length(r->'by_day');
  out := out || ' | anon_full=' || has_function_privilege('anon', 'public.sign_in_links_full()', 'execute')
             || ' anon_console=' || has_function_privilege('anon', 'public.console_links(uuid)', 'execute')
             || ' table_read=' || has_table_privilege('authenticated', 'public.sign_in_link_hours', 'select');
  RAISE EXCEPTION 'RESULT%', out;
END $$;
