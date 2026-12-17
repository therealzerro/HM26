# OPS-13 — Operator console · Phase 0 plan (Ledger work order 2026-12-15 3:40 PM, part C)

**Plan only. Nothing here is built, applied or deployed.** No member email, name or lead row appears in this file.

## C1. Separation

| Point | Plan |
|---|---|
| Own build | A new folder `/console` with its own entry and its own build script (`npm run web:console`), a plain web app. It imports nothing from `app/`, `components/member/` or `components/admin/`; the member build imports nothing from `/console`. |
| Own address | A third Pages project on a test address (name is the operator's), `noindex`, no link to it from the site, the join page, the member app or any Meta- or YouTube-bound string (added to `check:search-site`). |
| Own sign-in gate | The same email-link sign-in the member app uses, on the console's own return address. After sign-in the console calls one function, `console-whoami`; anything but "operator" shows a closed page and signs out. |
| Operator check on every call | All console data comes from ONE edge function family (`console-*`), each call carrying the signed-in account's token. The function asks the auth server who the caller is and checks `internal_accounts` (kind `operator`, from OPS-12) on **every** call. No console data is readable with the public key, and no table gets a browser grant. The admin key is not in the console bundle. |
| No operator code in the member bundle | The existing bundle scan stays and gains the console's marker strings ("Claims queue", "Entitlement history", "Operator log", "Orders"). A second scan fails the console build if it finds a member-screen marker, so the two cannot be merged by accident. |
| Operator action log | Every write function writes one row to `operator_log` (who = account id, what, target id, reason, when) in the same transaction as the change. No write path skips it. |

## C2. Version 1 screens and where each number comes from

| Tab | Shows | Source (server function, operator-only) | New database object |
|---|---|---|---|
| MEMBERS | totals; Free and Pro; Pro by source (Facebook claim, pass, by hand); new per day; active in 7 and 30 days; by state; by sign-up source tag; searchable list (email shown to the operator only) | `console-members` | `console_member_counts()`, `console_member_list(q, page)`; "active" needs a last-seen stamp: **one new column** `profiles.last_seen_at`, written at most once a day by `member_access` (no timer). Until that ships, "active" reads the auth server's last sign-in time, which undercounts returning members who stay signed in. |
| LIST | `web_leads` by day, state, source, page; leads that became members; unsubscribes | `console-list` | `console_lead_counts()`. "Became members" = a lead address equal to an account address, compared on the server; the console receives counts, and addresses only in the member list. |
| PRO | claims queue with approve / reject; grant and end by hand, with a reason; entitlement history | `console-pro` | none new: `pro_admin_overview`, `pro_claim_decide`, `pro_admin_grant`, `pro_admin_revoke` (M3, applied). A reason becomes required. History = all `pro_entitlements` rows for one member, newest first. |
| PAYMENTS | see C3 | `console-orders` | see C3 |
| LOG | every operator action, who and when | `console-log` | `operator_log` |

Every count leaves out `internal_accounts` (operator and test) and `operator_preview` rows (OPS-12, B3). The console shows that exclusion as one line under each total.

## C3. Payments — built READY and OFF

| Piece | Plan |
|---|---|
| Pass catalog | `constants/passCatalog.ts`: pass ids, lengths in days and prices. Prices come from this one config (as the Pro price does today from `constants/proOffer.ts`); the price scan is widened so a typed-in price fails the build. Empty until the operator rules lengths and prices. |
| Orders | `orders` (id, account id, pass id, amount and currency copied from the catalog at creation, state, provider, provider reference, created, paid, entitlement id) and `order_events` (append-only: every confirmation received, raw body hash, signature result, state before and after). No browser grant on either. |
| Order states | `created` → `pending` → `paid`; side exits `expired`, `underpaid`, `late`, `failed`, `refunded`, `cancelled`. Only `paid` grants. `underpaid` and `late` wait in an operator queue; nothing is granted automatically from them. |
| Confirmation receiver | One edge function `order-confirm`: checks the provider's signature over the raw body with a constant-time compare, refuses on mismatch, and is idempotent on the provider's delivery id (a repeat is answered 200 and changes nothing). It never trusts an amount in the body without matching the order's stored amount and currency. |
| Automatic entitlement on paid | In the same transaction as the move to `paid`: one `pro_entitlements` row, source `pass` (new allowed source; see "differs" below), linked by `order_id` (the column exists since M3), starting at the later of now and the end of the member's current dated Pro. |
| Hand adjustment | Operator-only, reason required, logged: mark paid, extend, end, refund-mark. |
| Provider interface | `PaymentProvider { createOrder, verifyConfirmation, parseConfirmation }` with ONE implementation: `TestProvider` (signs with a test secret generated at test time, never stored). No real provider, key, wallet or account. A switch `PAYMENTS_LIVE = false`; while false, `order-create` refuses every caller but an operator account, so nothing a member can reach exists. No "buy" control ships in the member app. |

**Decisions the operator owes at the payment step (none needed now):**
1. Provider (Phase 0 recommended BTCPay Server self-hosted, second choice Zaprite; both findings are a year-end 2026 reading and need re-reading on the day).
2. Pass lengths and prices.
3. Refund wording, and whether a refund ends Pro at once or lets it run out.
4. What an underpaid payment does (wait for top-up, refund, or grant pro-rata) and what a late payment does (grant, or queue for his decision).
5. A pass bought while the member holds open-ended Facebook Pro: when does it start? (M3 left this open: there is no end date to start after.)
6. Whether the "5 days left, add days now" line (built, off since M3) turns on with passes.

**Where this plan differs from MKT-108 (section 4 provider check, section 6 cost, M4):**
- MKT-108 M4 was written around one provider (crypto pass, BTCPay) and the entitlement source `crypto`. This plan is provider-neutral: the interface and a test provider only, and a new source `pass` so the record does not assert a payment method. `crypto` stays valid for rows a crypto provider would write later.
- MKT-108 put "Orders list and late-payment queue" on the app's Admin tab. Here they live in the console only; the app's Admin tab gains nothing.
- MKT-108 section 6 priced a server ($10–25 a month, estimate). This plan adds **no new monthly cost** until a real provider is chosen: the console is a third Pages project and edge functions on the current plan (project limits not re-checked today).
- MKT-108 had the site's "Go Pro on the site" door open a checkout. That door stays hidden (`proCheckoutUrl` empty) until `PAYMENTS_LIVE`.

## C4. What the console needs first, and the order

| Order | Item | State today | Why the console needs it |
|---|---|---|---|
| 1 | `admin-ops` deploy (M1-g) | built, not deployed | closes the open admin function before a second operator surface exists |
| 2 | the other M1-g function deploys (caller check in each) | built, not deployed | the console must not be the only checked door while eleven functions answer the public key |
| 3 | OPS-12 migration (`internal_accounts`) | built, not applied | the console's operator check reads it |
| 4 | `pro-admin` deploy | built, not deployed | PRO tab: grant, end, overview |
| 5 | `pro-claim` deploy | built, not deployed | claims have to exist before a claims queue shows anything |
| 6 | stage 2b migration (close the tables, Pro-only reads) | written, not applied; its pre-flight list is not all true yet | until it runs, Free / Pro is not enforced at the tables, so the console's Free and Pro counts describe a rule the server does not fully hold |
| 7 | console migrations (`operator_log`, counts functions, `last_seen_at`), then `console-*` functions, then the console build | not written | — |
| 8 | payments migrations and `order-*` functions, `PAYMENTS_LIVE` false | not written | — |

Items 1–6 are the operator's own word, one at a time, smoke after each. The console can be **built** against sample data before any of them; it cannot be **used** before 1–5.

## C5. After launch — listed, none built

- Result imports in the console (today: the app's Admin tab and `npm run import:results`).
- Tools for the non-member email list (send, segments, the daily board email). Blocked on `LIST_MAIL_LIVE` and the SES case in any event.
- Other operator systems: Daily Workflow, reel and caption tools, site publish, engine config view, fault monitor.
- Refunds through a provider, tax records, pass gifting, promo codes.

## Ledger's answers (2026-12-15 3:59 PM) and what is built

1. Sign-in: email link **plus an authenticator-app code**, required in version 1; the session is 24 hours (the operator, 12/17; it was 12). Built in `supabase/functions/_shared/consoleGate.ts` (checked on every call) and `console/live.ts`.
2. `last_seen_at`: accepted (one daily write per member). Built in the MEMBERS draft (`2026_12_16_ops13b_…`).
3. `pass` is the entitlement source name; `crypto` stays for later. **Correction 2026-12-15:** this line said it was in the database since OPS-12. It is not: the applied constraint allows crypto, facebook, admin, iap and operator_preview only. The payments draft adds it.
4. Search by email and by the 8-character account id. Built: `console_find_member`.

**PRO tab — built as files, on sample data (2026-12-15). Nothing applied, deployed or published.**
`console/` (page, words, sample data, live door, build script; `npm run console:build -- --sample`), `supabase/functions/console-pro/`, `supabase/migrations/2026_12_15_ops13_console_pro.sql` (draft), `__tests__/console.test.ts`, pictures in `docs/ops13_console_shots/`.
Not run against anything live: the sign-in door, the function, the migration. Before the console can be used: this migration, the `console-pro` deploy with `CONSOLE_ORIGIN` set to the console's address, authenticator codes switched on in the project's sign-in settings, the console's return address added to the allowed list, and a Pages project. All the operator's word.

## All five tabs built as files (2026-12-15 evening, Q5 of the 8:57 PM order)

MEMBERS, LIST, LOG and PAYMENTS are built on sample data; one server function (`console-pro`) serves every tab, so there is one deploy, not four. Differences from the plan above:
- The pass catalog is `supabase/functions/_shared/passCatalog.ts`, not `constants/`, because the function must read it. It is empty.
- `order-create` is not its own function: it is an action inside `console-pro`, so nothing a member can reach exists.
- A confirmation with a bad signature is refused and NOT stored, so a stranger cannot fill the table.
- "Extend" and "end" for a pass are the PRO tab's grant and end. PAYMENTS has mark paid, cancel, refund mark.
- The price scan was not widened; there is no pass price to guard yet.

## The one approval list: what the console needs before first use

All five are the operator's own word or hand. PAYMENTS is not on it: its migration and `order-confirm` stay unapplied and undeployed.

| # | Item | Whose hand |
|---|---|---|
| 1 | Apply two drafts in order, running the check file after each: `2026_12_15_ops13_console_pro.sql`, then `2026_12_16_ops13b_console_members_list_log.sql`. Before the second, compare the live `member_access()` with the m5f file. **DONE 12/16.** | his yes, then me |
| 1b | Apply `2026_12_16_p4_member_events.sql` (the tap counter and the funnel) after the two above, then its check file. It can wait: the MEMBERS tab opens without it. | his yes, then me |
| 1c | Apply `2026_12_16_launch1_sign_in_links.sql` (counts sign-in links sent against 300 a day; also lets the sign-in pages say "all sent"), then its check file. **Wanted before 12/18**: the launch check needs a day's count. Needs only the first migration in this list. | his yes, then me |
| 2 | Make a third Pages project and choose its address. Set the repo variable `CONSOLE_PAGES_PROJECT` to the project's name: the publish job (`console-deploy`, written 12/16, never run) reads it and never makes a project itself. | him |
| 3 | Deploy `console-pro` with `CONSOLE_ORIGIN` set to that address. | his yes, then me; he sets the value |
| 4 | Sign-in settings: switch on authenticator-app codes. | him |
| 5 | Sign-in settings: add the console's address to the allowed return addresses. | him |

Then he signs in once, scans the code, and the PRO tab should show the same claims as the app's Admin card.

## Open questions for Ledger (answered above)

1. Console sign-in: the same email-link as members (plan above), or a second factor on top?
2. `last_seen_at`: accept one daily write per member inside `member_access`, or keep "active" on sign-in times only?
3. Is `pass` acceptable as the entitlement source name, with `crypto` kept for later?
4. Member list search: by email only, or also by the 8-character account id the Account screen shows?
