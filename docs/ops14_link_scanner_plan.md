# Mail scanners and the one-time sign-in link: a plan (Q7). Nothing is built.

**The problem.** Some mail systems open every link in an incoming email to check it. Our email points straight at the sign-in service's own address, which signs in whoever opens it first. The scanner spends the link; the person then sees "That link has expired or was already used." Supabase's documentation describes this same failure. We have not seen it happen to a member yet.

**The proposal: our own page, one button, and a code under it.**

1. The email's button opens our link-return page and carries a one-time code in the address instead of signing in by itself.
2. The page shows one button. Only a tap spends the code. A scanner opens the page and spends nothing.
3. The email also shows the six-digit code as text. If the link is broken on the way, the person types the code on the page that says "Check your email".

| | Scanner opens the link | Provider rewrites the link | Extra effort |
|---|---|---|---|
| Today | Link is spent | Supabase says it does not work | none |
| Button page | Safe | Should work, not tested: the provider would forward to our page | one tap |
| Typed code | Safe | Safe: there is no link in it | type six digits |

**What changes**

- `lib/memberAuth.ts`: one new call that trades the code for a session, for both the button and the typed code.
- `app/auth-callback.tsx`: if the address carries a code, show the button and wait. The present form keeps working, so emails already sent are not broken.
- `app/sign-in.tsx`: under "Check your email", a box for the code.
- `console/live.ts`: the operator console uses the same email template, so it must read the new form too, or its sign-in stops.
- `join/functions/login-link.ts`: no change. It names the same return page.
- `docs/signin_email_template.html`: the link becomes `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, plus the `{{ .Token }}` line.
- No migration, no new function, no secret.

**Order, because the template is shared.** The pages go live first (the operator's member-deploy run and the console's). Only then does he paste the new template. The other way round, every sign-in stops.

**To check while building**

- The button and the typed code spend the same secret: using one cancels the other.
- The code must leave the address bar as soon as the page has read it, as the session does now.
- What the service puts in `RedirectTo` when the return page is not on its allow-list.
- Typed codes can be guessed at. The service allows 30 checks per 5 minutes per network address, and a code lasts an hour. Eight digits instead of six is a setting, if Ledger wants more margin.

**Words needed from Ledger**

- Page: heading, button. Suggested: "One tap to finish signing in." / "Continue to HitMaster".
- Email line. Suggested: "Or type this code on the sign-in page: {code}".
- Code box label. Suggested: "Code from the email".

**Recommendation:** build both parts before sign-in opens to the public. If test 2 of `ops14_mail_switch_check.md` fails, the typed code is required, not optional.
