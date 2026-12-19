-- OPEN-TIMES-1 section 5 (Ledger 12/19 5:25 AM ET): L1 goes at 9:30 AM, or 10 minutes after the first All-Day Free caption copy, whichever is later.
-- DRAFT: not applied; applying it is the operator's own word. Needs 2026_12_19_l1_delay.sql (live) and 2026_12_19_open_times.sql (board_opens_at). Safe to run twice.
-- Only the time changes. 9:30 is read from the one clock (board_opens_at), never typed here. No minute is added to it: the board counts as open AT 9:30:00
-- (site_board_released is now() >= the time), the wait ends by the same database clock, and the board is read after it has ended.
-- NO TIMER (OPS-01): nothing in the database starts anything.
CREATE OR REPLACE FUNCTION public.list_mail_teaser_arm() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
DECLARE v_day date := (now() AT TIME ZONE 'America/New_York')::date; v_due timestamptz; v_new uuid;
BEGIN
  v_due := greatest(now() + interval '10 minutes', public.board_opens_at(v_day, 'allday', 'free'));
  INSERT INTO public.list_mail_teasers (day_et, due_at, next_at) VALUES (v_day, v_due, v_due) ON CONFLICT (day_et) DO NOTHING RETURNING ticket INTO v_new;
  RETURN jsonb_build_object('ticket', v_new, 'teaser', public.list_mail_teaser_view());   -- a ticket only for the copy that wrote the row
END $f$;
-- A copy made earlier on the day this is applied keeps its place and moves to the new time.
UPDATE public.list_mail_teasers t SET due_at = greatest(t.due_at, public.board_opens_at(t.day_et, 'allday', 'free')), next_at = greatest(t.next_at, public.board_opens_at(t.day_et, 'allday', 'free'))
 WHERE t.state = 'waiting' AND t.fails = 0 AND t.sent_at IS NULL AND t.day_et = (now() AT TIME ZONE 'America/New_York')::date;
REVOKE ALL ON FUNCTION public.list_mail_teaser_arm() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_mail_teaser_arm() TO service_role;
NOTIFY pgrst, 'reload schema';
-- ROLLBACK: run list_mail_teaser_arm again from 2026_12_19_l1_delay.sql.
