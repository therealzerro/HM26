# MAIL-1 — the trigger plan (files only; nothing sends)

Order: LEDGER — ORDER MAIL-1, 12/15 8:16 PM ET, with OPS-14 (e). Code: `lib/mail1.ts` (the 21 emails), `lib/mail1Plan.ts` (this plan, pure), tests `__tests__/mail1.test.ts`, previews `docs/mail1/` (`npx tsx scripts/mail1-previews.ts`).

## No timer (OPS-01)

Each send would be fired by an operator action that already exists, at its end, for **today (Eastern) only**:

| Operator action | Emails |
|---|---|
| Morning post, Pro boards (Daily Workflow) | P1 to Pro |
| Morning post, All-Day | F1 to Free; the next L to leads |
| Evening results import | W to members in a Pro week (days 1, 3, 5, the day before the end, the day after), otherwise B every third day |
| Sunday import | P2 to Pro (and to anyone on "weekly") |

**A missed day is skipped, never sent late.** `planRun` refuses any day but today. If a post or an import is late, that day's mail is simply not sent.

## Caps (OPS-14 e)

- One shared cap of 300 a day: sign-in links first, then welcome, then the board.
- 100 are kept for sign-in, so list mail stops at **200** (`LIST_DAY_CAP`).
- At 200 the run **stops and reports** how many were not sent. Nothing is queued to the next day.
- At most two emails a day to one address. Pro-week mail replaces benefit mail while the week runs.
- Lead taper: 14 days with no click → Tuesday and Friday only; 30 days → L7 once, then stop.
- Email settings: daily, weekly (Sunday only) or stop.

## Off until Ledger says

`MAIL1_ON` is all false: L, F1, B, W, P1, P2. No list email names any sender but an address on `news.hitmasterzk.com` (the builder throws otherwise). That subdomain is not set up yet.

## Gates before any send (unchanged)

1. A list sender on `news.` with its own approval.
2. The postal address.
3. Unsubscribe and delete working.
4. The real domain.
5. The operator's go.

The builder throws without an unsubscribe link, an email-settings link, a postal address or a list sender.

## Built by MAIL-2 (12/18, branch `mail-2`; not applied, not deployed, every kind still off)

- The sender: `supabase/functions/list-mail` (`status`, `test` to the operator's own address only, `run` for one trigger, today only).
- The settings page (every day, Sundays only, stop) on the same signed link as unsubscribe.
- Each recipient's state: cadence, last click, rotation place (migration `2026_12_18_mail2_list_mail.sql`).
- The hook at the end of each operator action: the logged hand-off (`allday_post`, `pro_post`) and the results import (`evening_import`, `sunday_import`). No timer.
- The console's LIST tab panel: counts only, and "Send me a test".

Still refusing to build (nothing feeds them yet): P2, N1, B1, and the emails about tools that are not live (B4, B5, W1, W3).

## DNS for the list sender: NEVER EDIT these three records

They prove `news.` to the mail service. They were set by the operator. Nothing in this repo creates, changes or removes a DNS record; reading them is all a check may do.

| Name | Type | What it is |
|---|---|---|
| `news` | TXT | the mail service's ownership code |
| `brevo1._domainkey.news` | CNAME | signing key 1 |
| `brevo2._domainkey.news` | CNAME | signing key 2 |

The sign-in sender's records on `mail.` are separate and equally hands-off.
