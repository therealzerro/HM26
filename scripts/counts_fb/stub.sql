-- COUNTS-FB-1: the few tables console_people reads, invented, in a throwaway database. Nothing live.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, email_confirmed_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz DEFAULT now() - interval '20 days', banned_until timestamptz);
CREATE TABLE public.profiles (user_id uuid, home_stream text);
CREATE TABLE public.member_signup_source (user_id uuid, source_tag text);
CREATE TABLE public.pro_subscribers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE, facebook_name text, status text, date_subscribed date);
CREATE TABLE public.pro_entitlements (user_id uuid, source text, expires_at timestamptz, status text, roster_id uuid);
CREATE TABLE public.pro_roster_imports (imported_at timestamptz);
CREATE TABLE public.list_mail_sends (mail_id text, trigger text, status text, at timestamptz);
CREATE FUNCTION public.member_pro_source(u uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT source FROM public.pro_entitlements WHERE user_id = u AND status = 'active' LIMIT 1 $$;
CREATE FUNCTION public.is_internal_account(u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM auth.users x WHERE x.id = u AND x.email = 'test@x.com') $$;
CREATE FUNCTION public.console_require_operator(u uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF u IS NULL THEN RAISE EXCEPTION 'not the operator'; END IF; END $$;
