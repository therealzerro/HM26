# SES production access: reply in AWS case 179726466600097

Ledger's corrected text, ruling of 2026-12-14. Route: posted by the operator as a reply
inside the case, from the AWS console. Not sent from the build session.
Three sentences differ from the first draft: "The email will be plain…",
"We will send from signin@auth.hitmasterzk.com." and "we do not send to any address
that did not request a link." If the operator's copy differs from this one, his governs.

Status: NOT YET POSTED (updated in MASTER_AUDIT.md when the operator says it is).

---

Hello, and thank you for reviewing this again. Here is the fuller detail you asked for.

WHO WE ARE
HitMaster ZK6 publishes daily Pick 3 lottery draw results and statistics for US states and Canadian provinces. The public site is at https://hitmasterzk.pages.dev while our domain hitmasterzk.com is being attached. We do not sell lottery tickets or take bets.

WHAT WE WILL SEND
One kind of email today: a one-time sign-in link. Our member area has no passwords, so a person types their email address into our sign-in form and we send that address one link. The link works once and expires in one hour.
The email will be plain: a subject line "Your HitMaster ZK6 sign-in link", two sentences, one button, and a line saying to ignore it if you did not ask for it. No promotion, no tracking pixel, no click tracking.
Later we may add a receipt for a member's own purchase. Nothing else.

WHO RECEIVES IT
Only a person who has just typed their own address into our sign-in form. We have no mailing list. We do not buy, rent, import or upload addresses, and we do not send to any address that did not request a link.

WHAT WE DO NOT SEND
No marketing, newsletters, promotions or bulk email of any kind through Amazon SES.

VOLUME
We are new. We expect fewer than 100 emails a day in the first months and under 3,000 a month. A daily quota of 1,000 would be more than enough.

BOUNCES AND COMPLAINTS
The SES account-level suppression list is on for bounces and complaints, so we never send again to an address that hard-bounces or complains. Bounce and complaint notices are delivered to our admin mailbox, zerro@hitmasterzk.com, and the owner reads them. If complaints rise, we will pause sign-in email and find the cause before sending again.

ABUSE PREVENTION
Our sign-in form has a bot check (Cloudflare Turnstile). A sign-in email is sent only after it passes.

SETUP
Sending domain auth.hitmasterzk.com is verified with DKIM in US East (Ohio). We will send from signin@auth.hitmasterzk.com.

We are glad to answer any further questions.
