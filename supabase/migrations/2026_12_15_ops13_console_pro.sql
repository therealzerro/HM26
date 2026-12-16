-- OPS-13 — operator console, PRO tab (Ledger work order 2026-12-15 3:40 PM part C; plan approved 3:59 PM).
-- APPLIED 2026-12-16 on the operator's yes (Part 0, 9:50 AM Eastern); history row 20261216145244. It needs OPS-12 (internal_accounts) and M3 (the Pro
-- functions), both applied.
--
-- What it adds:
--   operator_log            one row per operator action: who, what, target, reason, when. No browser grant.
--   console_require_operator raises 42501 unless the account is on the operator list. Called first by every function.
--   console_whoami           the gate's one question.
--   console_pro_overview     claims queue, active Pro, totals. Operator and test accounts and preview rows are left out.
--   console_pro_history      one member's entitlement rows, newest first; found by email or by the 8-character account id.
--   console_pro_decide / _grant / _end   each does the change AND writes operator_log in the SAME transaction.
--                            A reason (3 characters or more) is required on every one, approve included.
-- Emails leave the database only in answers to an operator, never in a log row (the log holds account ids).

CREATE TABLE IF NOT EXISTS public.operator_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  operator_id uuid NOT NULL,
  action      text NOT NULL,
  target      text,
  reason      text,
  meta        jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS operator_log_at_idx ON public.operator_log (at DESC);
ALTER TABLE public.operator_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.operator_log FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.console_require_operator(p_operator uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF p_operator IS NULL OR NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_operator AND a.kind = 'operator') THEN
    RAISE EXCEPTION 'closed' USING ERRCODE = '42501';
  END IF;
END $f$;

CREATE OR REPLACE FUNCTION public.console_whoami(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object('operator', true, 'account', upper(left(p_operator::text, 8)));
END $f$;

-- One member, by email or by the 8-character account id (Ledger answer 4). NULL when nothing or more than one matches.
CREATE OR REPLACE FUNCTION public.console_find_member(p_q text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_q text := lower(trim(coalesce(p_q, ''))); v_id uuid; v_n int;
BEGIN
  IF v_q = '' THEN RETURN NULL; END IF;
  IF position('@' in v_q) > 0 THEN
    SELECT u.id INTO v_id FROM auth.users u WHERE lower(trim(u.email)) = v_q;
    RETURN v_id;
  END IF;
  IF v_q !~ '^[0-9a-f]{8}$' THEN RETURN NULL; END IF;
  SELECT count(*), min(u.id::text)::uuid INTO v_n, v_id FROM auth.users u WHERE left(u.id::text, 8) = v_q;
  RETURN CASE WHEN v_n = 1 THEN v_id ELSE NULL END;
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_overview(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'claims', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'email', u.email, 'account', upper(left(u.id::text, 8))) ORDER BY c.created_at)
                        FROM public.pro_claims c JOIN auth.users u ON u.id = c.user_id
                        WHERE c.status = 'pending' AND NOT public.is_internal_account(c.user_id)), '[]'::jsonb),
    'active', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'email', u.email, 'account', upper(left(u.id::text, 8)), 'source', e.source,
                                 'starts_at', e.starts_at, 'expires_at', e.expires_at, 'linked', e.roster_id IS NOT NULL, 'note', e.note)
                                 ORDER BY e.source, e.expires_at NULLS LAST)
                        FROM public.pro_entitlements e JOIN auth.users u ON u.id = e.user_id
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                          AND e.source <> 'operator_preview' AND NOT public.is_internal_account(e.user_id)), '[]'::jsonb),
    'by_source', coalesce((SELECT jsonb_object_agg(x.source, x.n) FROM (
                        SELECT e.source, count(DISTINCT e.user_id) AS n FROM public.pro_entitlements e
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                          AND e.source <> 'operator_preview' AND NOT public.is_internal_account(e.user_id) GROUP BY e.source) x), '{}'::jsonb),
    'left_out', (SELECT count(*) FROM public.internal_accounts));
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_history(p_operator uuid, p_q text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_q);
  IF v_user IS NULL THEN RETURN jsonb_build_object('found', false); END IF;
  RETURN jsonb_build_object('found', true,
    'account', upper(left(v_user::text, 8)),
    'email', (SELECT u.email FROM auth.users u WHERE u.id = v_user),
    'internal', public.is_internal_account(v_user),
    'pro_now', public.is_pro(v_user),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'source', e.source, 'status', e.status, 'starts_at', e.starts_at,
                               'expires_at', e.expires_at, 'created_at', e.created_at, 'created_by', e.created_by, 'note', e.note) ORDER BY e.created_at DESC)
                      FROM public.pro_entitlements e WHERE e.user_id = v_user), '[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_decide(p_operator uuid, p_claim uuid, p_approve boolean, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_out text;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  v_out := public.pro_claim_decide(p_claim, p_approve, NULL, trim(p_reason), 'console:' || upper(left(p_operator::text, 8)));
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, CASE WHEN p_approve THEN 'claim_approved' ELSE 'claim_rejected' END, p_claim::text, trim(p_reason));
  RETURN v_out;
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_grant(p_operator uuid, p_account text, p_days int, p_reason text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid; v_email text; v_until timestamptz;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_account);
  IF v_user IS NULL THEN RAISE EXCEPTION 'No single account matches that email or account id.'; END IF;
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = v_user;
  v_until := public.pro_admin_grant(v_email, p_days, p_reason, 'console:' || upper(left(p_operator::text, 8)));   -- checks days and reason
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'pro_granted', v_user::text, trim(p_reason), jsonb_build_object('days', p_days));
  RETURN v_until;
END $f$;

CREATE OR REPLACE FUNCTION public.console_pro_end(p_operator uuid, p_entitlement uuid, p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  PERFORM public.pro_admin_revoke(p_entitlement, p_reason, 'console:' || upper(left(p_operator::text, 8)));          -- checks the reason
  INSERT INTO public.operator_log (operator_id, action, target, reason) VALUES (p_operator, 'pro_ended', p_entitlement::text, trim(p_reason));
END $f$;

REVOKE ALL ON FUNCTION public.console_require_operator(uuid), public.console_whoami(uuid), public.console_find_member(text), public.console_pro_overview(uuid),
  public.console_pro_history(uuid, text), public.console_pro_decide(uuid, uuid, boolean, text), public.console_pro_grant(uuid, text, int, text),
  public.console_pro_end(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_require_operator(uuid), public.console_whoami(uuid), public.console_find_member(text), public.console_pro_overview(uuid),
  public.console_pro_history(uuid, text), public.console_pro_decide(uuid, uuid, boolean, text), public.console_pro_grant(uuid, text, int, text),
  public.console_pro_end(uuid, uuid, text) TO service_role;
