-- CONTENT-LEDGER-1: just enough of the live tables for the migration to run in the throwaway database. Invented rows.
\set QUIET on
DO $$ BEGIN CREATE ROLE site_build; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE public.histories(id bigserial primary key, jurisdiction text, game text, date_et date, session text, result_digits text, comboset_sorted text, created_at timestamptz default now(), imported_at timestamptz, verified_at timestamptz);
CREATE VIEW public.site_public_results AS SELECT h.jurisdiction, h.game, h.date_et, h.session, h.result_digits, h.comboset_sorted, (h.verified_at IS NOT NULL) AS checked, row_number() OVER (PARTITION BY h.jurisdiction, h.date_et, h.session ORDER BY h.created_at, h.id) AS draw_no FROM public.histories h;
CREATE TABLE public.web_leads(id bigserial, created_at timestamptz, source_tag text);
CREATE TABLE public.member_signup_source(user_id uuid primary key, source_tag text);
CREATE TABLE public.pro_entitlements(user_id uuid, source text, starts_at timestamptz);
CREATE TABLE public.pro_subscribers(date_subscribed date, monthly_price_usd numeric(6,2));
CREATE TABLE public.subscriber_import_history(import_type text, imported_at timestamptz);
CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key, created_at timestamptz, email_confirmed_at timestamptz);
CREATE OR REPLACE FUNCTION public.is_internal_account(p_user uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT p_user = '00000000-0000-4000-8000-0000000000ee'::uuid $$;
INSERT INTO public.histories(jurisdiction, game, date_et, session, result_digits, comboset_sorted, imported_at) VALUES ('FL','Pick 3','2026-12-18','midday','123','123','2026-12-18 18:00+00');
