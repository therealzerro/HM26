-- REEL-MIDDAY-1: the live tables the migration reads, as small as they can be. Invented rows.
CREATE TABLE IF NOT EXISTS public.adaptive_tracking (slate_date date, scope text, mode text DEFAULT 'balanced', rank int, posted_order text, combo_set text, result_at timestamptz, hit_box boolean, hit_straight boolean, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.draw_cutoffs (stream text, cutoff_et time);
CREATE TABLE IF NOT EXISTS public.slate_snapshots (scope text, slate_date date, mode text DEFAULT 'balanced', deleted_at timestamptz);
CREATE TABLE IF NOT EXISTS public.fake_late (scope text, after_draw boolean, late_draws text[], no_marks boolean);
CREATE OR REPLACE FUNCTION public.board_after_draw(p_from date, p_to date) RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz, after_draw boolean, late_draws text[], no_marks boolean)
LANGUAGE sql STABLE AS $$ SELECT p_from, l.scope, now(), l.after_draw, l.late_draws, l.no_marks FROM public.fake_late l $$;
