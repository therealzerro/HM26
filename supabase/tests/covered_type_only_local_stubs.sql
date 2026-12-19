-- THROWAWAY local Postgres only (scripts/sqlcheck/covered_type_only.sh): what member_matches reads, with made-up answers.
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, combo_set text, created_at timestamptz DEFAULT now());
CREATE TABLE public.t_released (scope text PRIMARY KEY); CREATE TABLE public.t_nomarks (scope text PRIMARY KEY); CREATE TABLE public.t_pro (user_id uuid PRIMARY KEY);
CREATE FUNCTION public.member_history_from() RETURNS date LANGUAGE sql STABLE AS $$ SELECT current_date - 45 $$;
CREATE FUNCTION public.member_board_visible(p_date date, p_scope text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (EXISTS (SELECT 1 FROM public.t_pro p WHERE p.user_id = auth.uid()) OR EXISTS (SELECT 1 FROM public.t_released r WHERE r.scope = p_scope)) $$;
CREATE FUNCTION public.member_boards(p_from date, p_to date) RETURNS TABLE (slate_date date, scope text, rank integer, posted_order text, combo_set text, board_set_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.slate_date, a.scope, a.rank, a.posted_order, a.combo_set, a.created_at FROM public.adaptive_tracking a WHERE a.slate_date BETWEEN p_from AND p_to AND public.member_board_visible(a.slate_date, a.scope) $$;
CREATE FUNCTION public.board_after_draw(a date, b date) RETURNS TABLE (slate_date date, scope text, no_marks boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT a, n.scope, true FROM public.t_nomarks n $$;
-- live grants: signed-in members only
CREATE FUNCTION public.member_matches(p_from date, p_to date) RETURNS TABLE(slate_date date, scope text, rank integer, posted_order text, jurisdiction text, session text, result_digits text, match_type text) LANGUAGE sql STABLE AS $$ SELECT NULL::date, NULL, NULL::int, NULL, NULL, NULL, NULL, NULL WHERE false $$;
REVOKE ALL ON FUNCTION public.member_matches(date, date) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.member_matches(date, date) TO authenticated, service_role;
