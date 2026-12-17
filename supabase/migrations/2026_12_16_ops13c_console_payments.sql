-- OPS-13 — payments, built READY and OFF (Ledger 2026-12-15 8:57 PM, Q5; plan C3).
-- DRAFT. NOT APPLIED. It needs 2026_12_15_ops13_console_pro.sql. Not needed for the console's other four tabs.
--
-- OFF here too: order_create() works only for an account on the operator list, and is called only by the console. There is
-- no function a member can reach. A later migration, on the operator's word, would open it.
--   orders         one row per order; pass, days, amount and currency are copied from the catalog when it is made.
--   order_events   append-only: each accepted confirmation and each change by hand, with the state before and after.
--   Only 'paid' grants Pro, in the same transaction: one pro_entitlements row, source 'pass', starting at the later of
--   now and the end of the member's dated Pro. 'underpaid' and 'late' wait for the operator. A refund mark ends nobody.
-- The entitlement source 'pass' is added to the allowed list here. (The plan said OPS-12 had added it. It had not.)

ALTER TABLE public.pro_entitlements DROP CONSTRAINT IF EXISTS pro_entitlements_source_check;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pro_entitlements_source_check
  CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview', 'pass', 'trial'));  -- 'trial': PRO-WEEK-1 (2026_12_17_pro_week_1.sql)

CREATE TABLE IF NOT EXISTS public.orders (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pass_id        text NOT NULL,
  days           int  NOT NULL CHECK (days BETWEEN 1 AND 366),
  cents          int  NOT NULL CHECK (cents > 0),
  currency       text NOT NULL,
  state          text NOT NULL DEFAULT 'created' CHECK (state IN ('created','pending','paid','expired','underpaid','late','failed','refunded','cancelled')),
  provider       text NOT NULL,
  provider_ref   text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  paid_at        timestamptz,
  entitlement_id uuid REFERENCES public.pro_entitlements(id) ON DELETE SET NULL,
  UNIQUE (provider, provider_ref)
);
CREATE TABLE IF NOT EXISTS public.order_events (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  order_id     uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  provider     text NOT NULL,
  delivery_id  text NOT NULL,          -- the provider's own id for this message; 'console:…' for a change by hand
  kind         text NOT NULL,
  cents        int,
  currency     text,
  body_sha256  text,
  state_before text,
  state_after  text,
  UNIQUE (provider, delivery_id)
);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orders, public.order_events FROM PUBLIC, anon, authenticated;

-- Grants the pass once. Called only inside the two functions below, with the order row already locked.
CREATE OR REPLACE FUNCTION public.order_grant(p_order uuid, p_by text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE o public.orders; v_start timestamptz; v_id uuid;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order;
  IF o.entitlement_id IS NOT NULL THEN RETURN; END IF;
  SELECT greatest(now(), coalesce(max(e.expires_at), now())) INTO v_start FROM public.pro_entitlements e
   WHERE e.user_id = o.user_id AND e.status = 'active' AND e.source <> 'operator_preview' AND e.expires_at > now();
  INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, order_id, note, created_by)
  VALUES (o.user_id, 'pass', v_start, v_start + make_interval(days => o.days), o.id, 'pass ' || o.pass_id, p_by) RETURNING id INTO v_id;
  UPDATE public.orders SET entitlement_id = v_id, paid_at = now() WHERE id = p_order;
END $f$;

CREATE OR REPLACE FUNCTION public.order_create(p_operator uuid, p_id uuid, p_account text, p_pass text, p_days int, p_cents int, p_currency text, p_provider text, p_ref text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_user uuid;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  v_user := public.console_find_member(p_account);
  IF v_user IS NULL THEN RAISE EXCEPTION 'No single account matches that email or account id.'; END IF;
  INSERT INTO public.orders (id, user_id, pass_id, days, cents, currency, provider, provider_ref) VALUES (p_id, v_user, p_pass, p_days, p_cents, p_currency, p_provider, p_ref);
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta) VALUES (p_operator, 'order_created', v_user::text, 'test order', jsonb_build_object('order', p_id, 'pass', p_pass));
  RETURN p_id;
END $f$;

-- One confirmation, already checked against the provider's signature. The same rule as nextState() in _shared/payments.ts.
CREATE OR REPLACE FUNCTION public.order_confirm(p_provider text, p_delivery text, p_ref text, p_kind text, p_cents int, p_currency text, p_hash text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE o public.orders; v_new text; v_event bigint;
BEGIN
  SELECT * INTO o FROM public.orders WHERE provider = p_provider AND provider_ref = p_ref FOR UPDATE;
  INSERT INTO public.order_events (order_id, provider, delivery_id, kind, cents, currency, body_sha256, state_before)
  VALUES (o.id, p_provider, p_delivery, p_kind, p_cents, p_currency, p_hash, o.state) ON CONFLICT (provider, delivery_id) DO NOTHING RETURNING id INTO v_event;
  IF v_event IS NULL THEN RETURN 'repeat'; END IF;
  IF o.id IS NULL THEN RETURN 'no such order'; END IF;
  v_new := CASE
    WHEN p_kind = 'pending'  THEN CASE WHEN o.state = 'created' THEN 'pending' ELSE o.state END
    WHEN p_kind = 'expired'  THEN CASE WHEN o.state IN ('created','pending') THEN 'expired' ELSE o.state END
    WHEN p_kind = 'failed'   THEN CASE WHEN o.state IN ('created','pending') THEN 'failed' ELSE o.state END
    WHEN p_kind = 'refunded' THEN CASE WHEN o.state IN ('paid','underpaid','late') THEN 'refunded' ELSE o.state END
    WHEN p_kind = 'paid'     THEN CASE
        WHEN o.state IN ('expired','cancelled','failed') THEN 'late'
        WHEN o.state NOT IN ('created','pending','underpaid') THEN o.state
        WHEN p_currency IS DISTINCT FROM o.currency OR coalesce(p_cents, 0) < o.cents THEN 'underpaid'
        ELSE 'paid' END
    ELSE o.state END;
  UPDATE public.orders SET state = v_new WHERE id = o.id AND state <> v_new;
  UPDATE public.order_events SET state_after = v_new WHERE id = v_event;
  IF v_new = 'paid' AND o.state <> 'paid' THEN PERFORM public.order_grant(o.id, 'order'); END IF;
  RETURN v_new;
END $f$;

CREATE OR REPLACE FUNCTION public.console_orders(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN jsonb_build_object(
    'by_state', coalesce((SELECT jsonb_agg(jsonb_build_object('key', d.state, 'n', d.n) ORDER BY d.n DESC, d.state) FROM (
                  SELECT o.state, count(*) AS n FROM public.orders o WHERE NOT public.is_internal_account(o.user_id) GROUP BY 1) d), '[]'::jsonb),
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'account', upper(left(x.user_id::text, 8)), 'email', u.email, 'pass', x.pass_id, 'days', x.days,
                  'cents', x.cents, 'currency', x.currency, 'state', x.state, 'provider', x.provider, 'created_at', x.created_at, 'paid_at', x.paid_at,
                  'internal', public.is_internal_account(x.user_id)) ORDER BY (x.state IN ('underpaid','late')) DESC, x.created_at DESC)
                  FROM (SELECT * FROM public.orders o ORDER BY (o.state IN ('underpaid','late')) DESC, o.created_at DESC LIMIT 100) x JOIN auth.users u ON u.id = x.user_id), '[]'::jsonb));
END $f$;

CREATE OR REPLACE FUNCTION public.console_order_adjust(p_operator uuid, p_order uuid, p_what text, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE o public.orders; v_new text; v_by text := 'console:' || upper(left(p_operator::text, 8)); v_log bigint;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  SELECT * INTO o FROM public.orders WHERE id = p_order FOR UPDATE;
  v_new := CASE
    WHEN p_what = 'mark_paid'   AND o.state IN ('created','pending','underpaid','late','expired','failed') THEN 'paid'
    WHEN p_what = 'cancel'      AND o.state IN ('created','pending','underpaid','late') THEN 'cancelled'
    WHEN p_what = 'refund_mark' AND o.state IN ('paid','underpaid','late') THEN 'refunded' END;
  IF v_new IS NULL THEN RAISE EXCEPTION 'That cannot be done to this order.'; END IF;
  UPDATE public.orders SET state = v_new WHERE id = o.id;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
  VALUES (p_operator, 'order_' || v_new, o.user_id::text, trim(p_reason), jsonb_build_object('order', o.id, 'from', o.state)) RETURNING id INTO v_log;
  INSERT INTO public.order_events (order_id, provider, delivery_id, kind, state_before, state_after) VALUES (o.id, 'console', v_by || ':' || v_log, p_what, o.state, v_new);
  IF v_new = 'paid' THEN PERFORM public.order_grant(o.id, v_by); END IF;
  RETURN v_new;
END $f$;

REVOKE ALL ON FUNCTION public.order_grant(uuid, text), public.order_create(uuid, uuid, text, text, int, int, text, text, text),
  public.order_confirm(text, text, text, text, int, text, text), public.console_orders(uuid), public.console_order_adjust(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_create(uuid, uuid, text, text, int, int, text, text, text),
  public.order_confirm(text, text, text, text, int, text, text), public.console_orders(uuid), public.console_order_adjust(uuid, uuid, text, text) TO service_role;

-- ROLLBACK (only while no 'pass' entitlement exists):
--   DROP FUNCTION public.console_order_adjust(uuid, uuid, text, text), public.console_orders(uuid), public.order_confirm(text, text, text, text, int, text, text),
--     public.order_create(uuid, uuid, text, text, int, int, text, text, text), public.order_grant(uuid, text);
--   DROP TABLE public.order_events; DROP TABLE public.orders;
--   then the source check from 2026_12_15_ops12_operator_preview.sql again.
