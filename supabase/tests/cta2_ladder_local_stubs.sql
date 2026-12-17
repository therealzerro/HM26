-- CTA-2: what the ladder migration needs beyond pro_week_local_stubs.sql. THROWAWAY local Postgres only.
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY, home_stream text, last_seen_at timestamptz);
ALTER TABLE public.histories ADD COLUMN IF NOT EXISTS game text;
