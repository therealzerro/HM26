ALTER TABLE auth.users ADD COLUMN last_sign_in_at timestamptz, ADD COLUMN created_at timestamptz DEFAULT now(), ADD COLUMN confirmation_sent_at timestamptz, ADD COLUMN recovery_sent_at timestamptz, ADD COLUMN deleted_at timestamptz;
CREATE TABLE public.pro_subscribers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL, facebook_name text, status text NOT NULL DEFAULT 'active', created_at timestamptz DEFAULT now());
CREATE FUNCTION public.member_week_used(u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM auth.users x WHERE x.id = u AND x.email = 'used@x.com') $$;
CREATE OR REPLACE FUNCTION public.is_internal_account(u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM auth.users x WHERE x.id = u AND x.email = 'test@x.com') $$;
ALTER TABLE public.pro_entitlements ADD COLUMN roster_id uuid;
CREATE TABLE public.member_roster_pin (user_id uuid PRIMARY KEY, roster_id uuid NOT NULL);
