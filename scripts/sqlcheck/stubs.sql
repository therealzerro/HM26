-- Stand-ins for the live schema, for scripts/sqlcheck/run.sh ONLY. A throwaway local Postgres; never run on live.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE ROLE site_build;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE TABLE public.histories (date_et date, jurisdiction text, session text, result_digits text, comboset_sorted text, created_at timestamptz DEFAULT now());
CREATE TABLE public.internal_accounts (user_id uuid, kind text);
CREATE TABLE public.pro_entitlements (user_id uuid, source text, status text, expires_at timestamptz);
CREATE FUNCTION public.is_pro(p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.status = 'active') $$;
CREATE FUNCTION public.is_internal_account(p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user) $$;
CREATE TABLE public.operator_log (id bigint GENERATED ALWAYS AS IDENTITY, at timestamptz DEFAULT now(), operator_id uuid, action text, target text, reason text, meta jsonb DEFAULT '{}');
CREATE FUNCTION public.console_require_operator(p_operator uuid) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN IF NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_operator AND a.kind = 'operator') THEN RAISE EXCEPTION 'closed' USING ERRCODE = '42501'; END IF; END $f$;
