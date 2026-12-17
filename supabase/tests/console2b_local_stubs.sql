-- CONSOLE-2 part B: what its migration needs beyond the part A stubs. THROWAWAY local Postgres only.
ALTER TABLE auth.users ADD COLUMN confirmation_sent_at timestamptz, ADD COLUMN recovery_sent_at timestamptz;
CREATE TABLE public.audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid, action text, target text, payload_meta jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE public.marketing_reels (id uuid DEFAULT gen_random_uuid(), reel_date date, kind text, status text, posted_at timestamptz);
