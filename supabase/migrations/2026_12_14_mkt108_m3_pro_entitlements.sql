-- MKT-108 M3 — one source of truth for Pro (work order 4.1, 4.5, 4.6, 4.8;
-- Facebook rules per Ledger's ruling of 2026-12-14, items a–g).
--
-- STATUS: APPLIED 2026-12-14 on the operator's yes (migration mkt108_m3_pro_entitlements, revision 2).
--
-- pro_entitlements: a member is Pro when at least one row is 'active' and has
--   not ended. Nothing runs on a timer (4.5): is_pro() compares on every read.
--   * A pass or a grant by hand has a fixed end date (expires_at).
--   * A FACEBOOK grant has NO end date (expires_at IS NULL). It is confirmed
--     by each roster import that lists the member, and ends only when a roster
--     import made AFTER its last confirmation does not list the member, or the
--     roster marks them churned: it then ends 7 days after that import.
--     A late or missing import never ends anyone.
-- pro_claims: the Facebook claim queue (4.6).
-- pro_roster_imports: one row per roster import applied to site members
--   (a time and two counts; it feeds the Admin "last imported N days ago" line).
-- A member READS only their own entitlement and claim rows. NOBODY writes from
-- a browser or the app: every write goes through the functions below, which
-- only the service role may run (the pro-claim and pro-admin edge functions).
-- No email and no name is stored in any of the three tables.

CREATE TABLE IF NOT EXISTS public.pro_entitlements (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source       text NOT NULL CHECK (source IN ('crypto', 'facebook', 'admin', 'iap')),
  starts_at    timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  order_id     uuid,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   text NOT NULL,
  -- Facebook only: when the roster (or a hand approval) last confirmed it, and which roster row it stands on.
  confirmed_at timestamptz,
  roster_id    uuid REFERENCES public.pro_subscribers(id) ON DELETE SET NULL,
  CONSTRAINT pro_entitlements_window CHECK (expires_at IS NULL OR expires_at > starts_at),
  CONSTRAINT pro_entitlements_open_end_facebook_only CHECK (expires_at IS NOT NULL OR source = 'facebook')
);
CREATE INDEX IF NOT EXISTS pro_entitlements_user_idx ON public.pro_entitlements (user_id);

CREATE TABLE IF NOT EXISTS public.pro_claims (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'granted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by text,
  note       text
);
-- One open claim per member: a second tap never makes a second queue row.
CREATE UNIQUE INDEX IF NOT EXISTS pro_claims_one_pending ON public.pro_claims (user_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.pro_roster_imports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  imported_at timestamptz NOT NULL DEFAULT now(),
  listed      int NOT NULL,
  confirmed   int NOT NULL DEFAULT 0,
  ending      int NOT NULL DEFAULT 0,
  created_by  text NOT NULL
);

ALTER TABLE public.pro_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pro_roster_imports ENABLE ROW LEVEL SECURITY;  -- no policy: service role only
CREATE POLICY pro_entitlements_select_own ON public.pro_entitlements FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY pro_claims_select_own ON public.pro_claims FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.pro_entitlements, public.pro_claims, public.pro_roster_imports FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pro_entitlements, public.pro_claims TO authenticated;

-- ── is_pro: the one question, asked the same way everywhere ─────────────────
CREATE OR REPLACE FUNCTION public.is_pro(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT EXISTS (SELECT 1 FROM public.pro_entitlements e
                 WHERE e.user_id = p_user AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()));
$f$;
-- For a signed-in member: about themselves only. The public key always gets false.
CREATE OR REPLACE FUNCTION public.is_pro() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT public.is_pro(auth.uid());
$f$;

-- The ACTIVE roster row that carries this member's own confirmed account email, if any.
CREATE OR REPLACE FUNCTION public.pro_roster_row(p_user uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT s.id FROM auth.users u JOIN public.pro_subscribers s ON lower(trim(s.email)) = lower(trim(u.email))
   WHERE u.id = p_user AND u.email_confirmed_at IS NOT NULL AND s.status = 'active' LIMIT 1;
$f$;

-- ── Facebook grant: no end date; confirmed now (rulings a, f) ───────────────
CREATE OR REPLACE FUNCTION public.pro_facebook_grant(p_user uuid, p_roster uuid, p_by text, p_note text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_id uuid;
BEGIN
  SELECT e.id INTO v_id FROM public.pro_entitlements e
   WHERE e.user_id = p_user AND e.source = 'facebook' AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
   ORDER BY e.created_at DESC LIMIT 1 FOR UPDATE;
  IF v_id IS NOT NULL THEN
    UPDATE public.pro_entitlements SET expires_at = NULL, confirmed_at = now(), roster_id = coalesce(p_roster, roster_id) WHERE id = v_id;
  ELSE
    INSERT INTO public.pro_entitlements (user_id, source, expires_at, confirmed_at, roster_id, note, created_by)
    VALUES (p_user, 'facebook', NULL, now(), p_roster, p_note, p_by) RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END $f$;

-- ── The member's claim (4.6). Uses the email on the account, never a typed one.
CREATE OR REPLACE FUNCTION public.pro_claim_apply(p_user uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_roster uuid := public.pro_roster_row(p_user);
BEGIN
  -- A member whose Facebook grant was revoked by hand is never turned back on by the button: that goes to the queue.
  IF v_roster IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = p_user AND e.source = 'facebook' AND e.status = 'revoked') THEN
    PERFORM public.pro_facebook_grant(p_user, v_roster, 'pro-claim', 'roster match');
    UPDATE public.pro_claims SET status = 'granted', decided_at = now(), decided_by = 'roster match'
     WHERE user_id = p_user AND status = 'pending';
    IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.pro_claims c WHERE c.user_id = p_user AND c.created_at > now() - interval '1 hour') THEN
      INSERT INTO public.pro_claims (user_id, status, decided_at, decided_by) VALUES (p_user, 'granted', now(), 'roster match');
    END IF;
    RETURN 'granted';
  END IF;
  INSERT INTO public.pro_claims (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  RETURN 'pending';
END $f$;

-- ── Applying the roster to site members (rulings b, c, d) ───────────────────
-- p_emails      the emails the import listed (NULL = no import: only roster rows marked churned are acted on).
-- p_end_missing false = count the members the import does not list but end nobody (a look before the operator
--               confirms the list is complete); true = they end 7 days from now.
-- A member is CONFIRMED when their roster row is active and the import lists it: any scheduled end is cleared.
-- A member whose roster row is marked churned ends 7 days from now, with or without an import.
-- Nothing here shortens an end already scheduled, and nothing ends anyone unless this function is run.
CREATE OR REPLACE FUNCTION public.pro_roster_sync(p_emails text[], p_end_missing boolean, p_by text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE
  r record; v_now timestamptz := now(); v_roster uuid;
  v_list text[] := CASE WHEN p_emails IS NULL THEN NULL ELSE ARRAY(SELECT DISTINCT lower(trim(x)) FROM unnest(p_emails) x WHERE trim(x) <> '') END;
  v_confirmed int := 0; v_churned int := 0; v_missing int := 0; v_queue int := 0;
BEGIN
  FOR r IN
    SELECT e.id, e.user_id, e.expires_at, s.id AS sid, s.status AS sstatus, lower(trim(s.email)) AS semail
      FROM public.pro_entitlements e
      LEFT JOIN auth.users u ON u.id = e.user_id
      LEFT JOIN public.pro_subscribers s ON s.id = coalesce(e.roster_id,
           (SELECT s2.id FROM public.pro_subscribers s2 WHERE lower(trim(s2.email)) = lower(trim(u.email)) LIMIT 1))
     WHERE e.source = 'facebook' AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > v_now)
       AND coalesce(e.confirmed_at, e.created_at) < v_now
     FOR UPDATE OF e
  LOOP
    IF r.sid IS NOT NULL AND r.sstatus <> 'active' THEN
      v_churned := v_churned + 1;
      UPDATE public.pro_entitlements SET expires_at = v_now + interval '7 days' WHERE id = r.id AND expires_at IS NULL;
    ELSIF v_list IS NULL THEN
      NULL; -- no import: nothing to judge
    ELSIF r.sid IS NOT NULL AND r.semail = ANY (v_list) THEN
      v_confirmed := v_confirmed + 1;
      UPDATE public.pro_entitlements SET confirmed_at = v_now, expires_at = NULL, roster_id = r.sid WHERE id = r.id;
    ELSE
      v_missing := v_missing + 1;
      IF p_end_missing THEN
        UPDATE public.pro_entitlements SET expires_at = v_now + interval '7 days' WHERE id = r.id AND expires_at IS NULL;
      END IF;
    END IF;
  END LOOP;

  -- Members waiting in the queue whose account email is now an active roster row.
  FOR r IN SELECT c.id, c.user_id FROM public.pro_claims c WHERE c.status = 'pending' LOOP
    v_roster := public.pro_roster_row(r.user_id);
    IF v_roster IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.pro_entitlements e WHERE e.user_id = r.user_id AND e.source = 'facebook' AND e.status = 'revoked') THEN
      PERFORM public.pro_facebook_grant(r.user_id, v_roster, p_by, 'roster import');
      UPDATE public.pro_claims SET status = 'granted', decided_at = v_now, decided_by = 'roster import' WHERE id = r.id;
      v_queue := v_queue + 1;
    END IF;
  END LOOP;

  IF v_list IS NOT NULL AND p_end_missing THEN
    INSERT INTO public.pro_roster_imports (imported_at, listed, confirmed, ending, created_by)
    VALUES (v_now, coalesce(array_length(v_list, 1), 0), v_confirmed, v_missing + v_churned, p_by);
  END IF;
  RETURN jsonb_build_object('confirmed', v_confirmed, 'churned', v_churned, 'missing', v_missing,
                            'ended_missing', p_end_missing AND v_list IS NOT NULL, 'granted_from_queue', v_queue);
END $f$;

-- ── Admin (4.8). Every hand action leaves an audit row (ids and reason, no email).
-- Approve (ruling f): confirmed at approval. p_roster_email (optional) names the member's row on the
-- Facebook roster when it carries a different email, so later imports can confirm them.
CREATE OR REPLACE FUNCTION public.pro_claim_decide(p_claim uuid, p_approve boolean, p_roster_email text, p_note text, p_by text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_roster uuid;
BEGIN
  SELECT c.user_id INTO v_user FROM public.pro_claims c WHERE c.id = p_claim AND c.status = 'pending' FOR UPDATE;
  IF v_user IS NULL THEN RAISE EXCEPTION 'That claim is not open.'; END IF;
  IF p_approve THEN
    IF trim(coalesce(p_roster_email, '')) <> '' THEN
      SELECT s.id INTO v_roster FROM public.pro_subscribers s WHERE lower(trim(s.email)) = lower(trim(p_roster_email)) AND s.status = 'active';
      IF v_roster IS NULL THEN RAISE EXCEPTION 'No active roster row has that email.'; END IF;
    ELSE v_roster := public.pro_roster_row(v_user);
    END IF;
    PERFORM public.pro_facebook_grant(v_user, v_roster, p_by, 'claim approved by hand');
  END IF;
  UPDATE public.pro_claims SET status = CASE WHEN p_approve THEN 'granted' ELSE 'declined' END,
         decided_at = now(), decided_by = p_by, note = nullif(trim(coalesce(p_note, '')), '') WHERE id = p_claim;
  INSERT INTO public.audit_logs (action, target, payload_meta)
  VALUES (CASE WHEN p_approve THEN 'pro_claim_approved' ELSE 'pro_claim_declined' END, p_claim::text,
          jsonb_build_object('by', p_by, 'roster_row_linked', v_roster IS NOT NULL));
  RETURN CASE WHEN p_approve THEN 'granted' ELSE 'declined' END;
END $f$;

-- Grant by hand keeps days (ruling g).
CREATE OR REPLACE FUNCTION public.pro_admin_grant(p_email text, p_days int, p_reason text, p_by text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_start timestamptz; v_until timestamptz; v_id uuid;
BEGIN
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF p_days IS NULL OR p_days < 1 OR p_days > 366 THEN RAISE EXCEPTION 'Days must be 1 to 366.'; END IF;
  SELECT u.id INTO v_user FROM auth.users u WHERE lower(trim(u.email)) = lower(trim(p_email));
  IF v_user IS NULL THEN RAISE EXCEPTION 'No account has that email. The member must sign in once first.'; END IF;
  -- Stacking (4.2): starts at the later of now and the member's current DATED end. No days are lost.
  SELECT greatest(now(), coalesce(max(e.expires_at), now())) INTO v_start
    FROM public.pro_entitlements e WHERE e.user_id = v_user AND e.status = 'active' AND e.expires_at > now();
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, note, created_by)
  VALUES (v_user, 'admin', v_start, v_start + make_interval(days => p_days), trim(p_reason), p_by)
  RETURNING id, expires_at INTO v_id, v_until;
  INSERT INTO public.audit_logs (action, target, payload_meta)
  VALUES ('pro_granted_by_hand', v_id::text, jsonb_build_object('by', p_by, 'days', p_days, 'reason', trim(p_reason)));
  RETURN v_until;
END $f$;

CREATE OR REPLACE FUNCTION public.pro_admin_revoke(p_entitlement uuid, p_reason text, p_by text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  UPDATE public.pro_entitlements SET status = 'revoked',
         note = concat_ws(' | ', note, 'revoked by ' || p_by || ': ' || trim(p_reason))
   WHERE id = p_entitlement AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'That Pro grant is not active.'; END IF;
  INSERT INTO public.audit_logs (action, target, payload_meta)
  VALUES ('pro_revoked_by_hand', p_entitlement::text, jsonb_build_object('by', p_by, 'reason', trim(p_reason)));
END $f$;

-- What the Admin Pro card shows. Emails appear here and nowhere else.
CREATE OR REPLACE FUNCTION public.pro_admin_overview() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object(
    'claims', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'email', u.email) ORDER BY c.created_at)
                        FROM public.pro_claims c JOIN auth.users u ON u.id = c.user_id WHERE c.status = 'pending'), '[]'::jsonb),
    'active', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'email', u.email, 'source', e.source, 'starts_at', e.starts_at,
                                 'expires_at', e.expires_at, 'confirmed_at', e.confirmed_at, 'linked', e.roster_id IS NOT NULL, 'note', e.note)
                                 ORDER BY e.source, e.expires_at NULLS LAST)
                        FROM public.pro_entitlements e JOIN auth.users u ON u.id = e.user_id
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())), '[]'::jsonb),
    -- The newest roster import: applied to site members, or failing that the newest one on the import log.
    'roster_imported_at', greatest((SELECT max(i.imported_at) FROM public.pro_roster_imports i),
                                   (SELECT max(h.imported_at) FROM public.subscriber_import_history h WHERE h.import_type = 'subscriber_emails')));
$f$;

-- Who may run what. Members: is_pro() about themselves. Everything else: service role only.
REVOKE ALL ON FUNCTION public.is_pro(uuid), public.is_pro(), public.pro_roster_row(uuid), public.pro_facebook_grant(uuid, uuid, text, text),
  public.pro_claim_apply(uuid), public.pro_roster_sync(text[], boolean, text), public.pro_claim_decide(uuid, boolean, text, text, text),
  public.pro_admin_grant(text, int, text, text), public.pro_admin_revoke(uuid, text, text), public.pro_admin_overview()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_pro() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_pro(uuid), public.pro_roster_row(uuid), public.pro_facebook_grant(uuid, uuid, text, text),
  public.pro_claim_apply(uuid), public.pro_roster_sync(text[], boolean, text), public.pro_claim_decide(uuid, boolean, text, text, text),
  public.pro_admin_grant(text, int, text, text), public.pro_admin_revoke(uuid, text, text), public.pro_admin_overview()
  TO service_role;

-- Rollback:
--   DROP FUNCTION public.pro_admin_overview(), public.pro_admin_revoke(uuid, text, text), public.pro_admin_grant(text, int, text, text),
--     public.pro_claim_decide(uuid, boolean, text, text, text), public.pro_roster_sync(text[], boolean, text), public.pro_claim_apply(uuid),
--     public.pro_facebook_grant(uuid, uuid, text, text), public.pro_roster_row(uuid), public.is_pro(), public.is_pro(uuid);
--   DROP TABLE public.pro_roster_imports, public.pro_claims, public.pro_entitlements;
