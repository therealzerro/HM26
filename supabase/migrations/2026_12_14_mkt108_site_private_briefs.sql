-- MKT-108 — the morning Pro Brief, stored privately for the /pro/ page.
-- STATUS: APPLIED 2026-12-14 as mkt108_site_private_briefs.
--
-- Why: the "What members got on {date}" block must show the MORNING Pro Brief
-- (Midday, Evening and All-Day, six numbers each). The public reel bucket only
-- ever held a later-state brief, and anything in it is readable the moment it
-- is uploaded. This table is written by the daily run with the service role
-- and read by nobody else. The site build sees a brief only through the view,
-- and the view returns a day only after ALL THREE of its boards are released.
--
-- Size: one PNG a day, about 0.3–0.9 MB. Rows older than 30 days may be
-- deleted by hand; nothing deletes them automatically (no scheduled jobs).

CREATE TABLE public.site_private_briefs (
  board_date date PRIMARY KEY,
  png        bytea NOT NULL CHECK (octet_length(png) BETWEEN 1000 AND 4000000),
  variant    text  NOT NULL DEFAULT 'pro_framed',
  stored_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.site_private_briefs ENABLE ROW LEVEL SECURITY;   -- no policies: no client role can read or write
REVOKE ALL ON public.site_private_briefs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_private_briefs TO service_role;

-- The newest brief of the last 8 days whose three boards are all released.
CREATE VIEW public.site_public_pro_brief
WITH (security_invoker = false) AS
SELECT b.board_date, encode(b.png, 'base64') AS png_base64, b.stored_at
FROM public.site_private_briefs b
WHERE b.board_date >= (now() AT TIME ZONE 'America/New_York')::date - 8
  AND public.site_board_released(b.board_date, 'allday')
  AND public.site_board_released(b.board_date, 'midday')
  AND public.site_board_released(b.board_date, 'evening')
ORDER BY b.board_date DESC
LIMIT 1;
REVOKE ALL ON public.site_public_pro_brief FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_public_pro_brief TO site_build;

-- ROLLBACK:
-- DROP VIEW IF EXISTS public.site_public_pro_brief;
-- DROP TABLE IF EXISTS public.site_private_briefs;
