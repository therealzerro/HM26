-- OPEN-TIMES-1 section 5: when L1 is due. board_opens_at is a stand-in here, so both sides of the opening can be tried at any hour of the day.
\set ON_ERROR_STOP 1
CREATE OR REPLACE FUNCTION pg_temp.chk(ok boolean, what text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'open times mail check failed: %', what; END IF; RETURN NULL; END $$;
\o /dev/null
TRUNCATE list_mail_teasers;
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT CASE WHEN p_scope = 'allday' AND p_tier = 'free' THEN now() + interval '3 hours' END $$;
SELECT pg_temp.chk(list_mail_teaser_arm()->>'ticket' IS NOT NULL, 'an early copy');
SELECT pg_temp.chk((SELECT due_at = copied_at + interval '3 hours' AND next_at = due_at FROM list_mail_teasers), 'waits for the opening, to the second, with no minute added');
TRUNCATE list_mail_teasers;
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT now() + interval '9 minutes' $$;
SELECT list_mail_teaser_arm(); SELECT pg_temp.chk((SELECT due_at = copied_at + interval '10 minutes' FROM list_mail_teasers), 'a copy just before the opening: ten minutes');
TRUNCATE list_mail_teasers;
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT now() - interval '5 hours' $$;
SELECT list_mail_teaser_arm(); SELECT pg_temp.chk((SELECT due_at = copied_at + interval '10 minutes' FROM list_mail_teasers), 'a late copy: ten minutes');
CREATE OR REPLACE FUNCTION public.board_opens_at(p_date date, p_scope text, p_tier text) RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT (p_date + time '23:59:59') AT TIME ZONE 'America/New_York' $$;
SELECT pg_temp.chk(NOT has_function_privilege('anon', 'public.list_mail_teaser_arm()', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.list_mail_teaser_arm()', 'EXECUTE'), 'closed to browsers');
\o
SELECT 'open times mail checks: ok (a waiting copy moves when the file runs again)';
