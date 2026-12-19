> Ruled 12/18 7:00 to 7:15 PM ET and built as L1-CONSENT-2 and CONSENT-WORDS-1: the three 12/17 sentences now get L1 once. What stands below is the record from before that ruling.

# L1-CONSENT-1: the sentence each L1 reader agreed to, and drafts (Ledger 12/18 5:00 PM ET)

`LIST_MAIL_LIVE` has been `false` in every build, so no visitor has seen a "live" sentence (`2026-12-15b`).
The row keeps the version the page showed. `web-lead` refuses an unknown version.

| Version | Sentence | Where | In the code from (ET) | Covers L1 |
|---|---|---|---|---|
| `2026-12-15a` | One email a day. Free. Unsubscribe any time. 18 and over. | site, join | 12/15 to 12/17 PM | Yes |
| `login-2026-12-15a` | Also send me the daily board email. | join log-in box | 12/15 to 12/17 PM | Yes |
| `join-2026-12-17a` | Leave your email and we'll write when the daily board email starts. Free. Unsubscribe any time. 18 and over. | join | 12/17 PM on | No |
| `site-2026-12-17a` | We'll write when the daily board email starts. Free. Unsubscribe any time. 18 and over. | site | 12/17 PM on | No |
| `login-2026-12-17a` | Tell me when the daily board email starts. | join log-in box | 12/17 PM on | No |

Why "No": L1 goes once, and L2 to L7 have no switch, so no daily email has started. L1 is not the email that sentence named.
The gate is `mayMail` with `DAILY_STARTED = false` in `lib/listMail.ts`. Set it true only with an approved daily series.

## Drafts. NOT in the code, NOT published. For Ledger to rule, then the operator's word to publish

Kept apart from the code on purpose: the site republishes itself from `main`.

1. Site box, new version `site-2026-12-18a`:
   "We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over."
2. Join page, new version `join-2026-12-18a`:
   "Leave your email. We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over."
3. Join page after sign-up:
   "You're on the list. One scored board is coming to your email, and we'll write when the daily email starts."
4. Log-in box: no change. Those people are making an account, and L1 goes only to people without one.
5. Privacy, site and join. Today it says "to send you the daily email once it starts. No email is sent yet." The second sentence is
   untrue from the first L1. Replace both with:
   "We keep it for one purpose: to send you the board by email. Our email is delivered by Brevo, which handles your address to deliver it.
   When you open a link in an email, we note the day. Every email carries an Unsubscribe link."
   and drop "Every email will carry a link to unsubscribe."

Versions 1 and 2 must be added to `web-lead`'s list and that function deployed BEFORE the pages are published, or sign-ups are refused.

Do not turn `LIST_MAIL_LIVE` on to get new words. Its drafts promise "one email a day", name Amazon as the sender and say a link's tag
is the same for everyone. None of the three is true today.
