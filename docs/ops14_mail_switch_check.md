# OPS-14: the sign-in mail switch, one page

Files only. The operator makes every change below by hand. Nothing here is done by Claude Code, and nobody writes to either provider's support.

**What the settings must hold** (Supabase, Authentication, custom mail settings):
sender `signin@mail.hitmasterzk.com`, name `HitMaster ZK6`. Host, port, user and sending key: from the provider's own page, typed there and nowhere else. The same values live in `constants/mail.ts` (never the key).

## Before the switch

1. **Write down the Amazon host, port and sender now in that screen**, so you can go back. A saved password is not shown again: going back needs the Amazon mail password from where you keep it.
2. **Link tracking, at the provider.** Look in its transactional email settings for click tracking and turn it off. Supabase's own page says: "Email tracking in an external email provider rewrites the links in Supabase email templates, and the rewritten links don't work. Turn off email tracking in your provider." **We could not confirm that the free plan has this switch**; users on the provider's forum say it does not. "Anonymous tracking" may still rewrite the link. Test 2 settles it.
3. If the provider limits sending to known network addresses, Supabase's servers would be refused. Check that this limit is off.

## After the switch: seven tests

Use an address that was **never** verified at Amazon, and not a Microsoft 365 one for the first try.

| # | Do this | Pass | Fail means |
|---|---|---|---|
| 1 | Ask for a link | Arrives in the inbox within a minute, from `HitMaster ZK6 <signin@mail.hitmasterzk.com>` | "We couldn't send the link" = settings refused. Nothing arrives = look in the provider's log |
| 2 | Before tapping, hold the button and read the address | It starts with the project's own `supabase.co` address, and there is no added logo, footer or unsubscribe line | Any other address = the provider is rewriting the link. **Stop: do not open sign-in to the public** |
| 3 | Tap it | Signed in, Home opens | Note the line shown |
| 4 | Tap the same link again | "That link has expired or was already used. Ask for a new one." | It worked twice = stop |
| 5 | Ask for a new one, wait 65 minutes, tap | The same line as test 4 | Expiry is not one hour |
| 6 | Ask in one browser, open in another | Signed in, in the browser that opened it | Note both browsers |
| 7 | Write to `zerro@hitmasterzk.com` from that address | It reaches the mailbox | The help line in the email is wrong |

Then repeat test 1 and 3 with a Microsoft 365 address. Its scanner may open the link first and use it up; that shows as test 4's line on the **first** tap.

Replies: Supabase's pages mention no Reply-To field. If the screen has none, a reply goes to the `signin@` address, which has no mailbox. The "Need help?" line in the email covers it, as ruled 12/14.

## If test 2 fails

Do not work around it with another setting. The fix that survives link rewriting is a typed code in the email instead of a link: see `docs/ops14_link_scanner_plan.md`.

## To switch back

Put the Amazon host, port, user, password and sender `signin@auth.hitmasterzk.com` back in the same screen. Change nothing at either provider and remove no DNS record. Until Amazon lifts its test mode, that sender reaches verified addresses only, so switching back closes public sign-in.

## The hourly limit

Supabase's default with custom mail is 30 an hour for the whole project. It is an hourly limit only: nothing there enforces 300 a day.

**Proposed at launch: 50 an hour.**

- 300 a day is used up only after six hours at full flow, so one busy hour cannot spend the day.
- 30 is too tight for one post in a busy group. 100 could spend the day in three hours.
- Change it in Supabase under Authentication, Rate Limits.

What a member sees:

| What ran out | On the page today |
|---|---|
| The hourly limit, or a second request within a minute | "Too many requests. Wait a minute and try again." For the hourly limit a minute is not enough, and both arrive as the same error, so the page cannot tell them apart. |
| The 300 a day, if the provider refuses | "We couldn't send the link. Try again in a minute." |
| The 300 a day, if the provider accepts and holds it | "Check your email", and nothing comes. **Not confirmed which of the two it does.** |

Suggested wording for both limit cases, for Ledger: "We can't send another link right now. Check your inbox for one already sent, or try again in an hour."

## When to leave this provider

Move the sender when either is true: 200 emails a day on three days running, or 150 addresses on the daily board. Stop list mail if complaints pass 1 in 1,000.
