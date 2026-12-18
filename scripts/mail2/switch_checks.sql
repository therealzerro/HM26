-- MAIL-SWITCHES-1 checks.
DO $$ DECLARE j jsonb; op uuid := '00000000-0000-0000-0000-000000000001'; BEGIN
  ASSERT NOT public.switch_on('mail_l1') AND NOT public.switch_on('mail_f1') AND NOT public.switch_on('list_mail'), 'a mail switch is on after the migration';
  j := public.console_switches(op);
  ASSERT (SELECT array_agg(r ->> 'key') FROM jsonb_array_elements(j -> 'rows') r) = ARRAY['fb_site_link','join_link','payments','list_mail','mail_l1','mail_f1','import_write'], 'rows or order';
  DELETE FROM public.list_mail_sends WHERE status = 'test';
  INSERT INTO public.list_mail_sends (mail_id, day_et, trigger, status, provider_id) VALUES ('L1', current_date, 'test', 'test', 'x'), ('F1', current_date, 'test', 'test', NULL);
  INSERT INTO public.list_mail_sends (mail_id, day_et, trigger, status, provider_id, at) VALUES ('R1', current_date, 'test', 'test', 'x', now() - interval '8 days');
  ASSERT public.console_switches(op) -> 'mail_tested' = '{"L1": true, "F1": false, "R1": false, "R2": false}'::jsonb, 'tested: ' || (public.console_switches(op) ->> 'mail_tested');
  PERFORM public.console_switch_set(op, 'mail_f1', true, true, 'a check');
  ASSERT public.switch_on('mail_f1') AND NOT public.switch_on('mail_l1') AND NOT public.switch_on('list_mail'), 'one switch moved another';
  BEGIN PERFORM public.console_switch_set(op, 'mail_l1', true, false, 'a check'); ASSERT false, 'turned on without its check'; EXCEPTION WHEN raise_exception THEN NULL; END;
  PERFORM public.console_switch_set(op, 'mail_f1', false, false, 'a check');
  ASSERT NOT has_function_privilege('anon', 'public.console_switches(uuid)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.console_switches(uuid)', 'EXECUTE'), 'open to a browser role';
END $$;
