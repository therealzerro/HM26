-- OPS-15 E (Ledger 12/16 9:53 AM, Part 3 E): MEMBER REQUESTS. DRAFT: not applied; the operator applies it.
--
--   E3 console_member_page     one member: tier, source, state, first and last seen, Pro history, and what is stored for them.
--   E1 console_member_delete   removes the account and its personal rows; keeps counts (a tally row with no id, email or name).
--   E2 console_list_find / console_list_remove   one list address: mark unsubscribed, or delete it.
-- Every change: operator only (fresh second factor in console-pro), a reason, an operator_log row, one transaction.
-- operator_log never holds an email: the account's 8-character tag or the list row's number only.
--
-- "Personal rows" of a member (E1 removes all of them):
--   auth.users (the account, its sign-in identities and sessions, by the auth schema's own cascade);
--   by cascade from the account: profiles (home state), pro_entitlements (Pro history), pro_claims (incl. the Facebook name),
--     member_signal_checks, member_signup_source, orders and order_events, internal_accounts,
--     member_support (PROFILE-1, its own migration; counted below once that migration replaces member_personal_counts),
--     member_tracked (CTA-2, 2026_12_17_cta2_ladder.sql; the same),
--     member_invites, member_visit_days, member_free_months (CTA-2, 2026_12_17_cta2_invites.sql; the same);
--     member_mail_optins (OPEN-TIMES-1 section 4, 2026_12_19_p1_mail.sql): which member email this account turned on, and when; it goes with the account;
--     member_roster_pin (CONSOLE-2, 2026_12_17_console2_members.sql; the same; that file also REPLACES console_member_delete below);
--     pro_gifts (GIFT-PRO-1, 2026_12_19_gift_pro.sql): the line keeps its dates, and loses the account, the note and the address hash;
--   by hand (no cascade): member_plays and member_play_prefs (the Played log), and the list address (web_leads) with
--     the account's email.
-- Kept: counts. member_deletions gets one row (when, joined month, state, source tag, whether ever Pro) so totals stay
-- right; daily counters (member_event_days, sign_in_link_hours) hold no account and are untouched; operator_log keeps the
-- 8-character tag. The Facebook roster (pro_subscribers) is the operator's own export and is not touched here.

CREATE TABLE IF NOT EXISTS public.member_deletions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deleted_at   timestamptz NOT NULL DEFAULT now(),
  joined_month date,
  home_stream  text,
  source_tag   text,
  was_pro      boolean NOT NULL DEFAULT false
);
ALTER TABLE public.member_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_deletions FROM PUBLIC, anon, authenticated;

-- What is stored for one account, counted by table (tables from drafts not yet applied count as 0).
CREATE OR REPLACE FUNCTION public.member_personal_counts(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out jsonb := '{}'::jsonb; v_n bigint; v_email text; t text;
BEGIN
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = p_user;
  FOREACH t IN ARRAY ARRAY['profiles', 'pro_entitlements', 'pro_claims', 'member_signal_checks', 'member_signup_source', 'orders', 'member_plays', 'member_play_prefs'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN v_n := 0;
    ELSE EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t) INTO v_n USING p_user; END IF;
    v_out := v_out || jsonb_build_object(t, v_n);
  END LOOP;
  IF to_regclass('public.web_leads') IS NULL THEN v_n := 0;
  ELSE EXECUTE 'SELECT count(*) FROM public.web_leads WHERE email = $1' INTO v_n USING v_email; END IF;
  RETURN v_out || jsonb_build_object('web_leads', v_n);
END $f$;

CREATE OR REPLACE FUNCTION public.console_member_page(p_operator uuid, p_q text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_list jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RETURN jsonb_build_object('found', false); END IF;
  IF to_regclass('public.web_leads') IS NOT NULL THEN
    EXECUTE $q$SELECT jsonb_build_object('id', l.id, 'joined', l.created_at, 'unsubscribed_at', l.unsubscribed_at, 'source_page', l.source_page)
                 FROM public.web_leads l, auth.users u WHERE u.id = $1 AND l.email = lower(trim(u.email))$q$ INTO v_list USING v_user;
  END IF;
  RETURN (SELECT jsonb_build_object('found', true,
    'account', upper(left(u.id::text, 8)), 'email', u.email, 'internal', public.is_internal_account(u.id),
    'tier', CASE WHEN public.is_internal_account(u.id) THEN 'internal' WHEN public.is_pro(u.id) THEN 'pro' ELSE 'free' END,
    'source', (SELECT s.source_tag FROM public.member_signup_source s WHERE s.user_id = u.id),
    'state', (SELECT p.home_stream FROM public.profiles p WHERE p.user_id = u.id),
    'first_seen', u.created_at,
    'last_seen', greatest((SELECT p.last_seen_at FROM public.profiles p WHERE p.user_id = u.id), u.last_sign_in_at),
    'pro_history', coalesce((SELECT jsonb_agg(jsonb_build_object('source', e.source, 'status', e.status, 'starts_at', e.starts_at, 'expires_at', e.expires_at,
                                                                 'created_at', e.created_at, 'note', e.note) ORDER BY e.created_at DESC)
                             FROM public.pro_entitlements e WHERE e.user_id = u.id), '[]'::jsonb),
    'list', v_list,
    'stored', public.member_personal_counts(u.id))
    FROM auth.users u WHERE u.id = v_user);
END $f$;

-- E1. p_account: the 8-character tag the page showed; the operator types it again to confirm.
CREATE OR REPLACE FUNCTION public.console_member_delete(p_operator uuid, p_q text, p_confirm text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_tag text; v_email text; v_counts jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RAISE EXCEPTION 'No single account matches that email or account id.'; END IF;
  v_tag := upper(left(v_user::text, 8));
  IF upper(trim(coalesce(p_confirm, ''))) <> v_tag THEN RAISE EXCEPTION 'Type the account id % to confirm. Nothing was deleted.', v_tag; END IF;
  IF public.is_internal_account(v_user) THEN RAISE EXCEPTION 'That is an operator or test account. It is not deleted here.'; END IF;
  SELECT lower(trim(u.email)) INTO v_email FROM auth.users u WHERE u.id = v_user FOR UPDATE;
  v_counts := public.member_personal_counts(v_user);
  INSERT INTO public.member_deletions (joined_month, home_stream, source_tag, was_pro)
    SELECT date_trunc('month', u.created_at)::date, (SELECT p.home_stream FROM public.profiles p WHERE p.user_id = u.id),
           (SELECT s.source_tag FROM public.member_signup_source s WHERE s.user_id = u.id),
           EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = u.id AND e.source <> 'operator_preview')
      FROM auth.users u WHERE u.id = v_user;
  IF to_regclass('public.member_plays') IS NOT NULL THEN EXECUTE 'DELETE FROM public.member_plays WHERE user_id = $1' USING v_user; END IF;
  IF to_regclass('public.member_play_prefs') IS NOT NULL THEN EXECUTE 'DELETE FROM public.member_play_prefs WHERE user_id = $1' USING v_user; END IF;
  IF to_regclass('public.web_leads') IS NOT NULL THEN EXECUTE 'DELETE FROM public.web_leads WHERE email = $1' USING v_email; END IF;
  DELETE FROM auth.users WHERE id = v_user;   -- the rest goes by cascade (see the list at the top)
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'member_deleted', v_tag, trim(p_reason), jsonb_build_object('removed', v_counts));
  RETURN jsonb_build_object('account', v_tag, 'removed', v_counts);
END $f$;

-- E2. One list address, found by its email; the answer carries the row number, never other rows.
CREATE OR REPLACE FUNCTION public.console_list_find(p_operator uuid, p_email text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v jsonb;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF to_regclass('public.web_leads') IS NULL THEN RETURN jsonb_build_object('found', false, 'no_list', true); END IF;
  EXECUTE $q$SELECT jsonb_build_object('found', true, 'id', l.id, 'email', l.email, 'joined', l.created_at, 'unsubscribed_at', l.unsubscribed_at,
                                       'source_page', l.source_page, 'source_tag', l.source_tag)
               FROM public.web_leads l WHERE l.email = lower(trim($1))$q$ INTO v USING coalesce(p_email, '');
  RETURN coalesce(v, jsonb_build_object('found', false));
END $f$;

CREATE OR REPLACE FUNCTION public.console_list_remove(p_operator uuid, p_id bigint, p_what text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_said text;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF p_what NOT IN ('unsubscribe', 'delete') THEN RAISE EXCEPTION 'Say unsubscribe or delete.'; END IF;
  IF to_regclass('public.web_leads') IS NULL THEN RAISE EXCEPTION 'The list is not here yet. Nothing was changed.'; END IF;
  -- the same two functions the unsubscribe link uses (MKT-110 C1)
  IF p_what = 'unsubscribe' THEN EXECUTE 'SELECT public.web_lead_unsubscribe($1)' INTO v_said USING p_id;
  ELSE EXECUTE 'SELECT public.web_lead_delete($1)' INTO v_said USING p_id; END IF;
  IF v_said <> 'done' THEN RAISE EXCEPTION 'That address is not on the list. Nothing was changed.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, CASE WHEN p_what = 'unsubscribe' THEN 'list_unsubscribed' ELSE 'list_deleted' END, 'list #' || p_id, trim(p_reason), '{}'::jsonb);
  RETURN jsonb_build_object('done', p_what, 'id', p_id);
END $f$;

REVOKE ALL ON FUNCTION public.member_personal_counts(uuid), public.console_member_page(uuid, text), public.console_member_delete(uuid, text, text, text),
  public.console_list_find(uuid, text), public.console_list_remove(uuid, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_member_page(uuid, text), public.console_member_delete(uuid, text, text, text),
  public.console_list_find(uuid, text), public.console_list_remove(uuid, bigint, text, text) TO service_role;

-- ROLLBACK: DROP FUNCTION public.console_list_remove(uuid, bigint, text, text), public.console_list_find(uuid, text),
--   public.console_member_delete(uuid, text, text, text), public.console_member_page(uuid, text), public.member_personal_counts(uuid);
--   DROP TABLE public.member_deletions;   (a deleted account cannot be brought back)
