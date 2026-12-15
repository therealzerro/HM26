-- OPS-12 — operator Free / Pro switch (Ledger work order 2026-12-15 3:40 PM, part B).
--
-- STATUS: DRAFT — NOT APPLIED. Needs the operator's yes. Apply this file alone; never with "db push".
--
-- B2  Who is an operator is a stored list of account ids: public.internal_accounts. Nobody reads or
--     writes it from a browser (no policy, no grant). The operator adds his own account id by SQL.
--     kind 'operator' may use the switch; kind 'test' may not, and both are left out of every count.
-- B1  The switch changes what the SERVER serves that account: is_pro() answers by the preview alone
--     for an operator account (so "Free" is Free even if the account also holds a real Pro grant),
--     and never counts a preview row for anyone else.
-- B3  The switch writes a pro_entitlements row with source 'operator_preview' (ends by itself after
--     30 days; switching to Free revokes it). The counts leave out internal accounts and preview rows.
-- B4  A member calling the switch is refused (42501). A member asking the state gets {"operator":false}.
-- No email and no name is stored. No timer. No engine object is touched.

CREATE TABLE IF NOT EXISTS public.internal_accounts (
  user_id  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  kind     text NOT NULL CHECK (kind IN ('operator', 'test')),
  note     text,
  added_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.internal_accounts FROM PUBLIC, anon, authenticated;

ALTER TABLE public.pro_entitlements DROP CONSTRAINT IF EXISTS pro_entitlements_source_check;
ALTER TABLE public.pro_entitlements ADD CONSTRAINT pro_entitlements_source_check
  CHECK (source IN ('crypto', 'facebook', 'admin', 'iap', 'operator_preview'));

-- Internal = operator or test account. Service role only: used inside the functions below and by counts.
CREATE OR REPLACE FUNCTION public.is_internal_account(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user);
$$;
REVOKE ALL ON FUNCTION public.is_internal_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_internal_account(uuid) TO service_role;

-- The one rule for Pro. Same signature and grants as before (M3); only the body changes.
CREATE OR REPLACE FUNCTION public.is_pro(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = p_user AND a.kind = 'operator')
      THEN EXISTS (SELECT 1 FROM public.pro_entitlements e
                   WHERE e.user_id = p_user AND e.source = 'operator_preview' AND e.status = 'active' AND e.expires_at > now())
    ELSE EXISTS (SELECT 1 FROM public.pro_entitlements e
                 WHERE e.user_id = p_user AND e.source <> 'operator_preview' AND e.status = 'active'
                   AND (e.expires_at IS NULL OR e.expires_at > now()))
  END;
$$;

-- What the Account screen asks. A member gets {"operator": false} and nothing else.
CREATE OR REPLACE FUNCTION public.operator_preview_state() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = auth.uid() AND a.kind = 'operator')
      THEN jsonb_build_object('operator', true, 'pro', public.is_pro(auth.uid()))
    ELSE jsonb_build_object('operator', false)
  END;
$$;
REVOKE ALL ON FUNCTION public.operator_preview_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operator_preview_state() TO authenticated, service_role;

-- The switch. Refused for anyone who is not on the list as an operator.
CREATE OR REPLACE FUNCTION public.operator_preview_set(p_pro boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL OR p_pro IS NULL OR NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = me AND a.kind = 'operator') THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.pro_entitlements e SET status = 'revoked', note = 'operator preview ended'
   WHERE e.user_id = me AND e.source = 'operator_preview' AND e.status = 'active';
  IF p_pro THEN
    INSERT INTO public.pro_entitlements (user_id, source, starts_at, expires_at, status, note, created_by)
    VALUES (me, 'operator_preview', now(), now() + interval '30 days', 'active', 'operator preview', 'operator-preview');
  END IF;
  RETURN jsonb_build_object('operator', true, 'pro', public.is_pro(me));
END;
$$;
REVOKE ALL ON FUNCTION public.operator_preview_set(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operator_preview_set(boolean) TO authenticated, service_role;

-- B3: counts leave out internal accounts and preview rows. Same signatures and grants as before.
CREATE OR REPLACE FUNCTION public.member_signup_sources_summary(p_days integer DEFAULT 30)
RETURNS TABLE(kind text, key text, n bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  with m as (select * from member_signup_source s where not exists (select 1 from internal_accounts a where a.user_id = s.user_id))
  select 'source_tag', source_tag, count(*) from m group by 2
  union all select 'day', to_char((created_at at time zone 'America/New_York')::date, 'YYYY-MM-DD'), count(*) from m
    where created_at > now() - make_interval(days => p_days) group by 2
  union all select 'total', 'all', count(*) from m
$$;

CREATE OR REPLACE FUNCTION public.pro_admin_overview() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'claims', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'email', u.email) ORDER BY c.created_at)
                        FROM public.pro_claims c JOIN auth.users u ON u.id = c.user_id WHERE c.status = 'pending'), '[]'::jsonb),
    'active', coalesce((SELECT jsonb_agg(jsonb_build_object('id', e.id, 'email', u.email, 'source', e.source, 'starts_at', e.starts_at,
                                 'expires_at', e.expires_at, 'confirmed_at', e.confirmed_at, 'linked', e.roster_id IS NOT NULL, 'note', e.note)
                                 ORDER BY e.source, e.expires_at NULLS LAST)
                        FROM public.pro_entitlements e JOIN auth.users u ON u.id = e.user_id
                        WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now())
                          AND e.source <> 'operator_preview'
                          AND NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = e.user_id)), '[]'::jsonb),
    'roster_imported_at', greatest((SELECT max(i.imported_at) FROM public.pro_roster_imports i),
                                   (SELECT max(h.imported_at) FROM public.subscriber_import_history h WHERE h.import_type = 'subscriber_emails')));
$$;
