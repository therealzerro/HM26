# OPS-14: the sign-in mail switch, one page

Files only. The operator makes every change below by hand. Nothing here is done by Claude Code, and nobody writes to either provider's support.

**State, as reported by Ledger 12/15 9:36 PM (not read by Claude Code):** the operator moved the mail settings at 9:18 PM. Two sign-in tests passed, one to a never-verified address. The provider's link and open tracking is ON and the link still works through it; the operator has ruled it stays on. The provider's block on unknown sending addresses is off for sending keys, because Supabase's address changes.

So test 2 below no longer stops the launch: a rewritten link is expected. **Open risk, the operator's decision:** sign-in links are held in the provider's log.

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
| 5 | Ask for a new one, wait 25 hours, tap | The same line as test 4 | Expiry is not 24 hours (86400 seconds, set by the operator 2026-12-18; it was one hour) |
| 6 | Ask in one browser, open in another | Signed in, in the browser that opened it | Note both browsers |
| 7 | Write to `zerro@hitmasterzk.com` from that address | It reaches the mailbox | The help line in the email is wrong |

Then repeat test 1 and 3 with a Microsoft 365 address. Its scanner may open the link first and use it up; that shows as test 4's line on the **first** tap.

Replies: Supabase's pages mention no Reply-To field. If the screen has none, a reply goes to the `signin@` address, which has no mailbox. The "Need help?" line in the email covers it, as ruled 12/14.

## If test 2 fails

Do not work around it with another setting. The fix that survives link rewriting is a typed code in the email instead of a link: see `docs/ops14_link_scanner_plan.md`.

## To switch back

Put the Amazon host, port, user, password and sender `signin@auth.hitmasterzk.com` back in the same screen. Change nothing at either provider and remove no DNS record. Until Amazon lifts its test mode, that sender reaches verified addresses only, so switching back closes public sign-in.

## The hourly limit

**Set to 100 an hour by the operator (recorded 12/15).** It is an hourly limit only: nothing there enforces the provider's 300 a day, so three full hours can spend a day.

What a member sees:

| What ran out | On the page |
|---|---|
| The hourly limit, or a second request within a minute (both arrive as the same error) | "We can't send another link right now. Check your inbox for one already sent, or try again in an hour." (accepted 12/15) |
| The 300 a day, if the provider refuses | "We couldn't send the link. Try again in a minute." |
| The 300 a day, if the provider accepts and holds it | "Check your email", and nothing comes. **Not confirmed which of the two it does.** |

## List mail has its own subdomain

Sign-in mail stays on `mail.hitmasterzk.com`. The daily board and every MAIL-1 email go out from `news.hitmasterzk.com` only. **Gate: that subdomain is set up and authenticated before any list send.** It is not set up today.

## When to leave this provider

Move the sender when either is true: 200 emails a day on three days running, or 150 addresses on the daily board. Stop list mail if complaints pass 1 in 1,000.
