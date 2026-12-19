-- WEBAPP-UI-3's check, the rows that stand before the migration. THROWAWAY local Postgres only.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
GRANT SELECT, INSERT (user_id, home_stream), UPDATE (home_stream, updated_at) ON public.profiles TO authenticated;
INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-0000000000' || x)::uuid, x || '@example.com' FROM unnest(ARRAY['a1', 'b2', 'c3', 'd4']) x;
INSERT INTO public.profiles (user_id, home_stream) VALUES ('00000000-0000-4000-8000-0000000000a1', 'NJ'), ('00000000-0000-4000-8000-0000000000b2', 'GA');
INSERT INTO public.pro_entitlements (user_id, source, expires_at, created_by) VALUES ('00000000-0000-4000-8000-0000000000a1', 'facebook', NULL, 'check');
INSERT INTO public.member_tracked (user_id, digits, jurisdiction) VALUES ('00000000-0000-4000-8000-0000000000a1', '123', 'NJ'), ('00000000-0000-4000-8000-0000000000a1', '456', NULL);
INSERT INTO public.histories (date_et, jurisdiction, session, result_digits, comboset_sorted, game)
  SELECT (now() AT TIME ZONE 'America/New_York')::date - 1, s, 'evening', '321', '123', 'G' FROM unnest(ARRAY['GA', 'NJ', 'FL']) s;
