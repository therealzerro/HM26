-- Stand-ins for what is live besides the mail files. board_opens_at reads a setting, so both sides of 8:30 can be tried at any hour.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION public.is_pro() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.is_pro(auth.uid()) $$;
CREATE OR REPLACE FUNCTION public.workflow_open() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.wf', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT now() + coalesce(nullif(current_setting('t.open', true), ''), '-1 hour')::interval + CASE p_tier WHEN 'free' THEN interval '1 hour' ELSE interval '0' END $$;
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $f$
DECLARE v_out jsonb := '{}'; v_n bigint; t text; BEGIN FOREACH t IN ARRAY ARRAY['member_roster_pin'] LOOP EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; v_out := v_out || jsonb_build_object(t, v_n); END LOOP; RETURN v_out; END $f$;
