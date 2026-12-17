-- CONSOLE-2 part A: what its migration needs beyond the other stubs. THROWAWAY local Postgres only. Cascades as they are live (read 2026-12-17).
ALTER TABLE auth.users ADD COLUMN banned_until timestamptz;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE);
CREATE TABLE auth.identities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, identity_data jsonb);
CREATE TABLE auth.audit_log_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payload json);
ALTER TABLE public.profiles ADD FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.member_signal_checks ADD FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE TABLE public.pro_claims (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, status text, facebook_name text);
CREATE TABLE public.orders (id uuid DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE);
CREATE TABLE public.pro_subscribers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, facebook_name text, status text NOT NULL DEFAULT 'active');
CREATE TABLE public.web_leads (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text UNIQUE, source_page text, source_tag text, created_at timestamptz DEFAULT now(), unsubscribed_at timestamptz);
-- copied from 2026_12_15_ops13_console_pro.sql
CREATE FUNCTION public.console_find_member(p_q text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_id uuid; v_n int;
BEGIN
  IF v_q = '' THEN RETURN NULL; END IF;
  IF position('@' in v_q) > 0 THEN SELECT u.id INTO v_id FROM auth.users u WHERE lower(trim(u.email)) = v_q; RETURN v_id; END IF;
  IF v_q !~ '^[0-9a-f]{8}$' THEN RETURN NULL; END IF;
  SELECT count(*), min(u.id::text)::uuid INTO v_n, v_id FROM auth.users u WHERE left(u.id::text, 8) = v_q;
  RETURN CASE WHEN v_n = 1 THEN v_id ELSE NULL END;
END $f$;
