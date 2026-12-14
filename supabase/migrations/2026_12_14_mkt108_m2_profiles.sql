-- MKT-108 M2 — member profiles (work order 4.7: "On first login: pick a state
-- (one of the 39 streams). Stored on the profile.")
--
-- STATUS: APPLIED 2026-12-14 on the operator's yes (migration mkt108_m2_profiles).
--
-- One row per signed-in member, keyed to the auth user. It holds the chosen
-- stream and nothing else: no email, no name (the email lives only in the auth
-- system). A member reads and writes ONLY their own row. The public key reads
-- nothing. Pro is NOT here: that is pro_entitlements, in M3.
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  home_stream text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_home_stream_known CHECK (home_stream IS NULL OR home_stream IN (
    'AR', 'AZ', 'CA', 'CO', 'CT', 'DC', 'DE', 'FL', 'GA', 'IA', 'ID', 'IL', 'IN', 'KS', 'KY', 'LA', 'ME,NH,VT', 'MI', 'MN', 'MO', 'MS', 'NC', 'NE', 'NJ', 'NM', 'NY', 'OH', 'OK', 'ON', 'PA', 'QC', 'SC', 'TN', 'TX', 'VA', 'W.Canada', 'WA', 'WI', 'WV'
  ))
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- SEC-07 M1-b took every client write grant away by default; these are the only ones given back.
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (user_id, home_stream) ON public.profiles TO authenticated;
GRANT UPDATE (home_stream, updated_at) ON public.profiles TO authenticated;

-- Rollback: DROP TABLE IF EXISTS public.profiles;
