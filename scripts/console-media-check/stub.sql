CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA storage; CREATE TABLE storage.objects (bucket_id text, name text);
CREATE TABLE public.marketing_reels (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reel_date date, kind text, video_path text, duration_s numeric, caption text, caption_pro text, caption_meta jsonb, status text DEFAULT 'ready' CHECK (status IN ('ready', 'posted', 'archived')), posted_at timestamptz, target_name text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.operator_log (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz DEFAULT now(), operator_id uuid NOT NULL, action text NOT NULL, target text, reason text, meta jsonb NOT NULL DEFAULT '{}');
CREATE FUNCTION public.console_require_operator(u uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF u IS DISTINCT FROM '00000000-0000-0000-0000-000000000001'::uuid THEN RAISE EXCEPTION 'not the operator'; END IF; END $$;
