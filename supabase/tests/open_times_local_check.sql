CREATE FUNCTION t_vis(p_pro text, p_at text, p_scope text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN
  PERFORM set_config('t.pro', p_pro, false), set_config('t.now', p_at, false);
  RETURN public.member_board_visible('2026-12-20', p_scope)::text || ' ' || (SELECT count(*) FROM public.member_covered_scores() WHERE scope = p_scope); END $$;
DO $$ DECLARE r record; got text; n int := 0; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('yes','2026-12-20 08:29 America/New_York','allday','false 6'), ('yes','2026-12-20 08:31 America/New_York','allday','true 0'),
    ('yes','2026-12-20 08:29 America/New_York','midday','false 6'), ('yes','2026-12-20 08:31 America/New_York','midday','true 0'),
    ('yes','2026-12-20 08:29 America/New_York','evening','false 6'), ('yes','2026-12-20 08:31 America/New_York','evening','true 0'),
    ('no','2026-12-20 09:29 America/New_York','allday','false 6'), ('no','2026-12-20 09:31 America/New_York','allday','true 0'),
    ('no','2026-12-20 16:59 America/New_York','midday','false 6'), ('no','2026-12-20 17:01 America/New_York','midday','true 0'),
    ('no','2026-12-20 23:59 America/New_York','evening','false 6'), ('no','2026-12-21 09:29 America/New_York','evening','false 0'), ('no','2026-12-21 09:31 America/New_York','evening','true 0')
  ) v(pro, at, sc, want) LOOP
    got := t_vis(r.pro, r.at, r.sc);
    IF got <> r.want THEN RAISE EXCEPTION '% % %: got %, want %', r.pro, r.at, r.sc, got, r.want; END IF; n := n + 1;
  END LOOP;
  PERFORM set_config('t.pro','yes',false), set_config('t.now','2026-12-20 08:29 America/New_York',false);
  IF public.member_triple() ? 'rows' THEN RAISE EXCEPTION 'the triple leaves early'; END IF;
  PERFORM set_config('t.now','2026-12-20 08:31 America/New_York',false);
  IF NOT public.member_triple() ? 'rows' THEN RAISE EXCEPTION 'the triple never opens to Pro'; END IF;
  IF public.site_board_released('2026-12-20','allday') THEN RAISE EXCEPTION 'the site opens early'; END IF;
  IF has_function_privilege('anon','public.member_covered_scores()','execute') OR has_function_privilege('authenticated','public.board_opens_at(date,text,text)','execute') OR NOT has_function_privilege('site_build','public.board_opens_at(date,text,text)','execute') THEN RAISE EXCEPTION 'wrong grants'; END IF;
  RAISE NOTICE 'open times: % moments and 4 more checks pass', n;
END $$;
