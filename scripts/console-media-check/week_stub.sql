-- SAVE-GROUP-1 and the week: what the migration reads and the earlier stubs do not have. Invented rows.
CREATE TABLE IF NOT EXISTS public.audit_logs (action text, target text, payload_meta jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.social_posts (tier int, kind text, status text, created_at timestamptz DEFAULT now());
ALTER TABLE storage.objects ADD COLUMN IF NOT EXISTS metadata jsonb;
ALTER TABLE storage.objects ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE storage.objects ADD COLUMN IF NOT EXISTS updated_at timestamptz;
