-- Stand-ins for live tables console_import_stored reads, for scripts/sqlcheck/run.sh ONLY (throwaway local Postgres).
ALTER TABLE public.histories ADD COLUMN IF NOT EXISTS game text;
CREATE TABLE public.audit_logs (action text, target text, payload_meta jsonb, created_at timestamptz DEFAULT now());
