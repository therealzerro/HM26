-- Stand-ins for live tables and one function E reads, for scripts/sqlcheck/run.sh ONLY (throwaway local Postgres).
-- The foreign keys cascade as they do live (see the migrations named in 2026_12_17_ops15e_member_requests.sql).
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz DEFAULT now(), last_sign_in_at timestamptz);
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, home_stream text, last_seen_at timestamptz);
ALTER TABLE public.pro_entitlements ADD COLUMN IF NOT EXISTS starts_at timestamptz, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pe_fk FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE TABLE public.pro_claims (user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, status text, facebook_name text);
CREATE TABLE public.member_signal_checks (user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, day_et date, used int);
CREATE TABLE public.member_signup_source (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, source_tag text);
CREATE TABLE public.orders (id uuid DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE);
CREATE TABLE public.member_plays (user_id uuid, digits text);
CREATE TABLE public.member_play_prefs (user_id uuid PRIMARY KEY, share_plays boolean);
CREATE TABLE public.web_leads (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text, source_page text, source_tag text, created_at timestamptz DEFAULT now(), unsubscribed_at timestamptz);
CREATE FUNCTION public.web_lead_unsubscribe(p_id bigint) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; BEGIN UPDATE web_leads SET unsubscribed_at = coalesce(unsubscribed_at, now()) WHERE id = p_id; GET DIAGNOSTICS n = row_count; RETURN CASE WHEN n = 1 THEN 'done' ELSE 'none' END; END $$;
CREATE FUNCTION public.web_lead_delete(p_id bigint) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; BEGIN DELETE FROM web_leads WHERE id = p_id; GET DIAGNOSTICS n = row_count; RETURN CASE WHEN n = 1 THEN 'done' ELSE 'none' END; END $$;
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
