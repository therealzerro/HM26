-- THROWAWAY local Postgres only. The least of the live database that member_tracked_list reads.
CREATE TABLE public.member_tracked (id uuid DEFAULT gen_random_uuid(), user_id uuid, digits text, jurisdiction text, mode text, states text[] DEFAULT '{}', created_at timestamptz);
CREATE TABLE public.people (id uuid, pro boolean, used text[]);
CREATE OR REPLACE FUNCTION public.is_pro(p_user uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT p.pro FROM public.people p WHERE p.id = p_user $$;
CREATE FUNCTION public.member_states_used(u uuid) RETURNS text[] LANGUAGE sql STABLE AS $$ SELECT p.used FROM public.people p WHERE p.id = u $$;
CREATE FUNCTION public.member_ladder() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT '{"tracked_free":3}'::jsonb $$;
