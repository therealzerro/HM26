-- BEST-BOARD-1's check. Made-up rows on a THROWAWAY local Postgres only (scripts/sqlcheck/best_board.sh).
\set ON_ERROR_STOP 1
GRANT site_build TO postgres; GRANT anon TO postgres; GRANT authenticated TO postgres;
CREATE TEMP TABLE out (k text, ok boolean); GRANT ALL ON out TO PUBLIC;
DO $$
DECLARE y date := (now() AT TIME ZONE 'America/New_York')::date - 1; d date; s text; r text;
BEGIN
  FOREACH d IN ARRAY ARRAY[y, y - 1, y + 1] LOOP FOREACH s IN ARRAY ARRAY['allday', 'midday', 'evening'] LOOP
    INSERT INTO public.adaptive_tracking (slate_date, scope, rank, posted_order, combo_set) SELECT d, s, i, (ARRAY['413', '527', '639', '742', '856', '968'])[i], (ARRAY['134', '257', '369', '247', '568', '689'])[i] FROM generate_series(1, 6) i;
  END LOOP; END LOOP;
  INSERT INTO public.histories VALUES (y, 'NJ', 'evening', '639', '369'), (y, 'FL', 'evening', '693', '369'), (y, 'GA', 'evening', '275', '257'), (y, 'FL', 'midday', '413', '134'), (y, 'ZZ', 'evening', '856', '568'), (y - 1, 'NJ', 'evening', '413', '134');
  INSERT INTO public.t_released VALUES ('allday'), ('midday');
  SET LOCAL ROLE site_build;
  INSERT INTO out SELECT 'yesterday''s covered Evening board only', count(*) = 3 AND bool_and(slate_date = y AND scope = 'evening') FROM public.site_public_covered_finds;
  INSERT INTO out SELECT 'two numbers: one exact in NJ (and any order in FL), one any order in GA', count(DISTINCT tile) = 2 AND bool_or(match_type = 'straight' AND jurisdiction = 'NJ') AND count(*) FILTER (WHERE match_type = 'box') = 2 FROM public.site_public_covered_finds;
  INSERT INTO out SELECT 'a draw no board is graded on (no cutoff on file) is not in it', NOT bool_or(jurisdiction = 'ZZ') FROM public.site_public_covered_finds;
  INSERT INTO out SELECT 'no digit, score or place: the columns', string_agg(attname, ',' ORDER BY attnum) = 'slate_date,scope,late,tile,match_type,jurisdiction,session' FROM pg_attribute WHERE attrelid = 'public.site_public_covered_finds'::regclass AND attnum > 0;
  INSERT INTO out SELECT 'no digit, score or place: the values', NOT bool_or(t::text ~ '(413|527|639|742|856|968|693|275|134|257|369|247|568|689)') FROM public.site_public_covered_finds t;
  RESET ROLE;
  DELETE FROM public.histories WHERE session = 'evening';
  INSERT INTO out SELECT 'a covered board with no match: one row, no tile', count(*) = 1 AND bool_and(tile IS NULL AND match_type IS NULL AND NOT late) FROM public.site_public_covered_finds;
  INSERT INTO public.t_late VALUES ('evening', true, ARRAY['NJ|evening'], false); INSERT INTO out SELECT 'a late board says so', bool_and(late) FROM public.site_public_covered_finds;
  UPDATE public.t_late SET no_marks = true; INSERT INTO out SELECT 'a board that carries no mark is left out', count(*) = 0 FROM public.site_public_covered_finds; DELETE FROM public.t_late;
  INSERT INTO public.t_released VALUES ('evening'); INSERT INTO out SELECT 'released: gone from here', count(*) = 0 FROM public.site_public_covered_finds;
  DELETE FROM public.t_released WHERE scope = 'evening'; DELETE FROM public.adaptive_tracking WHERE scope = 'evening' AND rank = 6; INSERT INTO out SELECT 'a board not stored whole is not shown', count(*) = 0 FROM public.site_public_covered_finds;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP INSERT INTO out VALUES (r || ' cannot read it', NOT has_table_privilege(r, 'public.site_public_covered_finds', 'SELECT')); END LOOP;
  INSERT INTO out VALUES ('the site''s login still cannot read the stored boards', NOT has_table_privilege('site_build', 'public.adaptive_tracking', 'SELECT'));
END $$;
SELECT CASE WHEN ok THEN 'PASS ' ELSE 'FAIL ' END || k AS " " FROM out;
SELECT count(*) FILTER (WHERE ok) || ' of ' || count(*) || ' pass' AS " " FROM out;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM out WHERE ok IS NOT TRUE) THEN RAISE EXCEPTION 'check failed'; END IF; END $$;
