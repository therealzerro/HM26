-- Stand-ins for live tables console_today reads, for scripts/sqlcheck/run.sh ONLY (throwaway local Postgres).
CREATE TABLE IF NOT EXISTS auth.users (id uuid, email text, last_sign_in_at timestamptz);
CREATE TABLE public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, created_at timestamptz DEFAULT now());
CREATE TABLE public.hit_detection_runs (date date, run_at timestamptz DEFAULT now(), error_count int DEFAULT 0, errors text[] DEFAULT '{}');
CREATE TABLE public.pro_claims (user_id uuid, status text);
