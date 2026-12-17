-- Stand-ins for PRO-WEEK-1's local check ONLY (scripts/sqlcheck/run.sh, throwaway Postgres). pro_entitlements and is_pro are the
-- live shapes (read 2026-12-17); the rest is the least member_access needs.
DROP FUNCTION public.is_pro(uuid);
DROP TABLE public.pro_entitlements;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE TABLE public.pro_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL, starts_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')), order_id uuid, note text,
  created_at timestamptz NOT NULL DEFAULT now(), created_by text NOT NULL, confirmed_at timestamptz, roster_id uuid,
  CONSTRAINT pro_entitlements_source_check CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview')),
  CONSTRAINT pro_entitlements_window CHECK (expires_at IS NULL OR expires_at > starts_at),
  CONSTRAINT pro_entitlements_open_end_facebook_only CHECK (expires_at IS NOT NULL OR source = 'facebook'));
CREATE FUNCTION public.is_pro(p_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user AND a.kind = 'operator')
      THEN EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.source = 'operator_preview' AND e.status = 'active' AND e.expires_at > now())
    ELSE EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.source <> 'operator_preview' AND e.status = 'active'
                   AND (e.expires_at IS NULL OR e.expires_at > now())) END $$;
CREATE FUNCTION public.is_pro() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.is_pro(auth.uid()) $$;
CREATE FUNCTION public.member_seen() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.member_roster_pro() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.member_history_from() RETURNS date LANGUAGE sql AS $$ SELECT current_date - 30 $$;
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, created_at timestamptz DEFAULT now());
CREATE TABLE public.member_signal_checks (user_id uuid, day_et date, used int);
GRANT EXECUTE ON FUNCTION public.is_pro(uuid), public.is_pro(), public.member_seen(), public.member_roster_pro(), public.member_history_from() TO authenticated;
GRANT SELECT ON public.histories, public.adaptive_tracking, public.member_signal_checks TO authenticated;
