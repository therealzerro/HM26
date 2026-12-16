-- Step 4.3 (Ledger 12/16 9:53 AM, Part 2 item 2): the operator's door to the console.
-- STATUS: APPLIED 2026-12-16 4:10 PM ET on the operator's yes (history row 20261216201031). Check passed on every value; nothing left behind.
--
-- The console's address is stored on the operator's own row of internal_accounts, which no browser role can read, and
-- goes out in one place: the operator's own answer from operator_preview_state(). Every other account still gets
-- {"operator": false} and nothing else. The address is typed into the database at the apply and is NOT written in this file,
-- the repo or the audit. Until it is stored the app says "Console not set up yet", to the operator only.

ALTER TABLE public.internal_accounts ADD COLUMN IF NOT EXISTS console_url text
  CHECK (console_url IS NULL OR (kind = 'operator' AND console_url ~ '^https://[a-z0-9.-]+$'));

-- The live body (md5 b50f5e7f4a7ae3267c2cd89370924b58, read 2026-12-16) with the 'console' key added for the operator.
CREATE OR REPLACE FUNCTION public.operator_preview_state() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = auth.uid() AND a.kind = 'operator')
      THEN jsonb_build_object('operator', true, 'pro', public.is_pro(auth.uid()),
                              'console', (SELECT a.console_url FROM public.internal_accounts a WHERE a.user_id = auth.uid() AND a.kind = 'operator'))
    ELSE jsonb_build_object('operator', false)
  END;
$$;
REVOKE ALL ON FUNCTION public.operator_preview_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.operator_preview_state() TO authenticated, service_role;

-- Rollback: re-create operator_preview_state() from 2026_12_15_ops12_operator_preview.sql, then
--   ALTER TABLE public.internal_accounts DROP COLUMN console_url.
