# SYSMAIL-PREVIEW-1: every email we send, and what the inbox shows beside the subject (Ledger 12/18 5:10 and 5:12 PM ET)

## The cause
The sign-in service sends HTML only (its own source, `internal/mailer/mailmeclient`: one body, `text/html`). The mail service's relay adds
the plain-text part. That part writes a picture as its address in brackets. The first thing after the hidden line was the round logo, so
Apple Mail showed `One tap and you are in. [https://hitmasterzk.com/anchor.jpg]`. It was the logo, not a link.

**Relay setting:** we found no documented switch that stops the relay adding a text part. Nothing to change there.

## The fix
Both templates: the set line first, 120 blanks behind it, no picture and no link before the first paragraph (the logo is in the foot).
The code and the link stay in the body and out of the preview.

## Sent by the sign-in service
Asked for from four places: the web app, the join page, the console's own sign-in, and the console's "Send a new sign-in link".
All four get the same two templates. **The console has no email of its own:** the "one hour" email of 12/17 was the old template, replaced since. Today's names no time.

| Template | Subject | Preview before | Preview now |
|---|---|---|---|
| Magic link (returning member, and the console) | Your HitMaster sign-in link | One tap and you are in. [https:// | One tap and you're in. The link works once. |
| Confirm signup (first time) | Welcome to HitMaster: confirm your email | Tap below to finish your free account. [https:// (read from the template) | Confirm your email and your HitMaster account is ready. |

Not used by our code: invite, reset password, and change-email templates. The console changes an address without an email.
The list sign-up, the unsubscribe page and the settings page send no email.

## Sent by `list-mail`
Only R1 and R2 (by the operator's press) and L1 (by its switch) can send today; F1 is off and the rest have no switch.
Preview lines are set and tested since MAIL-DESIGN-1 item 13. Subjects and lines below use sample values.

| Email | Subject | Preview |
|---|---|---|
| L1 | Today's six are scored. One is open. | The other five open when you log in. |
| L2 | Yesterday's board, graded in the open | Every match and every miss. Nothing edited. |
| L3 | Ohio results, the way you already read them | Midday and Evening, by date. Free in the web app. |
| L4 | Give us three numbers | We check every draw for them. You just look. |
| L5 | Your first week is Pro. No card. | All three boards, before the draw, for seven days. |
| L6 | How a board gets graded | Posted before the draw. Checked after. On the record. |
| L7 | You asked for the board. Here is all of it. | Free and Pro, side by side. |
| D1 | OH: 407 midday. Today's six are scored. | The other five open when you log in. |
| F1 | OH: 407 midday. Today's six, scored and ranked. | Six signals, scored and ranked, posted before the draw. |
| N1 | A number you track was drawn | The state, the draw and the date are inside. |
| B1 | Two boards went up without you | Pro reads them first. They opened to you later. |
| B2 | Three numbers is a start | Pro tracks every number you follow, in every state. |
| B3 | One number. Every state. Back to April 9. | Pro search does not stop at your state line. |
| B4 | Six states on one sheet | Follow where you play and where your people play. |
| B5 | The whole calendar, yours to print | Full history, calendar, print and download. |
| B6 | Pro is $4.99/mo | About 17 cents a day. Both doors inside. |
| W1 | Your Pro week started | Seven days. No card. Here is where to begin. |
| W3 | Your Pro week: follow a second state | One state on your sheet now. Pro holds six. |
| W5 | Your Pro week: search every state | One number, every state, back to April 9. |
| W7 | Your Pro week ends tomorrow | Nothing is deleted. Here is what pauses. |
| W8 | Your Pro week ended. Your work is safe. | 0 tracked numbers are paused, not gone. |
| P1 | Today's 18, scored and ranked | All-Day, Midday and Evening. Before the draw. |
| P2 | Your week on the record | Seven days. Every board. Every match and miss. |
| R1 | Your HitMaster Pro now works in the app | Sign in with the email on your Facebook subscription. Pro turns on by itself. |
| R2 | Finish signing in to HitMaster | Your board is waiting. One tap sends a fresh sign-in link. |

`lib/leadEmail.ts` (the first welcome email) was never sent and no function calls it. Its preview got the same blanks.

## The two pastes (the operator, one at a time)
In Supabase: project `hitmaster`, **Authentication**, then **Emails**, then **Templates**.

**Paste 1, "Magic link"**
1. Open https://github.com/therealzerro/HM26/blob/main/docs/signin_email_template.html and press the **Copy raw file** button (two squares, top right of the file).
2. In Supabase open **Magic link**. Leave the subject as it is.
3. In the message body, choose the source view, select everything, delete it, and paste.
4. Press **Save**.
5. Sign out of the web app, ask for a link, and read the preview on the iPhone before opening it: `One tap and you're in. The link works once.` Then tap the button: it signs you in.

**Paste 2, "Confirm signup"**: the same with
https://github.com/therealzerro/HM26/blob/main/docs/signup_email_template.html in **Confirm signup**.

Way back: `docs/signin_email_template_before_preview.html` and `docs/signup_email_template_before_preview.html`.
