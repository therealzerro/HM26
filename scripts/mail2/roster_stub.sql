ALTER TABLE auth.users ADD COLUMN last_sign_in_at timestamptz;
CREATE TABLE public.pro_subscribers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL, facebook_name text, status text NOT NULL DEFAULT 'active', created_at timestamptz DEFAULT now());
