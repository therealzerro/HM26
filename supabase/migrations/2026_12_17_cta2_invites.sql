-- CTA-2 item 9 (Ledger 12/16 11:13 PM): MEMBER INVITES. DRAFT: not applied; the operator applies it.
-- Needs 2026_12_17_cta2_ladder.sql first (it replaces member_personal_counts again, from that file's version).
--
-- A member has one invite link: the web app's sign-in page with ?src=inv_<code>. A NEW account made through it carries the tag
-- (member_signup_source, filled by the trigger of 2026-12-15 at the moment the account is made, so an existing account can
-- never be "invited"). When that friend has opened the app signed in on 3 separate days (Eastern), both get one free Pro month.
-- Never tied to plays or matches: nothing here reads either.
--
--   member_invites       one code per member.
--   member_visit_days    the days an INVITED friend opened the app, until the third. Nobody else's days are kept.
--   member_free_months   one row per person per finished invite. entitlement_id is null while it waits: a Facebook subscriber's Pro has
--                        no end, so their month starts after that ends.
-- A month = 30 days, from the later of now and the end of the Pro time they already hold (months add up, they do not overlap).
-- LEDGER CHECK: at most 12 free months to one member in 365 days; a friend past that still gets theirs.
-- Operator and test accounts neither give nor get one.

ALTER TABLE public.pro_entitlements DROP CONSTRAINT IF EXISTS pro_entitlements_source_check;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pro_entitlements_source_check
  CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview', 'pass', 'trial', 'invite'));

CREATE TABLE IF NOT EXISTS public.member_invites (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code       text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]{8}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.member_visit_days (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_et  date NOT NULL,
  PRIMARY KEY (user_id, day_et)
);
CREATE TABLE IF NOT EXISTS public.member_free_months (
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  made_at        timestamptz NOT NULL DEFAULT now(),
  entitlement_id uuid REFERENCES public.pro_entitlements(id) ON DELETE SET NULL,
  given_at       timestamptz,
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  UNIQUE (user_id, friend_id)
);
ALTER TABLE public.member_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_visit_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_free_months ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_invites, public.member_visit_days, public.member_free_months FROM PUBLIC, anon, authenticated;

-- Starts every month that waits for this member, unless their Pro has no end. True when one started.
CREATE OR REPLACE FUNCTION public.member_free_months_start(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE r record; v_from timestamptz; v_id uuid; v_any boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('free_months:' || p_user::text));
  FOR r IN SELECT m.id FROM public.member_free_months m WHERE m.user_id = p_user AND m.given_at IS NULL ORDER BY m.made_at, m.id LOOP
    IF EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.status = 'active' AND e.expires_at IS NULL) THEN RETURN v_any; END IF;
    SELECT greatest(now(), coalesce(max(e.expires_at), now())) INTO v_from FROM public.pro_entitlements e
     WHERE e.user_id = p_user AND e.status = 'active' AND e.source <> 'operator_preview';
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (p_user, 'invite', v_from, v_from + interval '30 days', 'active', 'Free month (invite)', 'invite') RETURNING id INTO v_id;
    UPDATE public.member_free_months SET entitlement_id = v_id, given_at = now() WHERE id = r.id;
    v_any := true;
  END LOOP;
  RETURN v_any;
END $f$;

-- Called once when the app opens. Counts an invited friend's day, and on the third gives both their month. Never raises.
CREATE OR REPLACE FUNCTION public.member_invite_day() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_tag text; v_by uuid; v_n int; v_started boolean := false;
BEGIN
  IF me IS NULL THEN RETURN NULL; END IF;
  BEGIN
    IF EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = me) THEN RETURN jsonb_build_object('started', false); END IF;
    SELECT s.source_tag INTO v_tag FROM public.member_signup_source s WHERE s.user_id = me;
    IF v_tag ~ '^inv_[a-z0-9]{8}$' AND NOT EXISTS (SELECT 1 FROM public.member_free_months m WHERE m.user_id = me AND m.friend_id = me) THEN
      SELECT i.user_id INTO v_by FROM public.member_invites i WHERE i.code = substr(v_tag, 5);
      IF v_by IS NOT NULL AND v_by <> me AND NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = v_by) THEN
        INSERT INTO public.member_visit_days VALUES (me, (now() AT TIME ZONE 'America/New_York')::date) ON CONFLICT DO NOTHING;
        SELECT count(*) INTO v_n FROM public.member_visit_days d WHERE d.user_id = me;
        IF v_n >= 3 THEN
          PERFORM pg_advisory_xact_lock(hashtext('invite:' || v_by::text));
          INSERT INTO public.member_free_months (user_id, friend_id) VALUES (me, me) ON CONFLICT DO NOTHING;
          IF FOUND AND (SELECT count(*) FROM public.member_free_months m WHERE m.user_id = v_by AND m.friend_id IS DISTINCT FROM v_by AND m.made_at > now() - interval '365 days') < 12 THEN
            INSERT INTO public.member_free_months (user_id, friend_id) VALUES (v_by, me) ON CONFLICT DO NOTHING;
            PERFORM public.member_free_months_start(v_by);
          END IF;
          DELETE FROM public.member_visit_days d WHERE d.user_id = me;   -- counted: the days are not kept
        END IF;
      END IF;
    END IF;
    v_started := public.member_free_months_start(me);
  EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('started', false);
  END;
  RETURN jsonb_build_object('started', v_started);
END $f$;

-- The member's own invite: their code (made on first ask) and their counts. No friend is named.
CREATE OR REPLACE FUNCTION public.member_invite() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); v_code text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  SELECT i.code INTO v_code FROM public.member_invites i WHERE i.user_id = me;
  WHILE v_code IS NULL LOOP
    INSERT INTO public.member_invites (user_id, code) VALUES (me, substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) ON CONFLICT DO NOTHING;
    SELECT i.code INTO v_code FROM public.member_invites i WHERE i.user_id = me;
  END LOOP;
  RETURN jsonb_build_object('tag', 'inv_' || v_code,
    'joined', (SELECT count(*) FROM public.member_signup_source s JOIN auth.users u ON u.id = s.user_id WHERE s.source_tag = 'inv_' || v_code AND u.email_confirmed_at IS NOT NULL),
    'months', (SELECT count(*) FROM public.member_free_months m WHERE m.user_id = me AND m.friend_id IS DISTINCT FROM me),
    'waiting', (SELECT count(*) FROM public.member_free_months m WHERE m.user_id = me AND m.given_at IS NULL));
END $f$;

-- The console. Counts only.
CREATE OR REPLACE FUNCTION public.console_invites(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'links', (SELECT count(*) FROM public.member_invites i WHERE NOT public.is_internal_account(i.user_id)),
    'joined', (SELECT count(*) FROM public.member_signup_source s JOIN auth.users u ON u.id = s.user_id JOIN public.member_invites i ON s.source_tag = 'inv_' || i.code
               WHERE u.email_confirmed_at IS NOT NULL AND NOT public.is_internal_account(s.user_id) AND NOT public.is_internal_account(i.user_id)),
    'finished', (SELECT count(*) FROM public.member_free_months m WHERE m.user_id = m.friend_id),
    'months', (SELECT count(*) FROM public.member_free_months m WHERE m.given_at IS NOT NULL),
    'waiting', (SELECT count(*) FROM public.member_free_months m WHERE m.given_at IS NULL));
END $f$;

-- The console's source list reads "invite", not one line per code. The same function as in 2026_12_16_ops13b, one word changed.
CREATE OR REPLACE FUNCTION public.console_member_rows()
RETURNS TABLE (user_id uuid, email text, joined timestamptz, seen timestamptz, stream text, tag text, pro boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT u.id, u.email::text, u.created_at, greatest(p.last_seen_at, u.last_sign_in_at), p.home_stream,
         CASE WHEN s.source_tag ~ '^inv_[a-z0-9]{8}$' THEN 'invite' ELSE s.source_tag END, public.is_pro(u.id)
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id = u.id
    LEFT JOIN public.member_signup_source s ON s.user_id = u.id
   WHERE u.email_confirmed_at IS NOT NULL AND NOT public.is_internal_account(u.id);
$f$;

-- The console's member page and the delete count these tables too (the rows go with the account, by cascade).
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out jsonb := '{}'::jsonb; v_n bigint; v_email text; t text;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user;
  FOREACH t IN ARRAY ARRAY['profiles', 'pro_entitlements', 'pro_claims', 'member_signal_checks', 'member_signup_source', 'orders', 'member_plays', 'member_play_prefs', 'member_support', 'member_tracked',
                           'member_invites', 'member_visit_days', 'member_free_months'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN v_n := 0;
    ELSE EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; END IF;
    v_out := v_out || jsonb_build_object(t, v_n);
  END LOOP;
  IF to_regclass('public.web_leads') IS NULL THEN v_n := 0;
  ELSE EXECUTE 'SELECT count(*) FROM public.web_leads WHERE email = $1' INTO v_n USING v_email; END IF;
  RETURN v_out || jsonb_build_object('web_leads', v_n);
END $f$;

REVOKE ALL ON FUNCTION public.member_free_months_start(uuid), public.member_invite_day(), public.member_invite(), public.console_invites(uuid), public.console_member_rows(),
  public.member_personal_counts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_invite_day(), public.member_invite() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.console_invites(uuid) TO service_role;

-- CHECK AFTER APPLYING (read-only): SELECT count(*) FROM public.member_invites;  -- 0.  As anon: SELECT public.member_invite(); -- permission denied
-- ROLLBACK: console_member_rows from 2026_12_16_ops13b_console_members_list_log.sql, member_personal_counts from 2026_12_17_cta2_ladder.sql; then
--   DROP FUNCTION public.console_invites(uuid), public.member_invite(), public.member_invite_day(), public.member_free_months_start(uuid);
--   DROP TABLE public.member_free_months, public.member_visit_days, public.member_invites. Months already given stay: leave the source list as it is.
