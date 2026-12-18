-- MAIL-DESIGN-1: list_mail_tiles. Any failed ASSERT stops the run.
DO $t$
DECLARE d date := DATE '2031-01-05'; j jsonb;
BEGIN
  INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, energy_score, signal_box, signal_pburst, signal_co, signal_burst)
    SELECT d, s, r, lpad((r * 111)::text, 3, '0'), 90 - r, 0.885, 1.2, 0, 0.004 * r FROM unnest(ARRAY['allday','midday']) s, generate_series(1, 6) r;
  INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, energy_score, signal_box, signal_pburst, signal_co, signal_burst)
    SELECT d, 'evening', r, '123', 80, 0.5, 0.5, 0.5, 0.5 FROM generate_series(1, 5) r;
  j := public.list_mail_tiles(d);
  ASSERT j->'allday' = 'null'::jsonb, 'a board the public may not see yet was given';
  ASSERT jsonb_array_length(j->'cover') = 6 AND jsonb_array_length(j->'midday') = 6, 'a stored board is missing';
  ASSERT j->'evening' = 'null'::jsonb, 'a board of five was given';
  ASSERT j->'cover'->0->>'n' = '111' AND j->'cover'->5->>'n' = '666' AND (j->'cover'->0->>'score')::int = 89, 'order or score';
  ASSERT (j->'cover'->0->>'p')::int = 100 AND (j->'cover'->0->>'c')::int = 0 AND (j->'cover'->5->>'d')::int = 2, 'measures are not 0 to 100';
  INSERT INTO public.site_public_boards (slate_date, scope, rank, posted_order) SELECT d, 'allday', r, lpad((r * 111)::text, 3, '0') FROM generate_series(1, 6) r;
  ASSERT (public.list_mail_tiles(d))->'allday' = j->'cover', 'a public board was not given';
  UPDATE public.site_public_boards SET posted_order = '999' WHERE slate_date = d AND rank = 3;
  ASSERT (public.list_mail_tiles(d))->'allday' = 'null'::jsonb, 'scores given beside another number';
  UPDATE public.adaptive_tracking SET signal_co = NULL WHERE slate_date = d AND scope = 'midday' AND rank = 2;
  ASSERT (public.list_mail_tiles(d))->'midday' = 'null'::jsonb, 'a board with a missing measure was given';
  ASSERT (public.list_mail_tiles(DATE '2031-02-01'))->'cover' = 'null'::jsonb, 'an empty day';
  ASSERT NOT has_function_privilege('anon', 'public.list_mail_tiles(date)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.list_mail_tiles(date)', 'EXECUTE') AND has_function_privilege('service_role', 'public.list_mail_tiles(date)', 'EXECUTE'), 'who may run it';
  DELETE FROM public.adaptive_tracking WHERE slate_date = d; DELETE FROM public.site_public_boards WHERE slate_date = d;
  RAISE WARNING 'tiles: all checks passed';
END $t$;
