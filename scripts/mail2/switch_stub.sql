CREATE TABLE IF NOT EXISTS public.operator_log (id bigserial PRIMARY KEY, operator_id uuid, action text, target text, reason text, meta jsonb, at timestamptz DEFAULT now());
