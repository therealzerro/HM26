-- L1-CONSENT-2 (Ledger 12/18 7:15 PM ET, the operator's ruling of 7:09 PM): the people who saw one of the three "we'll write when the daily
-- board email starts" sentences get L1 once. The sentence each saw is already on the row (consent_text_version). This notes, on the same row,
-- that L1 went to them under that ruling. DRAFT: not applied; applying it is the operator's own word.
-- Safe before or after the list-mail deploy: without it L1 still goes, and run late it fills the rows already sent.
ALTER TABLE public.web_leads ADD COLUMN IF NOT EXISTS l1_ruling text;   -- null = the sentence itself named the email, or L1 has not gone

CREATE OR REPLACE FUNCTION public.web_lead_l1_ruling() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  UPDATE public.web_leads l SET l1_ruling = 'operator 2026-12-18 19:09 ET'
   WHERE l.id = NEW.lead_id AND l.l1_ruling IS NULL AND l.cadence_chosen_at IS NULL
     AND l.consent_text_version IN ('join-2026-12-17a', 'site-2026-12-17a', 'login-2026-12-17a');
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.web_lead_l1_ruling() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS list_mail_l1_ruling ON public.list_mail_sends;
CREATE TRIGGER list_mail_l1_ruling AFTER UPDATE OF status ON public.list_mail_sends
  FOR EACH ROW WHEN (NEW.mail_id = 'L1' AND NEW.status = 'sent' AND NEW.lead_id IS NOT NULL) EXECUTE FUNCTION public.web_lead_l1_ruling();
UPDATE public.web_leads l SET l1_ruling = 'operator 2026-12-18 19:09 ET'
 WHERE l.l1_ruling IS NULL AND l.cadence_chosen_at IS NULL AND l.consent_text_version IN ('join-2026-12-17a', 'site-2026-12-17a', 'login-2026-12-17a')
   AND EXISTS (SELECT 1 FROM public.list_mail_sends s WHERE s.lead_id = l.id AND s.mail_id = 'L1' AND s.status = 'sent');
-- ROLLBACK: DROP TRIGGER list_mail_l1_ruling ON public.list_mail_sends; DROP FUNCTION public.web_lead_l1_ruling(); ALTER TABLE public.web_leads DROP COLUMN l1_ruling;
