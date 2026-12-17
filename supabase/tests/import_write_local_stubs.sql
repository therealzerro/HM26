-- Stand-ins for live tables the D2/D3 functions write, for scripts/sqlcheck/run.sh ONLY (throwaway local Postgres).
ALTER TABLE public.histories ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(), ADD COLUMN IF NOT EXISTS game text,
  ADD COLUMN IF NOT EXISTS source text, ADD COLUMN IF NOT EXISTS import_id uuid, ADD COLUMN IF NOT EXISTS discrepancy text;
CREATE UNIQUE INDEX ON public.histories (jurisdiction, game, date_et, session, result_digits);
CREATE TABLE public.imports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type text, scope text, counts int, status text, created_by uuid);
CREATE TABLE public.audit_logs (actor_id uuid, action text, target text, payload_meta jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, hit_box boolean, hit_straight boolean, created_at timestamptz DEFAULT now());
