# LAUNCH-1 3c: the member marker — plan v2 (2026-12-17, queue item 8). BUILT 2026-12-17 on Ledger's yes; not published (digest N2c, N4, N5).

**What changed since v1 (below):** the real domain is live (`launch:check`: site, web app and join page all PASS), so the one blocker in v1 is gone. Ledger's condition stands and is met by design: "yes in principle, if it holds no member detail and is set only on the real domain".

**The cookie (unchanged):**
- `hm_acct` = `m2.<end date>.<signature>`.
- `Domain=.hitmasterzk.com; Path=/; Max-Age=2592000; Secure; SameSite=Lax`.
- No email, name, account id, state or tier.

**New points:**
- **Set only on the real domain:** the app writes it only when `location.hostname` is `app.hitmasterzk.com` (never on a `pages.dev` preview, never on the phone app).
- **The join host** (`join.hitmasterzk.com`) also receives the cookie, because it is a subdomain. It never reads it: a join lint line refuses `hm_acct` anywhere in `join/` (the one-way rule).
- **PRO-WEEK-1:** while the offer is open, a device with the marker gets "Open the web app" as its first door, not "Get 7 days of Pro free" (it already has an account; the week was granted at its first sign-in).

## Pieces

| # | File | Change |
|---|---|---|
| 1 | `supabase/functions/site-board/index.ts` | signed-in-only `mark` request: checks the member's token with the auth server and returns a fresh `m2`, signed in `_shared/memberToken.ts` over `member-v2:<end>` with the secret `m1` already uses: no new secret. The label differs from `m1`'s `member-v1:`, so an email's 4-hour value can never pass as one. A reader with a valid `m2` gets the six after release, as a 4-hour reader does. |
| 2 | `lib/memberMarker.ts` (new) + `app/(member)/_layout.tsx` | ask after sign-in and on opening, at most once a day; write the cookie; sign-out deletes it; any failure is silent. |
| 3 | `site/render.ts` page script | marker present and accepted → six open, no 4-hour clock, no reset; "Log in" reads "Open the web app"; the Pro week door gives way to it. Refused or run out → dropped, and the visitor's page shows. |
| 4 | `join/lint.ts` | refuse `hm_acct` in any join file. |
| 5 | Tests | value format and its label; forged and `m1`-as-`m2` refused; the cookie is never written off the real domain; sign-out removes it; no member detail in the value; the site falls back on refusal. |

## Order

| Step | What | Whose hand | Check | Way back |
|---|---|---|---|---|
| K1 | deploy `site-board` | Claude Code, on his yes | verify_jwt as before; `mark` without a sign-in = 401; a forged value refused | redeploy the version before (any `m2` is then refused; visitors see today's page) |
| K2 | member-deploy | operator, browser | after sign-in the cookie is present with the attributes above, and absent on a preview address | re-run from the commit before; the cookie runs out by itself in 30 days |
| K3 | site-deploy | operator, browser | with the cookie: six open, "Open the web app"; without: today's page | re-run from the commit before |

**Still needed:** Ledger's final yes on v2. Then the three publishes on the operator's word. Work: one function change, one new app file, the site script, one lint line, tests.

---

## v1 (2026-12-16), kept for the record


**Why it cannot work today:** the site and the app are two `pages.dev` addresses. Browsers treat those as two owners and share nothing between them. It works once both stand under the real domain.

**The marker:** one cookie, `hm_acct`, set on the parent domain by the web app when a member is signed in.
- Its value is a signed end date, nothing else: `m2.<end date>.<signature>`. No email, name, account id, state or tier. It reads the same for every member apart from the date.
- 30 days, set again each time the app is opened. Signing out deletes it.
- `Secure`, `SameSite=Lax`. Page scripts can read it, which is why it holds nothing.

**What each part does**
1. `site-board` (redeploy): a new signed-in-only request returns a fresh `m2` value. Its signature has its own label, so an email's 4-hour `m1` value can never pass as one. A reader with a valid `m2` gets the six after release, as a 4-hour reader does.
2. The web app: asks for the value after sign-in and on opening, at most once a day, and writes the cookie. Sign-out removes it. Any failure is silent.
3. The site's page script: cookie present = six open, no 4-hour clock, no reset, and "Log in" reads "Open the web app". Refused or run out = it is dropped and the visitor's page shows.

**What it does not do:** it does not sign anyone in on the site, show a name, or open Pro. Someone who copies the cookie gets only the six free numbers, after their public release.

**Until then:** a member's device resets after 4 hours like any other, and its first door is "Log in free. Your six stay open."

**Needed first:** the real domain for both hosts (operator), Ledger's yes to this plan, then a redeploy of `site-board` (operator's word). Work: one function, one app file, the site script and tests.
