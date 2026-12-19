-- BEST-BOARD-1, THROWAWAY local Postgres only: the two tables and two functions the view reads, with made-up rows.
CREATE TABLE IF NOT EXISTS public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, combo_set text, energy_score numeric, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.histories (date_et date, jurisdiction text, session text, result_digits text, comboset_sorted text);
CREATE TABLE public.t_released (scope text PRIMARY KEY); CREATE TABLE public.t_late (scope text, after_draw boolean, late_draws text[], no_marks boolean);
CREATE FUNCTION public.site_board_released(d date, s text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.t_released r WHERE r.scope = s) $$;
CREATE FUNCTION public.board_after_draw(a date, b date) RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_draw boolean, late_draws text[], no_marks boolean) LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT a, l.scope, now(), l.after_draw, l.late_draws, l.no_marks FROM public.t_late l $$;
REVOKE ALL ON FUNCTION public.site_board_released(date, text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.site_board_released(date, text), public.board_after_draw(date, date) TO site_build;
GRANT USAGE ON SCHEMA public TO site_build;
