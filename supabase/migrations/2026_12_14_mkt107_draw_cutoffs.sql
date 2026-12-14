-- MKT-107 — bet cutoffs, as relayed by Ledger from the operator's list
-- (captured 2026-12-13 about 11:20 PM Eastern; every time is EASTERN).
--
-- STATUS: DRAFT. NOT APPLIED.
--
-- These are BET CUTOFF times, not draw times. Where the list gave two times
-- for one draw, the EARLIER is stored. They are used for ONE thing: deciding
-- whether a board was set before the day's draws (the stamp). They are never
-- printed on the site, as draw times, cutoff times or anything else.
-- One row per draw. `name` is the draw's name as the list gave it (NULL where
-- it gave none); Texas "Midday / Day" is one draw under two names.
-- The operator corrects a row here, not in code. Puerto Rico is not a stream
-- on record and has no row.
CREATE TABLE IF NOT EXISTS public.draw_cutoffs (
  stream     text    NOT NULL,
  name       text,
  cutoff_et  time    NOT NULL,
  no_sunday  boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream, cutoff_et)
);
ALTER TABLE public.draw_cutoffs ENABLE ROW LEVEL SECURITY;   -- no policy: the public key reads nothing
REVOKE ALL ON public.draw_cutoffs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.draw_cutoffs TO site_build;

INSERT INTO public.draw_cutoffs (stream, name, cutoff_et, no_sunday) VALUES
  ('TN', 'Morning', TIME '09:48', true),
  ('TX', 'Morning', TIME '10:30', true),
  ('GA', 'Midday', TIME '12:00', false),
  ('OH', 'Midday', TIME '12:05', false),
  ('SC', 'Midday', TIME '12:25', true),
  ('MI', 'Midday', TIME '12:29', false),
  ('NJ', 'Midday', TIME '12:33', false),
  ('ME,NH,VT', 'Midday', TIME '12:40', false),
  ('IA', 'Midday', TIME '12:40', false),
  ('PA', 'Midday', TIME '12:45', false),
  ('TN', 'Midday', TIME '12:48', true),
  ('IN', 'Midday', TIME '12:50', false),
  ('TX', 'Midday / Day', TIME '12:57', true),
  ('KY', 'Midday', TIME '13:00', false),
  ('FL', 'Midday', TIME '13:00', false),
  ('IL', 'Midday', TIME '13:15', false),
  ('DE', 'Midday', TIME '13:20', false),
  ('MO', 'Midday', TIME '13:25', false),
  ('CT', 'Midday', TIME '13:25', false),
  ('DC', 'Midday', TIME '13:29', false),
  ('AZ', NULL, TIME '13:29', false),
  ('VA', 'Midday', TIME '13:33', false),
  ('AR', 'Midday', TIME '13:35', true),
  ('KS', 'Midday', TIME '13:39', false),
  ('ON', 'Midday', TIME '13:40', false),
  ('NY', 'Midday', TIME '13:55', false),
  ('WI', 'Midday', TIME '14:09', false),
  ('NC', 'Midday', TIME '14:25', false),
  ('NM', 'Midday', TIME '14:40', false),
  ('MS', 'Midday', TIME '14:55', false),
  ('CO', 'Midday', TIME '15:10', false),
  ('ID', 'Midday', TIME '15:34', false),
  ('CA', 'Midday', TIME '15:40', false),
  ('SC', 'Evening', TIME '18:25', false),
  ('ME,NH,VT', 'Evening', TIME '18:25', false),
  ('WV', 'Evening', TIME '18:29', true),
  ('TX', 'Evening', TIME '18:30', true),
  ('GA', 'Evening', TIME '18:30', false),
  ('PA', 'Evening', TIME '18:37', false),
  ('TN', 'Evening', TIME '18:48', false),
  ('MI', 'Evening', TIME '18:48', false),
  ('MN', 'Evening', TIME '18:50', false),
  ('OH', 'Evening', TIME '19:05', false),
  ('DE', 'Evening', TIME '19:10', false),
  ('DC', 'Evening', TIME '19:29', false),
  ('AR', 'Evening', TIME '19:35', false),
  ('AZ', NULL, TIME '20:45', false),
  ('W.Canada', NULL, TIME '20:50', false),
  ('QC', NULL, TIME '20:50', false),
  ('IA', 'Evening', TIME '20:58', false),
  ('IN', 'Evening', TIME '20:59', false),
  ('CO', 'Night', TIME '21:10', false),
  ('CA', 'Night', TIME '21:10', false),
  ('NE', NULL, TIME '21:15', false),
  ('FL', NULL, TIME '21:15', false),
  ('ID', 'Night', TIME '21:34', false),
  ('WI', 'Night', TIME '21:39', false),
  ('OK', 'Night', TIME '21:39', false),
  ('MO', 'Night', TIME '21:39', false),
  ('KS', 'Night', TIME '21:39', false),
  ('MS', 'Night', TIME '21:55', false),
  ('IL', 'Night', TIME '21:55', false),
  ('NY', NULL, TIME '22:00', false),
  ('CT', 'Night', TIME '22:00', false),
  ('ON', 'Night', TIME '22:10', false),
  ('LA', 'Night', TIME '22:10', false),
  ('WA', 'Night', TIME '22:25', false),
  ('VA', 'Night', TIME '22:25', false),
  ('GA', 'Night', TIME '22:25', false),
  ('NJ', 'Night', TIME '22:33', false),
  ('KY', 'Night', TIME '22:35', false),
  ('NC', 'Night', TIME '22:38', false),
  ('TX', 'Night', TIME '22:42', true),
  ('DC', 'Night', TIME '23:09', false),
  ('NM', 'Night', TIME '23:10', false)
ON CONFLICT (stream, cutoff_et) DO NOTHING;

-- Rollback: DROP TABLE IF EXISTS public.draw_cutoffs;
