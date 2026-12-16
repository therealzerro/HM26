# LAUNCH-1 3c: how the site knows a device's owner has an account. PLAN, not built.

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
