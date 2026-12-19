CREATE FUNCTION t_best(p_at text, p_scope text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN PERFORM set_config('t.now', p_at, false); RETURN public.site_board_best(NULL, p_scope); END $$;
DO $$ DECLARE r record; j jsonb; n int := 0; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('2026-12-20 00:01 America/New_York','evening','none'), ('2026-12-20 09:29 America/New_York','evening','none'), ('2026-12-20 09:31 America/New_York','evening','ok'),
    ('2026-12-20 09:29 America/New_York','midday','ok'), ('2026-12-19 16:59 America/New_York','midday','none'), ('2026-12-19 17:01 America/New_York','midday','none'),
    ('2026-12-20 09:31 America/New_York','allday','none'), ('2026-12-20 09:31 America/New_York','x','none'), ('2026-12-20 23:59 America/New_York','evening','ok'),
    ('2026-12-21 09:31 America/New_York','evening','none')) v(at, sc, want) LOOP   -- the last: the 20th's Evening has no results yet
    j := t_best(r.at, r.sc); IF j ->> 'state' <> r.want THEN RAISE EXCEPTION '% %: got %, want %', r.at, r.sc, j, r.want; END IF;
    IF r.want = 'none' AND j <> '{"state":"none"}' THEN RAISE EXCEPTION 'a closed board says something: %', j; END IF; n := n + 1;
  END LOOP;
  j := t_best('2026-12-20 09:31 America/New_York', 'evening');
  IF j ->> 'date' <> '2026-12-19' OR jsonb_array_length(j -> 'rows') <> 6 OR j -> 'finds' <> '[[3, "FL", "evening", "box"], [3, "NJ", "evening", "straight"]]' THEN RAISE EXCEPTION 'wrong answer %', j; END IF;
  INSERT INTO public.web_lead_attempts (bucket, at) SELECT 'k', public.t_now() FROM generate_series(1, 120);
  IF public.site_board_best('k', 'evening') <> '{"state":"limited"}' THEN RAISE EXCEPTION 'no limit'; END IF;
  IF has_function_privilege('anon','public.site_board_best(text,text)','execute') OR has_function_privilege('authenticated','public.site_board_best(text,text)','execute') OR NOT has_function_privilege('service_role','public.site_board_best(text,text)','execute') THEN RAISE EXCEPTION 'wrong grants'; END IF;
  RAISE NOTICE 'site open times: % moments and 3 more checks pass', n;
END $$;
