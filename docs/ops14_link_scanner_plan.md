# Mail scanners and the one-time sign-in link — BUILT 2026-12-17 (order 8c, Ledger 12/16 11:57 PM). Not live.

**Words (Ledger):** page heading "Tap to sign in", button "Sign me in", email line "Or type this code: {code}", code box label "Sign-in code".

**Built, as planned, with one change:** the code goes after the `#` (`{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=email`), not `?`. The return address can already carry a query (`?claim=…` from the join page), and `?` would make it two. The part after `#` is never sent to any server.

**Found while building:** the app's router keeps the `#` part and writes it back into the address on the next render. Clearing the address bar alone did not hold. The page now also replaces its own route without it. Checked in a real build: after load the address is `/auth-callback`; 0 sign-in calls after opening and waiting (a scanner); 1 after the tap.

## Publish order (the template is shared; the wrong order stops every sign-in)

| Step | What | Whose hand | Check | Way back |
|---|---|---|---|---|
| S1 | `member-deploy` and `console-deploy` | operator, browser | old links still sign in (both pages still read the old form) | re-run from the commit before |
| S2 | paste `docs/signin_email_template.html` over today's text in every sign-in email template of the sign-in service where today's text is | operator (a setting) | a link to a Gmail address and to an Outlook address: the page shows "Sign me in"; one tap signs in; the typed code also works; a second tap says it was used | paste `docs/signin_email_template_v1.html` back |
| S3 | record; tell Ledger | Claude Code | — | — |

---

## The fix plan, v2 (2026-12-17, queue item 8). Nothing is built.

**What changed since v1 (12/15, below):**
- The real domain is live: `launch:check` passes for the site, the web app and the join page.
- Sign-in mail goes through the operator's mail settings on `mail.` (OPS-14).
- **The risk is still untested.** "A sign-in link arrives" has not been run yet; it is the operator's step before the Facebook switches.
- The template still links straight to the sign-in service (`{{ .ConfirmationURL }}`), so a scanner that opens it signs in and spends it.

**Three surfaces read the returned link today:**
- the web app's return page `app/auth-callback.tsx` (`sessionFromUrl`, tokens in the address, then cleared);
- the console (`console/live.ts`, same form, on its own origin);
- the join page's `/login/` (`join/functions/login-link.ts` asks for the link; the return is the web app's page).

## The fix, in pieces (each small enough to review)

| # | File | Change |
|---|---|---|
| 1 | `lib/memberAuth.ts` | `sessionFromTokenHash(hash)`: POST `/auth/v1/verify` `{type:'email', token_hash}`. `sessionFromCode(email, code)`: the same with `{type:'email', email, token}`. Both return the existing `MemberSession`. |
| 2 | `app/auth-callback.tsx` | When the address carries `token_hash`: clear it from the address bar at once, show one button, and spend nothing until the tap. The old token-in-address form keeps working, so emails already sent still sign in. |
| 3 | `app/sign-in.tsx` | Under "Check your email": a box for the code from the email, and a button. |
| 4 | `console/live.ts` + `console/app.ts` | The same button on the console's own return (it shares the template). |
| 5 | `docs/signin_email_template.html` | Button href `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email`, plus the line "Or type this code on the sign-in page: {{ .Token }}". Today's file is kept as `signin_email_template_v1.html` (the way back). |
| 6 | Tests | Both new calls (sample answers); a scanner GET of the page spends nothing; the address is cleared before the tap; the old form still signs in; the template holds no `ConfirmationURL`, and does hold the code line. |

No migration, no new function, no secret, no change to the join host.

## Order (the template is shared; the wrong order stops every sign-in)

| Step | What | Whose hand | Check | Way back |
|---|---|---|---|---|
| S1 | member-deploy and console-deploy with pieces 1–4 | operator, browser | old links still sign in (one test link) | re-run from the commit before |
| S2 | paste the new template into the sign-in service's email settings | operator (a setting) | a link to a Gmail address and to an Outlook address: the page shows the button; one tap signs in; the typed code also works; a second tap says it was used | paste `signin_email_template_v1.html` back |
| S3 | record in MASTER_AUDIT; tell Ledger | Claude Code | — | — |

## When

Build pieces 1–6 now as files. Publish after the operator's first "a sign-in link arrives" test, or at once if that test shows a spent link ("expired or already used" on first open), or if a member reports it.

## Words still needed from Ledger (unchanged from v1)

- Page heading and button. Suggested: "One tap to finish signing in." / "Continue to HitMaster".
- Email line. Suggested: "Or type this code on the sign-in page: {code}".
- Code box label. Suggested: "Code from the email".

---

## v1 (2026-12-15, Q7), kept for the record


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
- Typed codes can be guessed at. The service allows 30 checks per 5 minutes per network address, and a code lasts 24 hours (since 2026-12-18; it was an hour). Eight digits instead of six is a setting, if Ledger wants more margin.

**Words needed from Ledger**

- Page: heading, button. Suggested: "One tap to finish signing in." / "Continue to HitMaster".
- Email line. Suggested: "Or type this code on the sign-in page: {code}".
- Code box label. Suggested: "Code from the email".

**Recommendation:** build both parts before sign-in opens to the public. If test 2 of `ops14_mail_switch_check.md` fails, the typed code is required, not optional.
