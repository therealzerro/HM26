-- L1-DELAY-1 (Ledger 12/19 4:25 AM ET, the operator's word 4:20 AM): the board teaser goes 10 minutes after the first copy of the day's All-Day Free caption.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_18_mail2_list_mail.sql (live). Then the function list-mail, then the console.
--   list_mail_teasers       one row a day: when it was copied, when it goes, how it stands. No address, no count.
--   list_mail_teaser_arm    the first copy of the day writes the row; every later copy reads it and changes nothing.
--   list_mail_teaser_tick   the only way to a send: hands it out once, at its time or after, never more than an hour late, never on another day.
--   list_mail_teaser_end    how the send went. A failure is tried once more, a minute later, and then never again.
--   list_mail_teaser_view   today's row for the caption card.
-- NO TIMER (OPS-01): nothing in the database starts anything. The function waits, in short links, because he pressed Copy.
-- Who gets an email, the switches and the caps are as before: list_mail_claim is asked for each person at the moment of sending.

CREATE TABLE IF NOT EXISTS public.list_mail_teasers (
  day_et    date PRIMARY KEY,
  ticket    uuid NOT NULL DEFAULT gen_random_uuid(),   -- what one link of the wait hands to the next; it opens only this day's own send
  copied_at timestamptz NOT NULL DEFAULT now(),
  due_at    timestamptz NOT NULL,
  next_at   timestamptz NOT NULL,
  beat_at   timestamptz NOT NULL DEFAULT now(),        -- the last sign of the wait being alive
  state     text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sending', 'sent', 'none', 'failed')),
  fails     int NOT NULL DEFAULT 0 CHECK (fails BETWEEN 0 AND 2),
  taken_at  timestamptz,
  sent_at   timestamptz,
  partly    boolean NOT NULL DEFAULT false,
  why       text
);
ALTER TABLE public.list_mail_teasers ENABLE ROW LEVEL SECURITY;   -- no policy: no browser role reads or writes it
REVOKE ALL ON public.list_mail_teasers FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_mail_teaser_view() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $f$
  SELECT jsonb_build_object('state', t.state, 'due_at', t.due_at, 'sent_at', t.sent_at, 'again', t.state = 'waiting' AND t.fails > 0, 'partly', t.partly, 'why', t.why)
    FROM public.list_mail_teasers t WHERE t.day_et = (now() AT TIME ZONE 'America/New_York')::date;
$f$;

-- 8:46 AM: the All-Day board opens to Free at 8:45 (site_board_released). Before that the email has no board to show, so an earlier copy waits for it.
CREATE OR REPLACE FUNCTION public.list_mail_teaser_arm() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_due timestamptz; v_new uuid;
BEGIN
  v_due := greatest(now() + interval '10 minutes', (v_day + time '08:46') AT TIME ZONE 'America/New_York');
  INSERT INTO public.list_mail_teasers (day_et, due_at, next_at) VALUES (v_day, v_due, v_due) ON CONFLICT (day_et) DO NOTHING RETURNING ticket INTO v_new;
  RETURN jsonb_build_object('ticket', v_new, 'teaser', public.list_mail_teaser_view());   -- a ticket only for the copy that wrote the row
END $f$;

-- The wait is alive if it was heard from in the last three minutes. If not, the next look at the page takes it up again: this hands over the ticket once for that.
CREATE OR REPLACE FUNCTION public.list_mail_teaser_lost() RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $f$
  UPDATE public.list_mail_teasers t SET beat_at = now() WHERE t.day_et = (now() AT TIME ZONE 'America/New_York')::date AND t.beat_at < now() - interval '3 minutes'
     AND (t.state = 'waiting' OR (t.state = 'sending' AND t.taken_at < now() - interval '6 minutes')) RETURNING t.ticket;
$f$;

CREATE OR REPLACE FUNCTION public.list_mail_teaser_tick(p_ticket uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE t public.list_mail_teasers%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.list_mail_teasers x WHERE x.ticket = p_ticket FOR UPDATE;
  IF NOT FOUND OR t.state IN ('sent', 'none', 'failed') THEN RETURN jsonb_build_object('do', 'stop'); END IF;
  IF t.state = 'sending' THEN
    IF t.taken_at > now() - interval '6 minutes' THEN RETURN jsonb_build_object('do', 'stop'); END IF;   -- somebody is sending it
    IF t.fails >= 1 THEN UPDATE public.list_mail_teasers SET state = CASE WHEN sent_at IS NULL THEN 'failed' ELSE 'sent' END, partly = sent_at IS NOT NULL, fails = 2, why = 'lost' WHERE ticket = p_ticket; RETURN jsonb_build_object('do', 'stop'); END IF;
    UPDATE public.list_mail_teasers SET fails = 1 WHERE ticket = p_ticket;                                -- it broke off: this is the one more try
  END IF;
  IF t.day_et <> (now() AT TIME ZONE 'America/New_York')::date OR now() > t.due_at + interval '1 hour' THEN
    UPDATE public.list_mail_teasers SET state = CASE WHEN sent_at IS NULL THEN 'failed' ELSE 'sent' END, partly = sent_at IS NOT NULL, why = 'late' WHERE ticket = p_ticket; RETURN jsonb_build_object('do', 'stop');
  END IF;
  IF t.state = 'waiting' AND now() < t.next_at THEN
    UPDATE public.list_mail_teasers SET beat_at = now() WHERE ticket = p_ticket;
    RETURN jsonb_build_object('do', 'wait', 'seconds', ceil(extract(epoch FROM t.next_at - now())));
  END IF;
  UPDATE public.list_mail_teasers SET state = 'sending', taken_at = now(), beat_at = now() WHERE ticket = p_ticket;
  RETURN jsonb_build_object('do', 'send', 'day', t.day_et);
END $f$;

-- p_result  sent    everybody it was for has it           none    nothing to send: p_why says why (off, nobody, cap)
--           more    out of time, go on at once (no failure)  failed  p_again = it is certain that those left out got nothing, so one more try may be made
CREATE OR REPLACE FUNCTION public.list_mail_teaser_end(p_ticket uuid, p_result text, p_some boolean, p_again boolean, p_why text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE t public.list_mail_teasers%ROWTYPE; v_some boolean;
BEGIN
  SELECT * INTO t FROM public.list_mail_teasers x WHERE x.ticket = p_ticket FOR UPDATE;
  IF NOT FOUND OR t.state <> 'sending' THEN RETURN false; END IF;
  v_some := p_some OR t.sent_at IS NOT NULL;
  IF p_result = 'more' OR (p_result = 'failed' AND p_again AND t.fails = 0) THEN
    UPDATE public.list_mail_teasers SET state = 'waiting', next_at = CASE WHEN p_result = 'more' THEN now() ELSE now() + interval '1 minute' END, beat_at = now(),
           fails = t.fails + CASE WHEN p_result = 'more' THEN 0 ELSE 1 END, sent_at = CASE WHEN v_some THEN coalesce(t.sent_at, now()) END, why = left(p_why, 40) WHERE ticket = p_ticket;
    RETURN true;   -- go on
  END IF;
  UPDATE public.list_mail_teasers SET state = CASE WHEN v_some THEN 'sent' WHEN p_result IN ('sent', 'none') THEN 'none' ELSE 'failed' END, sent_at = CASE WHEN v_some THEN coalesce(t.sent_at, now()) END,
         partly = v_some AND p_result = 'failed', fails = t.fails + CASE WHEN p_result = 'failed' THEN 1 ELSE 0 END, why = left(p_why, 40) WHERE ticket = p_ticket;
  RETURN false;
END $f$;

REVOKE ALL ON FUNCTION public.list_mail_teaser_view(), public.list_mail_teaser_arm(), public.list_mail_teaser_lost(), public.list_mail_teaser_tick(uuid), public.list_mail_teaser_end(uuid, text, boolean, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_mail_teaser_view(), public.list_mail_teaser_arm(), public.list_mail_teaser_lost(), public.list_mail_teaser_tick(uuid), public.list_mail_teaser_end(uuid, text, boolean, boolean, text) TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: deploy the list-mail of before, then DROP FUNCTION the five above; DROP TABLE public.list_mail_teasers.
