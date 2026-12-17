-- PROFILE-1 (Ledger 12/17 2:35 AM ET): Contact support from the Profile tab. DRAFT: waits for the operator's word.
--
-- LEDGER CHECK: the order says "the same table as the existing requests". No member-written requests table exists (the console's
-- Member requests tab is the operator's own tools, OPS-15 E; Pro claims are their own queue), so this is a new one, kind 'support'.
-- "Change email" is a request through it (topic 'email_change'): the Facebook roster turns Pro on by email, so the email is
-- changed by the operator, by hand, after he checks the roster (ruled fallback in the order).
--
-- member_support        one row per message. Closed to every browser role; the member writes only through member_support_send.
-- member_support_send   signed in only; 5 a day per account (Eastern day); the account's email is read from the account, never typed.
-- console_support_list / console_support_done   the console's inbox (operator only, through console-pro).

CREATE TABLE IF NOT EXISTS public.member_support (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind        text NOT NULL DEFAULT 'support' CHECK (kind = 'support'),
  topic       text NOT NULL CHECK (topic IN ('signin', 'pro', 'results', 'other', 'email_change')),
  body        text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  email       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  done_at     timestamptz
);
CREATE INDEX IF NOT EXISTS member_support_user_day ON public.member_support (user_id, created_at);
ALTER TABLE public.member_support ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.member_support FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_support_send(p_topic text, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_email text; v_n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF p_topic IS NULL OR p_topic NOT IN ('signin', 'pro', 'results', 'other', 'email_change') THEN RAISE EXCEPTION 'Pick a topic.'; END IF;
  IF char_length(btrim(coalesce(p_body, ''))) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Write a message of up to 1,000 characters.'; END IF;
  SELECT count(*) INTO v_n FROM public.member_support s
   WHERE s.user_id = me AND (s.created_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date;
  IF v_n >= 5 THEN RETURN jsonb_build_object('ok', false, 'limit', true); END IF;
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = me;
  INSERT INTO public.member_support (user_id, topic, body, email) VALUES (me, p_topic, btrim(p_body), coalesce(v_email, ''));
  RETURN jsonb_build_object('ok', true, 'email', v_email);
END $f$;
REVOKE ALL ON FUNCTION public.member_support_send(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_support_send(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.console_support_list(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.open DESC, x.created_at DESC) FROM (
    SELECT s.id, s.created_at, s.topic, s.body, s.email, upper(left(s.user_id::text, 8)) AS account, s.status, s.done_at, (s.status = 'open') AS open
      FROM public.member_support s ORDER BY (s.status = 'open') DESC, s.created_at DESC LIMIT 100) x), '[]'::jsonb);
END $f$;

CREATE OR REPLACE FUNCTION public.console_support_done(p_operator uuid, p_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  UPDATE public.member_support SET status = 'done', done_at = now() WHERE id = p_id AND status = 'open';
  IF NOT FOUND THEN RAISE EXCEPTION 'That message is not open. Nothing was changed.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'support_done', 'message #' || p_id, 'answered', '{}'::jsonb);
  RETURN jsonb_build_object('done', p_id);
END $f$;

REVOKE ALL ON FUNCTION public.console_support_list(uuid), public.console_support_done(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_support_list(uuid), public.console_support_done(uuid, bigint) TO service_role;

-- The console's member page (OPS-15 E3) counts these messages too: the same function, with member_support in its list.
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out jsonb := '{}'::jsonb; v_n bigint; v_email text; t text;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user;
  FOREACH t IN ARRAY ARRAY['profiles', 'pro_entitlements', 'pro_claims', 'member_signal_checks', 'member_signup_source', 'orders', 'member_plays', 'member_play_prefs', 'member_support'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN v_n := 0;
    ELSE EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; END IF;
    v_out := v_out || jsonb_build_object(t, v_n);
  END LOOP;
  IF to_regclass('public.web_leads') IS NULL THEN v_n := 0;
  ELSE EXECUTE 'SELECT count(*) FROM public.web_leads WHERE email = $1' INTO v_n USING v_email; END IF;
  RETURN v_out || jsonb_build_object('web_leads', v_n);
END $f$;

-- Rollback (member_personal_counts: re-run its CREATE from 2026_12_17_ops15e_member_requests.sql): DROP FUNCTION public.console_support_done(uuid, bigint), public.console_support_list(uuid), public.member_support_send(text, text);
--           DROP TABLE public.member_support;
