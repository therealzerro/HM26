-- GIFT-PRO-1: what its migration reads beyond CONSOLE-2's stubs. THROWAWAY local Postgres only.
ALTER TABLE public.pro_subscribers ADD COLUMN IF NOT EXISTS date_subscribed date;
ALTER TABLE public.pro_entitlements ADD COLUMN IF NOT EXISTS roster_id uuid;
CREATE TABLE public.pro_roster_imports (imported_at timestamptz);
CREATE TABLE public.list_mail_stops (email_hash text PRIMARY KEY);
CREATE TABLE public.list_mail_sends (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, lead_id bigint, addr_hash text, mail_id text NOT NULL CHECK (mail_id ~ '^[A-Z][0-9]$'), day_et date NOT NULL, trigger text NOT NULL, status text NOT NULL, at timestamptz NOT NULL DEFAULT now(), provider_id text);
