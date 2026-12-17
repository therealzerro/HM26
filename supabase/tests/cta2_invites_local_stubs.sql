-- CTA-2 item 9: what the invites migration needs beyond the Pro week and ladder stubs. THROWAWAY local Postgres only.
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at timestamptz, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS last_sign_in_at timestamptz;
CREATE TABLE public.member_signup_source (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, source_tag text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
