-- GIFT-PRO-1 (Ledger, issue #3; RUN-ALL-1 batch 3): the operator gives 7, 30, 60 or 90 days of Pro by a link that works once.
-- DRAFT: not applied; applying it is the operator's own word. Needs the files of 2026-12-17 and 2026-12-18 (all live): cta2_invites, console2_members,
-- console2b, pro_week_1, counts_fb, roster_mail, mail_switches. Then the functions console-pro, list-mail and lead-unsubscribe, then the web app, then the console.
--
--   pro_gifts              one row per link. It holds a one-way hash of the link's token and, when the gift is for one address, a one-way hash of that
--                          address. Neither the token nor the address is here. `note` is the operator's own and no member function reads it.
--   member_gift_claim      the signed-in member opens the link. One use: the row is locked while it is read.
--   console_gifts, _make, _cancel, _end     the card in the console.
--   gift_mail_claim        asked before email G1 goes out: the switch, the stops, the 200 a day, two a day to one address, once per gift.
--
-- WHEN THE DAYS START. The same rule as an invite month, by the same function (member_free_months_start), under the same lock: from the later of now and the
-- end of the Pro the account holds. A Pro with no end (Facebook) is left as it is: the gift is the member's at once and waits (user_id set, started_at null).
-- When that Pro is given an end, the next opening of the app starts the waiting days from that end, or from that moment if it has passed. No day is lost.
-- END EARLY closes the gift now; Pro days stacked after it move up to close the gap, at their full length. Nobody loses days that came from elsewhere.

CREATE TABLE IF NOT EXISTS public.pro_gifts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash     text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  days           int  NOT NULL CHECK (days IN (7, 30, 60, 90)),
  email_hash     text CHECK (email_hash ~ '^[0-9a-f]{64}$'),
  note           text CHECK (length(note) <= 200),
  made_at        timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL DEFAULT now() + interval '14 days',
  made_by        uuid NOT NULL,
  cancelled_at   timestamptz,
  claimed_at     timestamptz,
  user_id        uuid REFERENCES auth.users (id) ON DELETE SET NULL,                 -- who claimed it
  started_at     timestamptz,                                                        -- null on a claimed gift = waiting for a Pro with no end
  entitlement_id uuid REFERENCES public.pro_entitlements (id) ON DELETE SET NULL,
  ended_at       timestamptz,                                                        -- ended early by the operator
  send_id        bigint REFERENCES public.list_mail_sends (id) ON DELETE SET NULL    -- its G1 email
);
CREATE INDEX IF NOT EXISTS pro_gifts_user ON public.pro_gifts (user_id) WHERE user_id IS NOT NULL;
ALTER TABLE public.pro_gifts ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.pro_gifts FROM PUBLIC, anon, authenticated;
-- A deleted account leaves a claimed line with its dates only: the note may name the person and the hash was made from their address.
CREATE OR REPLACE FUNCTION public.pro_gifts_forget() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $f$ BEGIN NEW.note := NULL; NEW.email_hash := NULL; RETURN NEW; END $f$;
REVOKE ALL ON FUNCTION public.pro_gifts_forget() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS pro_gifts_forget ON public.pro_gifts;
CREATE TRIGGER pro_gifts_forget BEFORE UPDATE OF user_id ON public.pro_gifts FOR EACH ROW WHEN (OLD.user_id IS NOT NULL AND NEW.user_id IS NULL) EXECUTE FUNCTION public.pro_gifts_forget();

ALTER TABLE public.pro_entitlements DROP CONSTRAINT IF EXISTS pro_entitlements_source_check;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pro_entitlements_source_check
  CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview', 'pass', 'trial', 'invite', 'gift'));

-- Starts what waits for this member, invite months and gifts alike, in the order they were earned or claimed, unless their Pro has no end. True when one started.
CREATE OR REPLACE FUNCTION public.member_free_months_start(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE r record; v_from timestamptz; v_id uuid; v_any boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('free_months:' || p_user::text));
  -- A gift made for one address is this account's as soon as it is signed in, on any browser, with no second tap (Ledger 12/19 5:55 AM). Only for the
  -- signed-in member themselves: this also runs for a friend who invited them and is not here.
  IF p_user = auth.uid() THEN
    UPDATE public.pro_gifts g SET user_id = p_user, claimed_at = now() WHERE g.claimed_at IS NULL AND g.cancelled_at IS NULL AND g.expires_at > now()
       AND g.email_hash = (SELECT public.address_hash(u.email::text) FROM auth.users u WHERE u.id = p_user AND u.email_confirmed_at IS NOT NULL);
  END IF;
  FOR r IN SELECT m.id, m.made_at AS at, false AS gift, 30 AS days FROM public.member_free_months m WHERE m.user_id = p_user AND m.given_at IS NULL
           UNION ALL SELECT g.id, g.claimed_at, true, g.days FROM public.pro_gifts g WHERE g.user_id = p_user AND g.claimed_at IS NOT NULL AND g.started_at IS NULL AND g.ended_at IS NULL
           ORDER BY 2, 1 LOOP
    IF EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.status = 'active' AND e.expires_at IS NULL) THEN RETURN v_any; END IF;
    SELECT greatest(now(), coalesce(max(e.expires_at), now())) INTO v_from FROM public.pro_entitlements e
     WHERE e.user_id = p_user AND e.status = 'active' AND e.source <> 'operator_preview';
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
      VALUES (p_user, CASE WHEN r.gift THEN 'gift' ELSE 'invite' END, v_from, v_from + make_interval(days => r.days), 'active',
              CASE WHEN r.gift THEN 'Gift of ' || r.days || ' days' ELSE 'Free month (invite)' END, CASE WHEN r.gift THEN 'gift' ELSE 'invite' END) RETURNING id INTO v_id;
    IF r.gift THEN UPDATE public.pro_gifts SET entitlement_id = v_id, started_at = now() WHERE id = r.id;
    ELSE UPDATE public.member_free_months SET entitlement_id = v_id, given_at = now() WHERE id = r.id; END IF;
    v_any := true;
  END LOOP;
  RETURN v_any;
END $f$;

-- The signed-in member opens a gift link. It never raises for a bad link, so no token can reach an error log.
-- state: on (with the end, and `added` when the days follow Pro they already had) | waits (kept until a Pro with no end ends) | other (made for another address)
--        | used | cancelled | expired | bad. The same account opening its own link again gets the same answer as the first time.
CREATE OR REPLACE FUNCTION public.member_gift_claim(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE me uuid := auth.uid(); g public.pro_gifts; e record;
BEGIN
  IF me IS NULL THEN RETURN NULL; END IF;
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{43}$' THEN RETURN jsonb_build_object('state', 'bad'); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('free_months:' || me::text));   -- the same order of locks as member_free_months_start
  SELECT * INTO g FROM public.pro_gifts x WHERE x.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') FOR UPDATE;
  IF g.id IS NULL THEN RETURN jsonb_build_object('state', 'bad'); END IF;
  IF g.claimed_at IS NULL THEN
    IF g.cancelled_at IS NOT NULL THEN RETURN jsonb_build_object('state', 'cancelled'); END IF;
    IF g.expires_at <= now() THEN RETURN jsonb_build_object('state', 'expired'); END IF;
    IF g.email_hash IS NOT NULL AND g.email_hash IS DISTINCT FROM (SELECT public.address_hash(u.email::text) FROM auth.users u WHERE u.id = me AND u.email_confirmed_at IS NOT NULL) THEN
      RETURN jsonb_build_object('state', 'other'); END IF;
    UPDATE public.pro_gifts SET user_id = me, claimed_at = now() WHERE id = g.id;
    PERFORM public.member_free_months_start(me);
    SELECT * INTO g FROM public.pro_gifts x WHERE x.id = g.id;
  ELSIF g.user_id IS DISTINCT FROM me OR g.ended_at IS NOT NULL THEN RETURN jsonb_build_object('state', 'used');
  END IF;
  IF g.started_at IS NULL THEN RETURN jsonb_build_object('state', 'waits', 'days', g.days); END IF;
  SELECT x.starts_at, x.expires_at, x.status INTO e FROM public.pro_entitlements x WHERE x.id = g.entitlement_id;
  IF e.expires_at IS NULL OR e.expires_at <= now() OR e.status <> 'active' THEN RETURN jsonb_build_object('state', 'used'); END IF;
  RETURN jsonb_build_object('state', 'on', 'days', g.days, 'ends', e.expires_at, 'added', e.starts_at > g.claimed_at);
END $f$;

-- ── The console ─────────────────────────────────────────────────────────────
-- p_hash: console-pro makes the token and sends only its hash here. p_email is hashed at once and not kept.
CREATE OR REPLACE FUNCTION public.console_gift_make(p_operator uuid, p_hash text, p_days int, p_email text, p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_email text := lower(trim(coalesce(p_email, ''))); v_note text := nullif(trim(coalesce(p_note, '')), ''); v_hash text; g public.pro_gifts;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF p_days IS NULL OR p_days NOT IN (7, 30, 60, 90) THEN RAISE EXCEPTION 'Choose 7, 30, 60 or 90 days.'; END IF;
  IF v_email <> '' AND (length(v_email) > 254 OR v_email !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$') THEN RAISE EXCEPTION 'Type one full email address, or leave it empty.'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note under 200 characters.'; END IF;
  IF v_email <> '' THEN v_hash := public.address_hash(v_email); IF v_hash IS NULL THEN RAISE EXCEPTION 'The address could not be kept. No link was made.'; END IF; END IF;
  INSERT INTO public.pro_gifts (token_hash, days, email_hash, note, made_by) VALUES (p_hash, p_days, v_hash, v_note, p_operator) RETURNING * INTO g;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'gift_made', g.id::text, p_days || ' days', jsonb_build_object('days', p_days, 'one_address', v_hash IS NOT NULL));
  RETURN jsonb_build_object('id', g.id, 'days', g.days, 'expires_at', g.expires_at);
END $f$;

CREATE OR REPLACE FUNCTION public.console_gifts(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'days', g.days, 'note', g.note, 'made_at', g.made_at, 'expires_at', g.expires_at, 'one_address', g.email_hash IS NOT NULL,
      'state', CASE WHEN g.claimed_at IS NOT NULL THEN 'claimed' WHEN g.cancelled_at IS NOT NULL THEN 'cancelled' WHEN g.expires_at <= now() THEN 'expired' ELSE 'waiting' END,
      'account', upper(left(g.user_id::text, 8)), 'email', u.email, 'claimed_at', g.claimed_at,
      'starts', e.starts_at, 'ends', e.expires_at,
      'days_left', CASE WHEN g.claimed_at IS NULL THEN NULL WHEN g.ended_at IS NOT NULL OR e.status = 'revoked' THEN 'ended' WHEN g.started_at IS NULL THEN 'held' WHEN e.expires_at > now() THEN 'on' ELSE 'over' END,
      'mailed_at', (SELECT s.at FROM public.list_mail_sends s WHERE s.id = g.send_id AND s.status = 'sent')) ORDER BY g.made_at DESC, g.id)
    FROM public.pro_gifts g LEFT JOIN auth.users u ON u.id = g.user_id LEFT JOIN public.pro_entitlements e ON e.id = g.entitlement_id), '[]'::jsonb);
END $f$;

CREATE OR REPLACE FUNCTION public.console_gift_cancel(p_operator uuid, p_gift uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  UPDATE public.pro_gifts SET cancelled_at = now() WHERE id = p_gift AND claimed_at IS NULL AND cancelled_at IS NULL AND expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'That link is not waiting any more. Nothing was changed.'; END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'gift_cancelled', p_gift::text, 'from the gift list');
  RETURN jsonb_build_object('done', true);
END $f$;

CREATE OR REPLACE FUNCTION public.console_gift_end(p_operator uuid, p_gift uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; g public.pro_gifts; r record; v_from timestamptz; v_open boolean;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  SELECT x.user_id INTO v_user FROM public.pro_gifts x WHERE x.id = p_gift;
  IF v_user IS NULL THEN RAISE EXCEPTION 'That gift is not running. Nothing was changed.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('free_months:' || v_user::text));
  SELECT * INTO g FROM public.pro_gifts x WHERE x.id = p_gift FOR UPDATE;
  IF g.ended_at IS NOT NULL OR (g.started_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.id = g.entitlement_id AND e.status = 'active' AND e.expires_at > now())) THEN
    RAISE EXCEPTION 'That gift is not running. Nothing was changed.'; END IF;
  UPDATE public.pro_gifts SET ended_at = now() WHERE id = p_gift;
  IF g.started_at IS NOT NULL THEN   -- days that had not begun close too: the row keeps its place in the history with no length left
    UPDATE public.pro_entitlements e SET starts_at = least(e.starts_at, now() - interval '1 second'), expires_at = now(), note = concat_ws(' | ', e.note, 'ended early') WHERE e.id = g.entitlement_id;
    SELECT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = v_user AND e.status = 'active' AND e.expires_at IS NULL) INTO v_open;
    IF NOT v_open THEN
      FOR r IN SELECT e.id, e.starts_at FROM public.pro_entitlements e WHERE e.user_id = v_user AND e.status = 'active' AND e.source <> 'operator_preview' AND e.starts_at > now() ORDER BY e.starts_at, e.id LOOP
        SELECT greatest(now(), coalesce(max(e.expires_at), now())) INTO v_from FROM public.pro_entitlements e
         WHERE e.user_id = v_user AND e.status = 'active' AND e.source <> 'operator_preview' AND e.id <> r.id AND (e.starts_at, e.id) < (r.starts_at, r.id);
        IF v_from < r.starts_at THEN UPDATE public.pro_entitlements e SET starts_at = v_from, expires_at = v_from + (e.expires_at - e.starts_at) WHERE e.id = r.id; END IF;
      END LOOP;
    END IF;
  END IF;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'gift_ended', p_gift::text, 'from the gift list', jsonb_build_object('days', g.days));
  RETURN jsonb_build_object('done', true);
END $f$;

-- ── Email G1 ────────────────────────────────────────────────────────────────
-- Asked BEFORE the mail provider, under the lock of all list mail.  ok:<send>:<days> | off | gone (not a waiting link for this address) | sent | stopped | cap | two | not_today
CREATE OR REPLACE FUNCTION public.gift_mail_claim(p_operator uuid, p_gift uuid, p_token_hash text, p_email text, p_day date) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'America/New_York')::date; v_hash text := public.address_hash(p_email); g public.pro_gifts; v_id bigint;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF NOT public.switch_on('list_mail') OR NOT public.switch_on('mail_g1') THEN RETURN 'off'; END IF;
  IF p_day IS DISTINCT FROM v_today THEN RETURN 'not_today'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('list_mail', 0));
  SELECT * INTO g FROM public.pro_gifts x WHERE x.id = p_gift FOR UPDATE;
  IF g.id IS NULL OR g.token_hash IS DISTINCT FROM p_token_hash OR g.email_hash IS NULL OR g.email_hash IS DISTINCT FROM v_hash OR g.claimed_at IS NOT NULL OR g.cancelled_at IS NOT NULL OR g.expires_at <= now() THEN RETURN 'gone'; END IF;
  IF EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.id = g.send_id AND s.status IN ('claimed', 'sent')) THEN RETURN 'sent'; END IF;   -- a failed one may be pressed again
  IF EXISTS (SELECT 1 FROM public.list_mail_stops p WHERE p.email_hash = v_hash) OR EXISTS (SELECT 1 FROM public.web_leads l WHERE lower(trim(l.email)) = lower(trim(p_email)) AND l.unsubscribed_at IS NOT NULL) THEN RETURN 'stopped'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s WHERE s.day_et = v_today AND s.status IN ('claimed', 'sent', 'test')) >= 200 THEN
    INSERT INTO public.list_mail_sends (addr_hash, mail_id, day_et, trigger, status) VALUES (v_hash, 'G1', v_today, 'press', 'refused'); RETURN 'cap'; END IF;
  IF (SELECT count(*) FROM public.list_mail_sends s LEFT JOIN public.web_leads l ON l.id = s.lead_id
       WHERE (s.addr_hash = v_hash OR lower(trim(l.email)) = lower(trim(p_email))) AND s.day_et = v_today AND s.status IN ('claimed', 'sent')) >= 2 THEN RETURN 'two'; END IF;
  INSERT INTO public.list_mail_sends (addr_hash, mail_id, day_et, trigger, status) VALUES (v_hash, 'G1', v_today, 'press', 'claimed') RETURNING id INTO v_id;
  UPDATE public.pro_gifts SET send_id = v_id WHERE id = g.id;
  RETURN 'ok:' || v_id || ':' || g.days;
END $f$;

-- The switch, off. (mail_p1 is OPEN-TIMES-1's: named here as mail_g1 is named there, so the two files may be applied in either order.)
ALTER TABLE public.operator_switches DROP CONSTRAINT IF EXISTS operator_switches_key_check;
ALTER TABLE public.operator_switches ADD CONSTRAINT operator_switches_key_check CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1', 'import_write'));
INSERT INTO public.operator_switches (key) VALUES ('mail_g1') ON CONFLICT (key) DO NOTHING;

-- ── One word in six functions that are already live ─────────────────────────
-- Each is read as it stands, the one phrase is changed and it is put back, so nothing else in it moves and a newer version is never undone.
-- If a phrase is not there exactly once, this stops and the whole file changes nothing (run it as one transaction).
DO $patch$
DECLARE r record; v_def text; v_at oid;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.console_people(uuid, text, text, int)',  $a$WHEN u.src = 'admin' THEN 'given'$a$, $b$WHEN u.src IN ('admin', 'gift') THEN 'given'$b$),                 -- given by you (COUNTS-FB-1)
    ('public.console_today_more(uuid)',               $a$NOT IN ('trial', 'invite', 'admin')$a$, $b$NOT IN ('trial', 'invite', 'admin', 'gift')$b$),                 -- never paying Pro
    ('public.console_pro_week(uuid)',                 $a$e.source NOT IN ('trial', 'operator_preview')$a$, $b$e.source NOT IN ('trial', 'operator_preview', 'gift', 'invite', 'admin')$b$),  -- "became paid" = paying only
    ('public.console_pro_week(uuid)',                 $a$'paid', (SELECT count(*) FROM paid),$a$, $b$'paid', (SELECT count(*) FROM paid), 'given', (SELECT count(DISTINCT tr.user_id) FROM tr JOIN public.pro_entitlements e ON e.user_id = tr.user_id AND e.source IN ('gift', 'invite', 'admin') AND e.created_at >= tr.created_at),$b$),  -- and given by you, a line of its own
    ('public.member_pro_source(uuid)',                $a$'admin', 'invite', 'trial'$a$, $b$'admin', 'gift', 'invite', 'trial'$b$),
    ('public.member_personal_counts(uuid)',           $a$'member_free_months'$a$, $b$'member_free_months', 'pro_gifts'$b$),                                       -- the member page and the delete
    ('public.console_switches(uuid)',                 $a$'mail_f1', 'import_write'$a$, $b$'mail_f1', 'mail_g1', 'import_write'$b$),
    ('public.console_switches(uuid)',                 $a$'R1', 'R2'$a$, $b$'R1', 'R2', 'G1'$b$)) t(fn, was, now_) LOOP
    v_at := to_regprocedure(r.fn); IF v_at IS NULL THEN RAISE EXCEPTION 'GIFT-PRO-1: % is not here. Nothing was changed.', r.fn; END IF;
    v_def := pg_get_functiondef(v_at);
    IF position(r.now_ IN v_def) > 0 THEN CONTINUE; END IF;   -- applied before
    IF (length(v_def) - length(replace(v_def, r.was, ''))) / length(r.was) <> 1 THEN RAISE EXCEPTION 'GIFT-PRO-1: % does not read as expected. Nothing was changed.', r.fn; END IF;
    EXECUTE replace(v_def, r.was, r.now_);
  END LOOP;
END $patch$;

REVOKE ALL ON FUNCTION public.member_free_months_start(uuid), public.member_gift_claim(text), public.console_gift_make(uuid, text, int, text, text), public.console_gifts(uuid),
  public.console_gift_cancel(uuid, uuid), public.console_gift_end(uuid, uuid), public.gift_mail_claim(uuid, uuid, text, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_gift_claim(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.console_gift_make(uuid, text, int, text, text), public.console_gifts(uuid), public.console_gift_cancel(uuid, uuid), public.console_gift_end(uuid, uuid),
  public.gift_mail_claim(uuid, uuid, text, text, date) TO service_role;
NOTIFY pgrst, 'reload schema';
-- CHECK AFTER APPLYING (read-only): SELECT count(*) FROM public.pro_gifts; -- 0   SELECT is_on FROM public.operator_switches WHERE key = 'mail_g1'; -- f
--   SELECT has_function_privilege('anon', 'public.member_gift_claim(text)', 'EXECUTE'); -- f
-- ROLLBACK: re-run the six functions from the files named at the top and member_free_months_start from 2026_12_17_cta2_invites.sql; DROP the six functions made here;
--   DELETE FROM public.operator_switches WHERE key = 'mail_g1'; DROP TABLE public.pro_gifts; DROP FUNCTION public.pro_gifts_forget(). Days already given stay: leave the source list as it is.
