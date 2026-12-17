-- Stand-ins for scripts/sqlcheck/batch1217.sh ONLY: what console_today reads and the other stub files do not already make.
CREATE TABLE IF NOT EXISTS public.adaptive_tracking (slate_date date, scope text, rank int, posted_order text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS public.hit_detection_runs (date date, run_at timestamptz DEFAULT now(), error_count int DEFAULT 0, errors text[] DEFAULT '{}');
CREATE TABLE IF NOT EXISTS public.pro_claims (user_id uuid, status text);
