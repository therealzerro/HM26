DO $$ DECLARE a bigint; b bigint; c bigint; BEGIN
  INSERT INTO public.web_leads (email, source_page, consent_text_version) VALUES ('rule1@x.com', 'join', 'join-2026-12-17a') RETURNING id INTO a;
  INSERT INTO public.web_leads (email, source_page, consent_text_version) VALUES ('rule2@x.com', 'join', '2026-12-15a') RETURNING id INTO b;
  INSERT INTO public.web_leads (email, source_page, consent_text_version) VALUES ('rule3@x.com', 'join', 'site-2026-12-17a') RETURNING id INTO c;
  INSERT INTO public.list_mail_sends (lead_id, mail_id, day_et, trigger, status) SELECT x, 'L1', '2026-12-19', 'allday_post', 'claimed' FROM unnest(ARRAY[a, b, c]) x;
  UPDATE public.list_mail_sends SET status = 'sent' WHERE lead_id IN (a, b);
  UPDATE public.list_mail_sends SET status = 'failed' WHERE lead_id = c;
  IF (SELECT l1_ruling FROM public.web_leads WHERE id = a) IS DISTINCT FROM 'operator 2026-12-18 19:09 ET' THEN RAISE EXCEPTION 'the ruling is not on the row'; END IF;
  IF EXISTS (SELECT 1 FROM public.web_leads WHERE id IN (b, c) AND l1_ruling IS NOT NULL) THEN RAISE EXCEPTION 'the ruling is on a row it does not cover'; END IF;
  RAISE WARNING 'ruling: all checks passed';
END $$;
