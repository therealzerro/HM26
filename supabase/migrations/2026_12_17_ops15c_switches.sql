-- OPS-15 C (Ledger 12/16 9:53 AM, Part 3 C): CONSOLE SWITCHES. DRAFT: not applied; the operator applies it.
--
-- The five operator switches become server settings, one row each, all OFF. Only the console changes them
-- (console-pro, operator with a fresh second factor), each change with a reason, written to operator_log in the
-- same transaction. console-pro runs each switch's launch check and refuses to turn one ON while it fails;
-- turning one OFF is never refused.
--
--   fb_site_link  FB_SITE_LINK_LIVE  read when reels, captions and the join page are built
--   join_link     JOIN_LINK_LIVE     read when the join page and captions are built
--   payments      PAYMENTS_LIVE      read by order-confirm on every call (switch_on below)
--   list_mail     LIST_MAIL_LIVE     read when the site and join pages are built, and by web-lead
--   import_write  (OPS-15 D2)        read by the console's results import on every write
--
-- Until each build reads this table (docs/plans/OPS15C_SWITCH_READERS.md), the value in code still rules a build;
-- the console shows both and says "takes effect at the next publish".

CREATE TABLE IF NOT EXISTS public.operator_switches (
  key        text PRIMARY KEY CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'import_write')),
  is_on      boolean NOT NULL DEFAULT false,
  changed_at timestamptz,
  changed_by text
);
INSERT INTO public.operator_switches (key) VALUES ('fb_site_link'), ('join_link'), ('payments'), ('list_mail'), ('import_write')
  ON CONFLICT (key) DO NOTHING;
ALTER TABLE public.operator_switches ENABLE ROW LEVEL SECURITY;   -- no policy: no client key reads or writes it
REVOKE ALL ON public.operator_switches FROM PUBLIC, anon, authenticated;

-- For server code (order-confirm, the import): is this switch on? An unknown key is off.
CREATE OR REPLACE FUNCTION public.switch_on(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT coalesce((SELECT s.is_on FROM public.operator_switches s WHERE s.key = p_key), false)
$f$;
REVOKE ALL ON FUNCTION public.switch_on(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.switch_on(text) TO service_role;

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
                              ORDER BY array_position(ARRAY['fb_site_link', 'join_link', 'payments', 'list_mail', 'import_write'], s.key))
               FROM public.operator_switches s),
    'links_today', v_links);
END $f$;

-- The check that may refuse a turn-on is console-pro's (p_checked = it ran and passed). The database still
-- refuses a turn-on that console-pro did not vouch for, and asks a reason for every change.
CREATE OR REPLACE FUNCTION public.console_switch_set(p_operator uuid, p_key text, p_on boolean, p_checked boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_by text := 'console:' || upper(left(p_operator::text, 8)); v_was boolean;
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  SELECT s.is_on INTO v_was FROM public.operator_switches s WHERE s.key = p_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such switch.'; END IF;
  IF p_on IS NULL THEN RAISE EXCEPTION 'Say on or off.'; END IF;
  IF p_on AND p_checked IS NOT TRUE THEN RAISE EXCEPTION 'The switch stays off: its launch check did not pass.'; END IF;
  IF v_was = p_on THEN RAISE EXCEPTION 'The switch is already %.', CASE WHEN p_on THEN 'on' ELSE 'off' END; END IF;
  UPDATE public.operator_switches SET is_on = p_on, changed_at = now(), changed_by = v_by WHERE key = p_key;
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
    VALUES (p_operator, 'switch_changed', p_key, trim(p_reason), jsonb_build_object('on', p_on, 'was', v_was));
  RETURN public.console_switches(p_operator);
END $f$;
REVOKE ALL ON FUNCTION public.console_switches(uuid), public.console_switch_set(uuid, text, boolean, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.console_switches(uuid), public.console_switch_set(uuid, text, boolean, boolean, text) TO service_role;

-- ROLLBACK: DROP FUNCTION public.console_switch_set(uuid, text, boolean, boolean, text), public.console_switches(uuid), public.switch_on(text);
--   DROP TABLE public.operator_switches;   (operator_log rows stay)
