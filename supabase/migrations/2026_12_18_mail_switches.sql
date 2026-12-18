-- MAIL-SWITCHES-1 (Ledger 12/18 4:25 PM ET). DRAFT: not applied; applying it is the operator's own word.
-- Two more console switches, both OFF: mail_l1 (the list email) and mail_f1 (the Free member email). `list_mail` keeps its row and now opens
-- only the two "Send to them" cards (R1, R2). Needs 2026_12_17_ops15c_switches.sql and 2026_12_18_mail2_list_mail.sql (both live).
-- Then the functions list-mail and console-pro, then the console. No switch is turned on here.
ALTER TABLE public.operator_switches DROP CONSTRAINT IF EXISTS operator_switches_key_check;
ALTER TABLE public.operator_switches ADD CONSTRAINT operator_switches_key_check CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_l1', 'mail_f1', 'import_write'));
INSERT INTO public.operator_switches (key) VALUES ('mail_l1'), ('mail_f1') ON CONFLICT (key) DO NOTHING;

-- As before, plus `mail_tested`: did the operator's own test of each email go out in the last 7 days? The launch checks of the mail switches read it.
CREATE OR REPLACE FUNCTION public.console_switches(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_links int;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  -- for the fb_site_link check: sign-in links sent today (null until that migration is applied)
  IF to_regclass('public.sign_in_link_hours') IS NOT NULL THEN
    EXECUTE $q$SELECT coalesce(sum(h.n), 0)::int FROM public.sign_in_link_hours h
               WHERE (h.hour AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date$q$ INTO v_links;
  END IF;
  RETURN jsonb_build_object(
    'rows', (SELECT jsonb_agg(jsonb_build_object('key', s.key, 'on', s.is_on, 'changed_at', s.changed_at, 'changed_by', s.changed_by)
                              ORDER BY array_position(ARRAY['fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_l1', 'mail_f1', 'import_write'], s.key))
               FROM public.operator_switches s),
    'mail_tested', (SELECT jsonb_object_agg(k.id, EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.mail_id = k.id AND s.status = 'test' AND s.provider_id IS NOT NULL AND s.at > now() - interval '7 days'))
                      FROM unnest(ARRAY['L1', 'F1', 'R1', 'R2']) AS k(id)),
    'links_today', v_links);
END $f$;
REVOKE ALL ON FUNCTION public.console_switches(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_switches(uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: run console_switches again from 2026_12_17_ops15c_switches.sql; DELETE FROM public.operator_switches WHERE key IN ('mail_l1', 'mail_f1');
--   then put the first file's CHECK back. With the rows gone switch_on() answers false for both, so no daily email can send.
