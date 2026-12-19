-- L1-DELAY-1 checks. Each step in its own transaction, so now() moves.
\set ON_ERROR_STOP 1
CREATE OR REPLACE FUNCTION pg_temp.t() RETURNS uuid LANGUAGE sql AS 'SELECT ticket FROM public.list_mail_teasers ORDER BY copied_at DESC LIMIT 1';
CREATE OR REPLACE FUNCTION pg_temp.chk(ok boolean, what text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'delay check failed: %', what; END IF; RETURN NULL; END $$;
\o /dev/null
SELECT pg_temp.chk(list_mail_teaser_view() IS NULL, 'nothing before the first copy');
SELECT pg_temp.chk(list_mail_teaser_arm()->>'ticket' IS NOT NULL, 'the first copy opens the wait');
SELECT pg_temp.chk((SELECT due_at = greatest(copied_at + interval '10 minutes', (day_et + time '08:46') AT TIME ZONE 'America/New_York') FROM list_mail_teasers), 'ten minutes, and not before the board is open to Free');
CREATE TEMP TABLE was AS SELECT * FROM list_mail_teasers;
SELECT pg_temp.chk(j->>'ticket' IS NULL AND j->'teaser'->>'state' = 'waiting', 'a second copy opens nothing') FROM (SELECT list_mail_teaser_arm() j) x;
SELECT pg_temp.chk((SELECT count(*) FROM list_mail_teasers) = 1 AND NOT EXISTS (SELECT * FROM was EXCEPT SELECT * FROM list_mail_teasers), 'and changes nothing');
SELECT pg_temp.chk(j->>'do' = 'wait' AND (j->>'seconds')::int > 0, 'not yet') FROM (SELECT list_mail_teaser_tick(pg_temp.t()) j) x;
SELECT pg_temp.chk(list_mail_teaser_tick(gen_random_uuid())->>'do' = 'stop', 'a made-up ticket opens nothing');
SELECT pg_temp.chk(list_mail_teaser_lost() IS NULL, 'a wait that is alive is left alone');
UPDATE list_mail_teasers SET beat_at = now() - interval '4 minutes';
SELECT pg_temp.chk(list_mail_teaser_lost() = pg_temp.t(), 'a quiet one is taken up');
SELECT pg_temp.chk(list_mail_teaser_lost() IS NULL, 'once');
-- its time: handed out once
UPDATE list_mail_teasers SET due_at = now() - interval '1 second', next_at = now() - interval '1 second';
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'send', 'due');
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'stop', 'not twice');
SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'sent', true, false, '') = false, 'done');
SELECT pg_temp.chk(v->>'state' = 'sent' AND v->>'sent_at' IS NOT NULL, 'says sent') FROM (SELECT list_mail_teaser_view() v) x;
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'stop' AND list_mail_teaser_arm()->>'ticket' IS NULL, 'nothing after it, also on a later copy');
-- failed: one more try a minute later, never a third
UPDATE list_mail_teasers SET state = 'waiting', sent_at = NULL, next_at = now();
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'send', 'first try');
SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'failed', false, true, 'refused'), 'one more');
SELECT pg_temp.chk((list_mail_teaser_view()->>'again')::boolean AND list_mail_teaser_tick(pg_temp.t())->>'do' = 'wait', 'a minute later');
UPDATE list_mail_teasers SET next_at = now();
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'send', 'second try');
SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'failed', false, true, 'refused') = false, 'never a third'); SELECT pg_temp.chk((SELECT state = 'failed' AND fails = 2 FROM list_mail_teasers), 'never a third: stored');
-- may have gone: no second try. Broken off in the middle: one more try, then failed.
UPDATE list_mail_teasers SET state = 'sending', fails = 0, taken_at = now();
SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'failed', true, false, 'no answer') = false, 'some have it, said so'); SELECT pg_temp.chk((SELECT state = 'sent' AND partly FROM list_mail_teasers), 'some have it, said so: stored');
UPDATE list_mail_teasers SET state = 'sending', fails = 0, sent_at = NULL, partly = false, taken_at = now() - interval '7 minutes', beat_at = now() - interval '7 minutes';
SELECT pg_temp.chk(list_mail_teaser_lost() = pg_temp.t(), 'a send that broke off is found'); SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'send', 'counted as the first'); SELECT pg_temp.chk((SELECT fails = 1 FROM list_mail_teasers), 'counted as the first: stored');
UPDATE list_mail_teasers SET taken_at = now() - interval '7 minutes'; SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'stop', 'twice is the end'); SELECT pg_temp.chk((SELECT state = 'failed' FROM list_mail_teasers), 'twice is the end: stored');
-- more than an hour late, or the next day: not sent
UPDATE list_mail_teasers SET state = 'waiting', fails = 0, why = NULL, due_at = now() - interval '61 minutes'; SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'stop', 'late'); SELECT pg_temp.chk((SELECT state = 'failed' AND why = 'late' FROM list_mail_teasers), 'late: stored');
UPDATE list_mail_teasers SET state = 'waiting', due_at = now(), day_et = day_et - 1; SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'stop', 'yesterday''s'); SELECT pg_temp.chk(list_mail_teaser_view() IS NULL, 'not shown today');
-- out of time with people left: goes on, and it is no failure
UPDATE list_mail_teasers SET state = 'sending', fails = 0, day_et = day_et + 1, taken_at = now(); SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'more', true, false, ''), 'goes on'); SELECT pg_temp.chk((SELECT state = 'waiting' AND fails = 0 AND sent_at IS NOT NULL FROM list_mail_teasers), 'goes on: stored');
SELECT pg_temp.chk(list_mail_teaser_tick(pg_temp.t())->>'do' = 'send', 'at once'); SELECT pg_temp.chk(list_mail_teaser_end(pg_temp.t(), 'none', false, false, 'nobody') = false, 'sent stays sent'); SELECT pg_temp.chk((SELECT state = 'sent' FROM list_mail_teasers), 'sent stays sent: stored');
-- closed to browsers
SELECT pg_temp.chk((SELECT count(*) FROM pg_proc p WHERE proname LIKE 'list_mail_teaser%' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) = 0 AND (SELECT count(*) FROM pg_proc WHERE proname LIKE 'list_mail_teaser%') = 5, 'functions closed');
SELECT pg_temp.chk(NOT has_table_privilege('anon', 'public.list_mail_teasers', 'SELECT') AND NOT has_table_privilege('authenticated', 'public.list_mail_teasers', 'SELECT'), 'table closed');
\o
SELECT 'delay checks: ok';
