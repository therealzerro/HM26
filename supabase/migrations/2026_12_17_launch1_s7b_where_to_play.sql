-- LAUNCH-1 section 7b — the one "Where to play" link (Ledger 12/16 7:07 PM ET, operator's word; replaces the per-state 7:05 PM comment).
-- DRAFT, NOT APPLIED. Applying it is the operator's word (PUBLISH BATCH). Needs OPS-13 (operator_log, console_require_operator), applied.
--
-- What it adds:
--   where_to_play               ONE settings row: link, button words, on/off, paid box, last changed and by whom. No browser grant.
--   member_where_to_play()      a signed-in member reads the link, only while it is on and set. Signed out: nothing.
--   console_where_to_play       the operator reads the row (console-pro).
--   console_where_to_play_set   the operator changes it AND writes operator_log in the SAME transaction; a reason is required.
-- Off by default: until the operator enters a link and turns it on, members see only the lottery's own "Prizes and rules" link.
-- The rules (https only, never our own domains) are kept here as well as in console-pro, so neither is the only guard.
-- The button words are checked against the join word list in console-pro (supabase/functions/_shared/wherePlay.ts).

CREATE TABLE IF NOT EXISTS public.where_to_play (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  url         text CHECK (url IS NULL OR (url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:[0-9]+)?([/?#][^[:space:]]*)?$' AND length(url) <= 500)),
  words       text NOT NULL DEFAULT 'Where to play online' CHECK (length(btrim(words)) BETWEEN 3 AND 40),
  is_on       boolean NOT NULL DEFAULT false,
  paid        boolean NOT NULL DEFAULT false,
  changed_at  timestamptz,
  changed_by  uuid,
  CHECK (NOT is_on OR url IS NOT NULL)
);
INSERT INTO public.where_to_play (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.where_to_play ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.where_to_play FROM PUBLIC, anon, authenticated;

-- Our own domains: the search site, join page, web app, console, their test hosts, and the database's own host.
CREATE OR REPLACE FUNCTION public.where_to_play_own_host(p_url text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $f$
  SELECT lower(substring(p_url from '^https://([^/:?#]+)')) ~ '(^|\.)(hitmasterzk[a-z0-9-]*\.(com|pages\.dev)|hitmaster[a-z0-9-]*\.(com|app|net|org|io|dev)|supabase\.(co|in))$';
$f$;

CREATE OR REPLACE FUNCTION public.member_where_to_play() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('url', w.url, 'words', w.words, 'paid', w.paid)
  FROM public.where_to_play w
  WHERE auth.uid() IS NOT NULL AND w.is_on AND w.url IS NOT NULL AND NOT public.where_to_play_own_host(w.url);
$f$;

CREATE OR REPLACE FUNCTION public.console_where_to_play(p_operator uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  PERFORM public.console_require_operator(p_operator);
  RETURN (SELECT jsonb_build_object('url', w.url, 'words', w.words, 'on', w.is_on, 'paid', w.paid, 'changed_at', w.changed_at,
                 'changed_by', CASE WHEN w.changed_by IS NULL THEN NULL ELSE upper(left(w.changed_by::text, 8)) END)
          FROM public.where_to_play w);
END $f$;

CREATE OR REPLACE FUNCTION public.console_where_to_play_set(p_operator uuid, p_url text, p_words text, p_on boolean, p_paid boolean, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_url text := nullif(btrim(coalesce(p_url, '')), ''); v_words text := btrim(coalesce(p_words, ''));
BEGIN
  PERFORM public.console_require_operator(p_operator);
  IF length(btrim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'; END IF;
  IF p_on IS NULL OR p_paid IS NULL THEN RAISE EXCEPTION 'On or off, and the paid box, must be set.'; END IF;
  IF v_url IS NOT NULL AND v_url !~ '^https://' THEN RAISE EXCEPTION 'Only an https link is allowed.'; END IF;
  IF v_url IS NOT NULL AND public.where_to_play_own_host(v_url) THEN RAISE EXCEPTION 'A link to our own site or app is refused.'; END IF;
  IF p_on AND v_url IS NULL THEN RAISE EXCEPTION 'Enter the link before turning it on.'; END IF;
  IF length(v_words) < 3 OR length(v_words) > 40 THEN RAISE EXCEPTION 'The button words must be 3 to 40 characters.'; END IF;
  UPDATE public.where_to_play SET url = v_url, words = v_words, is_on = p_on, paid = p_paid, changed_at = now(), changed_by = p_operator WHERE id;
  -- The link itself goes in the log: it is the operator's own setting, not a member's detail.
  INSERT INTO public.operator_log (operator_id, action, target, reason, meta)
  VALUES (p_operator, 'where_to_play_changed', NULL, btrim(p_reason), jsonb_build_object('url', v_url, 'words', v_words, 'on', p_on, 'paid', p_paid));
  RETURN public.console_where_to_play(p_operator);
END $f$;

REVOKE ALL ON FUNCTION public.where_to_play_own_host(text), public.member_where_to_play(), public.console_where_to_play(uuid),
  public.console_where_to_play_set(uuid, text, text, boolean, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_where_to_play() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.where_to_play_own_host(text), public.console_where_to_play(uuid),
  public.console_where_to_play_set(uuid, text, text, boolean, boolean, text) TO service_role;

-- CHECK AFTER APPLYING (read-only):
--   SELECT url, words, is_on, paid FROM public.where_to_play;          -- one row: NULL, 'Where to play online', false, false
--   signed in as a member: SELECT public.member_where_to_play();       -- NULL while off
--   as anon: SELECT public.member_where_to_play();                     -- permission denied
-- ROLLBACK
--   DROP FUNCTION public.console_where_to_play_set(uuid, text, text, boolean, boolean, text), public.console_where_to_play(uuid),
--     public.member_where_to_play(), public.where_to_play_own_host(text);
--   DROP TABLE public.where_to_play;
