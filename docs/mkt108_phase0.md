# MKT-108 — Site accounts, two doors, Pro by crypto pass · PHASE 0 REPORT

Reported 2026-12-13 (evening ET). Report only. Nothing built, no migration applied, no signup, no server, no wallet, no DNS change.
Work order: Ledger, 12/13/2026. Parent: MKT-107.

**Read section 5 first.** Finding 1 there is not an MKT-108 item and only the operator can close it. Detail held in docs/private/sec07_detail.md (not committed).

---

## 0. The five things that change the plan

1. **Key handling.** Section 5, finding 1. Detail held in docs/private/sec07_detail.md (not committed).
2. **Pro boards are already readable by anyone before release.** The anon key reads `slate_snapshots` for every scope the moment a board is written, and Pro reel videos sit in a public storage bucket. Confirmed with live requests. Section 5, finding 2.
3. **The app has no accounts and no purchase.** Zero rows in `auth.users`. "Pro" in the app is a value in local storage; the paywall's Subscribe and Restore buttons both grant it with no payment, and a triple-tap grants admin. Section 2.
4. **Supabase's built-in email sender cannot carry one real login.** It delivers only to the project's own team members. A custom sender is required before M2. Section 2.
5. **Two hosted gateways are plainly out for a US seller** (NOWPayments section 15.1 confirmed, CoinGate), Coinbase Commerce is closed, and the rest want a registered business or could not be verified. BTCPay Server is the recommendation. Section 4.

---

## 1. Web build of the app

**Works.** `npx expo export --platform web` completed with exit 0 and no bundling errors. Output is a single-page app: one `index.html`, one main script, 34 font files.

| Measure | Value |
|---|---|
| Main script, raw | 5.75 MB |
| Main script, gzip / brotli | 1.16 MB / 0.97 MB |
| Fonts | 34 files, 8.1 MB total (loaded as used, not all at once) |
| Whole export | 22 MB |

**4G first load, phone profile (Pixel 5, CPU slowed 4×, cold cache, brotli):**

| Network | First paint | First readable screen | Transferred |
|---|---|---|---|
| Fast 4G (9 Mbps, 60 ms), run 1 | 3.7 s | 6.6 s | 2.5 MB, 28 requests |
| Fast 4G, run 2 | 2.7 s | 5.1 s | 2.5 MB, 28 requests |
| Slow 4G (1.6 Mbps, 150 ms), both runs | 6.9 s | **not reached in 90 s** | 2.5 MB, 8 requests finished |

**Misses the 3 s target.** On fast 4G the first readable screen lands at 5–7 s. On slow 4G the page painted but never showed the board inside the 90 s window; I did not diagnose why (font gate or data requests stalling under the throttle are the candidates). Measured from a local server with brotli, so Cloudflare's network time is not in these numbers.

**Screens on web (loaded one by one, free role):**

| Screen | Result on web |
|---|---|
| Home, Slates, Number Book, Results, Learn, Profile | Render. No page errors, no console errors. |
| Paywall, Track record, Pattern Explorer, Replay, Coming soon | Render. No errors. |
| Coverage, ZK30, Intelligence, Admin, Admin Imports | Redirect a Free visitor to Home, as built. |
| Brief capture | Shows "operator only". |
| **Image Export, ZK30 import** | **Render for a Free visitor.** No guard on either screen. ZK30 import shows its "Import + Rebuild" form. |
| Same consumer screens with role set to `premium` in local storage | Render as Pro ("Oracle+"). No server check involved. |

- Nothing failed to bundle and no screen crashed, so there is no fail list. No screen sent a write request on load.
- Not exercised: taps inside screens (share, image export, save, notification toggles). Native-only behaviour on those is unknown until M5.

**What must change before a public web build (M5):**

| Item | Why | Fix |
|---|---|---|
| Admin code is inside the one bundle | `admin-ops` and `subscriber-admin` call sites are in the exported script. The work order says admin never ships in the public web build. | A web build flag that leaves the admin, admin-imports, intelligence, coverage, zk30, brief-capture, admin-image-export and zk30-import routes out of the bundle. |
| Triple-tap admin unlock | `app/(tabs)/account.tsx:208` sets role `admin` for anyone. | Remove from the web build. |
| Paywall grants Pro free | `app/paywall.tsx:76` and `:101` call `setRole('premium')`. | Replace with the two-door Pro page; role comes from `is_pro()`. |
| Role in local storage | Anyone can edit it in the browser. | Role read from the server session only. |
| First-load size | See the timing table against the 3 s target. | Split admin out, load fonts on demand, lazy-load heavy screens. Re-measure after. |
| Push notifications, haptics, media library, view-shot | Native modules. Export did not fail on them; behaviour on web is a no-op or untested. | Hide the push preference rows on web; test share/export per screen at M5. |
| `noindex` | Proposed host `app.hitmasterzk.com` must not be indexed. | `X-Robots-Tag: noindex` header on the Pages project plus a robots meta tag. |

Proposed host stands: `app.hitmasterzk.com`, separate Cloudflare Pages project, static root site untouched. One new DNS record (a CNAME for `app`); the 13 Microsoft 365 records are not involved.

---

## 2. Accounts today, and the login-email answer

**Sign-in methods on (read from the project's public auth settings):** email only. Sign-up is open. Email confirmation is on. No phone, no anonymous, no Google/Apple/Facebook.

**Accounts that exist:** 0. (`auth.users` = 0, identities = 0.)

**How the app unlocks Pro today:** it does not use a table. `hooks/useAuth.tsx` keeps `{ id: 'default', role: 'free' | 'premium' | 'admin' }` in AsyncStorage on the device. There is no server record of who is Pro.
- Subscribe and Restore on the paywall both set `premium` with no payment (`app/paywall.tsx:76`, `:101`).
- Triple-tap on the Profile avatar sets `admin` (`app/(tabs)/account.tsx:208`).
- Admin *writes* are separately protected: the six admin edge functions returned 401 without the admin key (tested).

**Facebook Pro members:** `pro_subscribers` holds the roster with an email on every row. It is service-role only (the anon key reads 0 rows, tested). Nothing links it to an app role today. `web_leads` does not exist yet.

**Login email:**
- Supabase's built-in sender is not usable. Supabase's own docs: it "will refuse to deliver messages to addresses that are not part of the project's team", is rate-limited per hour across the whole project, and has no delivery guarantee. Source: https://supabase.com/docs/guides/auth/auth-smtp
- With a custom sender Supabase starts at 30 emails per hour, adjustable in the dashboard (same source).
- **Through the zerro@hitmasterzk.com mailbox (Microsoft 365):** possible but on a closing road. Supabase sends by SMTP with a username and password. Microsoft's Exchange team says that sign-in type is switched off by default for existing tenants at the end of December 2026, an admin can switch it back on, and a final removal date comes in the second half of 2027. Source: https://techcommunity.microsoft.com/blog/exchange/updated-exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835 (read as a search summary, not the full post — confirm in the Microsoft 365 Message Center).
- **Through a transactional sender (Resend, Postmark, SES and others are on Supabase's list):** the standard route. It needs new DNS records for the sending domain. To leave the 13 Microsoft 365 records untouched, send from a subdomain such as `auth.hitmasterzk.com` with its own records. Provider pricing not checked in this phase.

**Operator by hand for login email:** pick the sender; create that account; add the DNS records it lists (new records only); paste SMTP host, user and password into Supabase → Authentication → SMTP; set the Site URL and allowed redirect addresses; raise the hourly email limit; turn on the bot check (CAPTCHA) for sign-up.

**Conflict to rule on:** MKT-107 R9 says "NO email of any kind until the postal address is settled." This order says login email only until then. Login email is the only way in for 4.7, so R9 needs an explicit amendment.

---

## 3. Feature list (what the code does today)

Tier names in code: `free`, `premium` (shown as PRO / "Oracle+"), `admin` (shown as PLUS / "Mystic"). Every gate below is on the device only.

| Feature | Free | Pro | What the member gets |
|---|---|---|---|
| Boards: Midday, Evening, All-Day | All three | All three | Scope is not a tier lever in the app. |
| The six numbers on Home and Slates | Positions 5 and 6 only; 1–4 masked | All six | `locked: isFree && idx < 4`, every scope. |
| Posted order | On the visible numbers | On all six | — |
| Number detail (Intel / Pairs / Play tabs) | Opens; pair scores stay at 0 | Live pair scores | The only in-detail difference. |
| Signal Check (look up any combination) | 1 per day | Unlimited | Working gate (local date counter). |
| Save current slate | Disabled ("Pro only") | Saves on the device | Working gate. |
| Pattern Explorer | Lock card | Footprint search, frequency tables | Working gate. |
| Budget Planner | Yes, over visible numbers | Yes, over six | Not locked for Free. |
| Results tab | 7 days, all draws, matches, search, share | Same | No difference. |
| Today's matches, match feed, draw ticker | All matches, including numbers masked on the board | Same | Matches are never locked. |
| Track record | 7 / 30 / 90 days | Same | No difference. |
| Replay | Last 7 days **including today**, all six per board | Same | The Free mask does not apply here. |
| Number Book | Lists, notes, "add from today's slate" (pulls all six) | Same | No difference. |
| Learn Center | All modules | Same | — |
| Followed states, theme, glossary | Yes | Yes | — |
| Notification preferences (4 toggles) | Yes | Yes | Delivery not confirmed: 0 registered devices, no caller of `send-push` found. |
| Share a match | Yes | Yes | Text share. |
| Regenerate slate ("3 credits a day") | Button hidden | Button shown, fails "Admin access required" | Not a working Pro feature. |
| Coverage, ZK30, Intelligence, Admin, Admin Imports, Brief capture | — | — | **Admin.** Operator tools. |
| Image Export, ZK30 import | Reachable by address | Reachable by address | **Admin** by intent; no guard on the screen itself. |

**What a Pro page may truthfully claim from the app today:** all six numbers on each board instead of two; unlimited Signal Checks; Pattern Explorer; saved slates; pair scores in number detail. Nothing else is Pro-only.

**Claims the app makes that it does not do** (flag for the Pro page and for the in-app copy):
- "Live Updates: 15-min delay vs Real-time" — no delay logic exists.
- "Previous Matches: Summary vs Complete history" — identical for all tiers.
- "Budget Planner: No vs Yes" — Free has it.
- "3 regens a day" — regen is admin-blocked; nothing writes the credits table.
- Plans "5-Day Access $4.99", "Monthly $9.99", "Annual $89.99, Save 25%", "Cancel anytime", "5 days free" — no billing, no expiry, no trial timer.
- Prices disagree: `constants/proOffer.ts` and `app_config` say $4.99/mo; in-app strings say $9.99/mo (`index.tsx:956`, `account.tsx:343`).
- Manage Subscription, Restore Purchase, Change Password, Email Preferences, Terms, Privacy, Contact Support — buttons with no action or a "coming soon" toast.
- Watch-an-ad unlock — toast only, no ad system.

**Against this order's copy:**
- 6.8 "You're on Free. You get the All-Day board every morning." The app gives Free two of six numbers on all three boards. The site gives Free the whole All-Day board. One rule is needed for Free, then the app follows it.
- 6.2 "Pro: all three boards before the draws." True of the app only in the sense that all six numbers show. Release timing is not enforced anywhere in the app or the database today (section 5).
- R-1 "Everything a member gets in the app can live inside the website." Technically yes — the export runs. The list above is what "everything" is.

---

## 4. Payment provider check

Read at each provider's own site on 2026-12-14 (UTC). UNVERIFIED = could not be read at the provider's site.

| Provider | US sole proprietor | Lottery-information subscription | Identity checks | Fees | Coins | Who holds funds | Webhook signature |
|---|---|---|---|---|---|---|---|
| **BTCPay Server**, self-hosted | No account, no approval step | No terms apply; it is software | None by BTCPay | "no transaction fees"; server cost only | Bitcoin by default; Lightning optional and off by default; USDt by plugin | Operator's own wallet, from a public key | `BTCPay-Sig: sha256=` HMAC-SHA256 of the raw body |
| **NOWPayments** | **No.** Section 15.1 confirmed | No gambling line; bans "elevated financial risk" at its discretion | May require | 1% | UNVERIFIED | UNVERIFIED | `x-nowpayments-sig`, HMAC-SHA512 of sorted JSON |
| **Coinbase Business** (Commerce closed 3/31/2026) | Coinbase's own pages disagree: one says C-corps and LLCs only, one lists sole proprietorships. UNVERIFIED | "Unlawful Gambling" list names lotteries and "sports forecasting or odds making"; aimed at operators | Full business check: EIN, W-9, formation document, bank statement | Current rate UNVERIFIED | USDC on six networks, USDT on Ethereum | Coinbase | `X-Webhook-Signature`, HMAC-SHA256 with timestamp |
| **BitPay** | "only available to businesses"; asks for business registration and tax ID. Unregistered sole proprietor UNVERIFIED | Restricted list ("only as expressly authorized by us") includes gambling and "lottery contracts" | Business check at onboarding, non-refundable application fee (amount not stated) | 2% + 25¢, higher for high-risk; about 7% of a $5 sale | BTC, ETH, USDC and others | BitPay | `x-signature`, HMAC-SHA256; not clearly on by default |
| **CoinGate** | **No.** US not a supported country; cl. 4.1.5 | — | — | — | — | — | — |
| **Plisio** | UNVERIFIED (site did not resolve) | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | `verify_hash`, HMAC-SHA1 (search excerpt) |
| **Zaprite** | Terms bar only sanctioned places; no entity rule. Explicit yes UNVERIFIED | No gambling or lottery line | Not mentioned | $25/month plan; 1% on API sales | Bitcoin, Lightning, Liquid, stablecoins | UNVERIFIED | Not found; confirm by fetching the order |
| **OpenNode** | Individuals 18+ allowed, "non-consumer business purposes" | "Illegal Gambling: Lotteries; … sports forecasting or odds making"; aimed at operators | Mandatory | Rate not published | Bitcoin and Lightning only | OpenNode | UNVERIFIED |

Also read: Blockonomics names "Gambling: Lotteries; … sports forecasting or odds making" as prohibited use.

**NOWPayments 15.1 — confirmed, verbatim** (FD Transfers LLC Terms of Service, "Last updated: DECEMBER 08, 2026", https://nowpayments.io/doc/fd-tos.pdf?v=1.4.2):
> "The Services are not rendered to residents or citizens of the European Union, the United Kingdom, the United States of America, the United Arab Emirates, the Russian Federation, or any jurisdiction where the use of cryptocurrency services is restricted or prohibited by applicable law."

**Wording finding.** No provider list read names lottery information, statistics or tips. Every gambling clause is written at operators. The nearest phrase is "sports forecasting or odds making" (Coinbase, OpenNode, Blockonomics). Whether a provider's reviewer reads a number-analysis pass as that is their call, not ours.

**BTCPay Server, the points Ledger asked to confirm** (latest release v2.5.0, 2026-12-10):
- **Server:** "There is no single minimum server specification." Starting point, Bitcoin only with the smallest pruning: 4 GB RAM, 2 vCPU, 50 GB SSD. https://docs.btcpayserver.org/Docker/specs/
- **Cost:** the docs' own table says a one-click host at about $10/month and "VPS $10-70 depending on provider". https://docs.btcpayserver.org/Deployment/ — a 4 GB / 80 GB server at $10–25/month is my estimate, not a quote.
- **Fees and approval:** "There are no subscriptions, no transaction fees." https://docs.btcpayserver.org/FAQ/General/ No approval or identity step appears in the docs.
- **Watch-only:** "By default BTCPay Server only requires an extended public key." https://docs.btcpayserver.org/FAQ/Wallet/ This satisfies S1 for on-chain Bitcoin.
- **Lightning breaks S1 if the node runs on the server:** BTCPay then "technically has access to the keys (macaroons) of your Lightning funds". Lightning is off by default. Leave it off.
- **Stablecoins:** a Tether USDt plugin exists (TRON, Ethereum, Polygon), kept by the `btcpayserver-tether` group, not BTCPay core; last build 2026-11-10. It receives to addresses from an outside wallet, so no key on the server. Its docs say the default public TRON node is "for demonstration and testing only" — production needs a private node address, cost not checked. USDC is not supported by it. https://github.com/btcpayserver-tether/BTCPayServer.Plugins.USDt
- **Third-party hosts:** "No Lightning Network by default", "No wallet re-scan", "No Server Settings access" (so no plugins of your own), and "Have to trust the owner of the server" — a bad host can swap your public key for theirs. https://docs.btcpayserver.org/Deployment/ThirdPartyHosting/ The current host list is UNVERIFIED (the directory site failed its certificate check).
- **API fit with section 4.4:** create invoice `POST /api/v1/stores/{storeId}/invoices` with `amount` and `currency: "USD"`; hosted page in `checkoutLink`. Statuses New, Processing, Settled, Expired, Invalid; extra status PaidPartial, PaidLate, PaidOver. Grant on `InvoiceSettled` only. Underpaid = Expired + PaidPartial. Late = Expired + PaidLate. Both map directly onto the order states in 4.3.
- **Replays:** there is no delivery-id header; `deliveryId` is in the body and is the idempotency key. Failed deliveries retry automatically (10 s, 1 min, then up to six times at 10 min) on 5xx, 429, 408 or network error only.
- **Test mode:** testnet and regtest. A hosted testnet demo exists with no uptime promise.
- **Small payments:** no minimum found in the docs. "The customers still need to pay for the miner's fee." On a $5 on-chain payment the buyer pays that on top, and each small payment later costs the operator a fee to move.

### Recommendation: BTCPay Server, self-hosted, Bitcoin on-chain from a public key, Lightning off.

Reason: it is the only option whose availability does not depend on a third party agreeing to serve a US individual selling a lottery-related pass. NOWPayments and CoinGate exclude the US. BitPay and Coinbase Business want a registered business and documents, and BitPay lists lottery under "authorized by us only". OpenNode and Blockonomics name lotteries in prohibited use. Zaprite is the only hosted candidate with clean terms, at $25/month, and its custody and signature scheme are unverified. BTCPay also meets S1 as written and its invoice states match the design without adapters.

Two costs of that choice the operator should rule on with eyes open:
- **A 30-day pass at the current price is a poor on-chain Bitcoin payment** (buyer's network fee on top, small coins for the operator). The 90- and 365-day passes carry it better. Adding the USDt plugin on a low-fee network fixes the small-payment problem but adds a non-core plugin and a private node address.
- **It is a server the operator owns.** Updates, backups and uptime are his.

Second choice if he does not want a server: Zaprite, after its custody and webhook signing are confirmed in writing.

---

## 5. Security findings, worst first

Everything below was read from the live project on 2026-12-13 ET. "Tested" means a harmless live request or a rolled-back transaction; the rest is from policies, grants and source.

### 1. Key handling — URGENT, outside MKT-108
Detail held in docs/private/sec07_detail.md (not committed).

### 2. Pro boards are readable before release — tested
- `slate_snapshots` has `SELECT USING (true)` for everyone. The anon key returned all three boards for 12/13 with six numbers each.
- Same open read on `daily_intelligence` (20,718 rows) and `adaptive_tracking` (4,613 rows), which carry the same numbers.
- `marketing_reels` is anon-readable, including `video_path`, `caption` and `caption_pro` for `midday_pro` and `evening_pro`.
- The `marketing-reels` storage bucket is public. A Pro reel file was fetched with no key at all (HTTP 206, video/mp4). The path is guessable: `midday_pro/20261213/midday_pro_20261213.mp4`.
- The release clock exists (`site_board_released`, MKT-107) but only the site's views use it.
- The anon key is public by design (it ships in every app build).

### 3. Eleven edge functions run for anyone holding the anon key
- No caller check found in the source of: `send-push`, `compute-slate-zk6`, `run-hit-detection`, `rebuild-datasets-zk6`, `rebuild-pair-datasets-zk6`, `compute-daily-report`, `compute-daily-auc-zk6`, `generate-weight-proposal`, `compute-slate-zk30`, `run-hit-detection-zk30`, `import-tx-raw`. All are deployed with JWT required, and the anon key is a valid JWT.
- Tested one, harmlessly: `send-push` with `dryRun: true` and the anon key returned 200. A real call would push any title and text to every registered device (0 devices today).
- The others were not invoked. By source, anyone could trigger a board regeneration, a grading run or a dataset rebuild.
- The six admin functions are fine: `admin-ops`, `subscriber-admin`, `reel-run`, `site-publish`, `ai-content`, `fb-publish` all returned 401 without the admin key (tested).

### 4. `histories_tx` is writable by anyone — tested
- Policy `allow_all` (`ALL`, `USING true`, `WITH CHECK true`) for everyone. An update as the anon role succeeded inside a transaction that was rolled back.

### 5. Tiers are enforced on the device only
- Section 2. In a browser this is one line in the console. Not a data leak by itself — the data is open anyway (finding 2) — but it means the web app cannot be the gate.

### 6. Operator tables open to anonymous read
- `audit_logs` (2,901 rows; no email addresses found in them), `app_config` (all 62 rows: engine weights, Pro links, last reel run summary), `imports`, `engine_daily_report`, `engine_runs`, `hit_detection_runs`, `signal_auc_per_day`, `datasets_box`, `datasets_pair`, `horizon_blends`, `percentile_maps`, `histories`, and the ZK30 tables.
- No member data. But the full engine configuration and audit trail are public reading.

### 7. Logged-in members would lose reads the app needs
- Policies on `engine_daily_report`, `engine_runs`, `hit_detection_runs`, `marketing_reels` and both `push_tokens` policies name the `anon` role only. A signed-in member is `authenticated`, not `anon`. Those reads and the push-token write would return nothing the moment the app sends a member token. A break at M2, not a leak.

### 8. Grants are wide; only row policies hold the line
- `anon` and `authenticated` hold INSERT, UPDATE and DELETE grants on almost every table. Today row policies block them. One permissive policy added later opens a table completely (finding 4 is exactly that).
- `push_tokens` update policy is `USING true` for anon: by policy any caller may change any device row. Untested; 0 rows.

### 9. Linter items
- `v_coverage_summary` and `v_coverage_zk6` are SECURITY DEFINER views readable by anon.
- `site_board_released` has no fixed `search_path`. `pg_net` is installed in `public`.
- `site_public_*` views: no anon or member grant. Correct as built.

### What a Free member and an anonymous visitor can do today

| | Anonymous (anon key) | Logged-in Free member |
|---|---|---|
| Read Pro boards before release | **Yes** (finding 2) | **Yes** (same policies apply to everyone) |
| Read another member's data | No member data exists. `pro_subscribers`, `saved_slates`, `user_sessions`, `slate_credits`, `push_tokens`: no read policy, 0 rows returned | Same |
| Write | `histories_tx` (any), `push_tokens` (insert/update) | `histories_tx` (any); `push_tokens` blocked (finding 7) |
| Run server jobs | Eleven functions (finding 3) | Same |

### Proposed fixes — for approval, none applied

Each is a separate migration so each can be approved and rolled back alone.

**M1-a · close `histories_tx`**
```sql
drop policy "allow_all" on public.histories_tx;
create policy histories_tx_select_public on public.histories_tx for select using (true);
```

**M1-b · strip write grants from client roles** (row policies stay as the second lock)
```sql
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant insert, update on public.push_tokens to anon, authenticated;   -- the one client write the app makes
alter default privileges in schema public revoke insert, update, delete on tables from anon, authenticated;
```

**M1-c · board release clock on the three board tables**
```sql
-- is_pro() arrives with pro_entitlements in M3; until then this is the release clock alone.
drop policy snapshots_select_anon   on public.slate_snapshots;
drop policy snapshots_select_public on public.slate_snapshots;
create policy snapshots_select_released on public.slate_snapshots for select
  using (public.site_board_released(slate_date, scope));
-- M3 adds:  or public.is_pro(auth.uid())
-- same pattern on daily_intelligence and adaptive_tracking (their date and scope columns)
alter function public.site_board_released(date, text) set search_path = public, pg_temp;
```
**This one breaks things and cannot go first.** The Admin app, the reel capture rig (`scripts/render-allday-body.ts` reads with the anon key from the local app) and the native app all read unreleased boards with the anon key today. They need an operator read path before the policy changes. See the first operator question.

**M1-d · Pro reels out of public reach**
```sql
drop policy "anon read marketing_reels" on public.marketing_reels;   -- Admin reads it through admin-ops instead
update storage.buckets set public = false where id = 'marketing-reels';
```
Also breaks current readers: the Admin reel list, the captions sheet links and anything that opens a reel by its public address. Needs signed links from an admin function.

**M1-e · operator tables**
```sql
drop policy audit_logs_select_public on public.audit_logs;
drop policy imports_select_public    on public.imports;
-- app_config: replace the open read with a view of the keys the member app needs
```
Admin screens that read these move to `admin-ops`.

**M1-f · policies that name `anon` only** → recreate `TO anon, authenticated` on the tables the member app reads (finding 7), and make the `push_tokens` update match the caller's own device.

**M1-g · edge functions (code, not SQL)** — add the check `site-publish` already uses (admin key, or the service-role key as bearer) to the eleven functions in finding 3. Callers: the Daily Workflow, the CLI scripts, the Admin buttons. `compute-slate-zk6` is engine code under the repo's change gate; an auth-only change still gets `npm run zk6:parity` and an audit entry.

**The S4 tests in the work order** ("a Free user cannot read a Pro board before its release time…") fail today and pass after M1-c and M1-d.

---

## 6. New monthly cost

Current: $168.

| Option | Adds | New total |
|---|---|---|
| BTCPay self-hosted | $10–25 server (estimate; docs' own range is $10–70). Private TRON node if USDt on TRON is wanted: not priced | **$178–193** |
| Zaprite | $25 plan, which includes $25 of fees | **$193** |
| BitPay | No monthly fee found; 2% + 25¢ per sale; application fee, amount not stated | **$168 + per-sale** |
| Coinbase Business | No monthly fee found; per-sale rate unverified | **$168 + per-sale** |
| NOWPayments, CoinGate | Not available | — |

On every option, also: a login-email sender (pricing not checked this phase) and a second Cloudflare Pages project for `app.hitmasterzk.com` (pricing not checked this phase; the first project's plan is the reference).

---

## 7. Questions

### For Ledger
1. **Free on the site vs Free in the app.** Site and copy 6.8: the whole All-Day board. App today: two of six numbers on all three boards. Which is the rule?
2. **What does Pro get on the site that is true today?** Section 3 lists five things. The rest of the in-app Pro claims are not built. Write the Pro page from the five, or hold claims until built?
3. **R-4 against CLAUDE.md.** CLAUDE.md (MKT-107 R5) allows game names, "[State] Lottery", draw / results / midday / evening on the site and keeps every other Avoid word banned. R-4 adds "lottery", "numbers", "play". Copy 6.1 uses "numbers". Confirm R-4 supersedes R5 and I will amend the CLAUDE.md line and the site vocabulary switch at M2. Does R-4 reach `app.hitmasterzk.com`, or does the member app keep the app's voice?
4. **R9 amendment** (section 2): login email before the postal address is settled — confirm.
5. **Copy 6.2 Button B** "Go Pro on Facebook" on the site is inside the one-way valve (site → Facebook). Confirm no Meta-bound surface will carry the matching "or on the site" door.
6. **4.6 claim window.** "Each new roster import extends matched members and lets unmatched ones lapse" with a 35-day grant. Roster imports are by hand. If an import is late, paying Facebook members lapse on the site. Accept, or lengthen the grant?
7. **In-app paywall copy** (plans, prices, "Oracle+") is wrong today. In scope for M5, or separate?

### For the operator
1. **Section 5, finding 1.** Detail held in docs/private/sec07_detail.md (not committed).
2. **Admin sign-in.** Closing the board leak means the Admin app and the reel rig can no longer read with the public key. Two ways: (a) Admin reads go through the existing admin key, as Admin writes already do; (b) the operator gets a real login with an admin flag. Which?
3. **Provider:** BTCPay self-hosted (recommended), Zaprite, or other.
4. **If BTCPay:** Bitcoin on-chain only, or add the USDt plugin? Who runs the server — you, or do I prepare it for you to own?
5. **The three pass prices**, knowing a 30-day pass at $4.99 is a weak on-chain Bitcoin payment.
6. **Login-email sender:** Microsoft 365 mailbox (closing road) or a transactional sender on a subdomain.
7. **Refund wording** for 6.9.
8. **Approve, hold or change each migration** M1-a to M1-g.
9. **Is the GitHub repo meant to be public?**

### What only the operator can do
- Section 5, finding 1. *(new — do first; detail not committed)*
- Pick the provider.
- Create the wallet or the provider account in his own name. Seed on paper, never on the server.
- Put the three `PAY_` secrets in the secret store.
- Set the three pass prices.
- Rule on refund wording.
- Approve each migration before it runs.
- Set up the login-email sender and its DNS records; paste its settings into Supabase.

---

## Method and limits
- Live database read through the project's SQL tool: policies, grants, functions, buckets, counts. One write test, inside a rolled-back transaction.
- Live requests with the anon key: reads and one `send-push` dry run. No board was regenerated; no function that writes was invoked.
- The Supabase management API token on this machine is expired, so auth settings come from the project's public settings endpoint only. SMTP state, rate limits and redirect list were not readable.
- Provider facts were gathered by two research passes reading provider sites; quotes are theirs. Coinbase help pages refused direct fetch and rest on search excerpts of Coinbase's own pages. plisio.net did not resolve.
- The feature table comes from a code read of every gate; `results.tsx`, `book.tsx`, `zk30.tsx` and `intelligence.tsx` were read at their gates, not end to end.
- The repo is a shallow clone, so the date the env files were first committed is not known — only that they are on `origin/main` now.

## 8. Addendum 2026-12-14 — sign-in email senders (Ledger item E)

Checked on each provider's own pages, 2026-12-14. Nothing was signed up for. Sending would be from `auth.hitmasterzk.com`; every record below sits under that subdomain, so the 13 Microsoft 365 records are not touched (L6).

| | Resend | Amazon SES |
|---|---|---|
| Free | 3,000 a month, 100 a day, no expiry | No standing free quota. New AWS accounts get credits that expire. |
| Paid | $20/mo for 50,000 | $0.10 per 1,000 (about $0.30 a month at 3,000) |
| Works with Supabase sign-in email | Yes: `smtp.resend.com`, password = API key | Yes: `email-smtp.<region>.amazonaws.com` |
| New DNS records | 3, all under the subdomain: one MX and one SPF TXT on `send.auth`, one DKIM TXT | 3 DKIM CNAMEs under the subdomain; optional MX + SPF on a further subdomain |
| Approval before sending to anyone | None documented (not verified) | Yes. Starts limited to verified recipients, 200 a day; request to lift it answered within 96 hours |
| Content rule | Acceptable-use list bars "Gambling services or products". Lottery is not named. | No gambling or lottery line in the AWS policy |

Also looked at: Postmark (free tier 100 a month, too small; same gambling line; manual approval). Brevo (its pricing and legal pages would not load; nothing verified).

Recommendation: Resend first, for cost and setup. The risk is its gambling line: the emails carry only a sign-in link, but the sending site is lottery statistics, and Resend decides. SES is the fallback with no such line, at the price of an AWS account and the approval wait. The 100-a-day cap on Resend's free tier limits sign-ins to 100 a day; the first paid tier removes it.

## 9. Addendum 2026-12-14 — why slow 4G never reaches a readable screen (Ledger item E)

Cause found. It is not the size of the app code.

- The whole app waits behind one gate in `app/_layout.tsx:191`: nothing is shown until six font files have loaded.
- On the web, the font loader gives each font 6 seconds (`expo-font`, `ExpoFontLoader.web.js:142`). After that it reports a failure.
- On slow 4G the four Inter files (about 335 KB each) take 8.2 seconds each. They finish, but after the 6-second limit.
- The gate reads only "loaded", never "failed" (`useFonts` returns both; the second is ignored). So it stays shut for good. The screen shows "Loading K-Slate..." with nothing in flight. Traced for 180 seconds: 8 requests, all finished by second 16, no data request ever sent.

So any visitor whose fonts take over 6 seconds gets a permanent loading screen, not a slow one. A reload usually works because the fonts are then cached.

Fix, for M5 (not built: the app shell is a member-facing surface and no build was ordered):
1. Open the gate on "loaded OR failed". System fonts show until the real ones arrive. One line.
2. Cut the font weight: the four Inter files are 1.34 MB of a 2.5 MB first load. A subset in WOFF2 would be roughly a tenth of that.
3. Then re-measure against the 3-second target. Fast 4G is at 5.1 to 6.6 seconds today, so the code bundle (0.95 MB compressed) still needs work after the fonts.

## 10. Addendum 2026-12-14 — M2 sign-in sender: Resend's gambling line, quoted, and what it changes

Read on Resend's own page (resend.com/legal/acceptable-use, page stamped updated 2026-12-09), 2026-12-14. Nothing was signed up for.

**The line, in full.** It is item 7 of a 14-item list headed "Prohibited Sending Content". The whole item reads:

> "Gambling services or products"

The list has no lead-in sentence of its own. Lottery, betting, casino, sweepstakes and games of chance are not named anywhere on the page.

**Lines around it that matter more than the item itself (each quoted exactly):**

- "We do not approve use cases, review your content or campaigns before you send, or grant exceptions to this policy."
- "The same rules apply to every account and plan."
- "This policy can be stricter than the laws that apply to you."
- "We reserve the right to terminate your account at any time for violation of the provisions of this section."
- "Depending on the severity and your cooperation, we will try to work with you before any disruption."
- "Refunds will not be issued for breaches to our Acceptable Use Policy."
- The last item of the same list bars other emails that Resend finds, "in our sole discretion", hurt its reputation or deliverability (the words in quotes are Resend's; the rest is a summary).
- A separate list, "Prohibited Sending Purposes", has a "Restricted Industries" item that turns on what Resend judges, "in our sole discretion, is exploitative, deceptive, unethical, or otherwise high risk". Only that fragment was read word for word.
- The page makes no difference between a sign-in email and a marketing email.

**What this changes.** Section 8 recommended Resend first. That recommendation is withdrawn.

- Our emails would carry a sign-in link and nothing else. But the rule is about the sender's business as Resend sees it, Resend says it grants no exceptions and approves nothing in advance, and it can end the account at any time. Nobody can tell us beforehand that a numbers and lottery-statistics site with a paid tier is fine.
- If Resend ends the account, every sign-in on the site stops at once: no new accounts, no returning members. The way back is a second sender, and Amazon SES takes up to 96 hours to approve sending to the public.
- Amazon SES has no gambling or lottery line (section 8) and costs about $0.30 a month at 3,000 emails.

**Recommendation now: Amazon SES as the sender.** Start its approval request first, because the wait is the long step. Resend stays a possible second sender only if the operator accepts that it can be switched off without notice.

**Operator by hand, SES route (plain words):**

1. Create an AWS account (card needed). Pick the region US East (N. Virginia).
2. In Amazon SES, add the sending domain `auth.hitmasterzk.com`. SES shows three DKIM records (CNAME). Add those three at the DNS host as NEW records. Do not edit or remove any existing record; the 13 Microsoft 365 records stay DNS-only and untouched (L6).
3. Wait for SES to show the domain as verified.
4. Ask SES for "production access". Say: sign-in links only, sent when a person asks to log in, expected volume under 3,000 a month, no marketing. The answer comes within 96 hours.
5. In SES, create SMTP credentials. Paste the host, username and password straight into Supabase → Authentication → SMTP. They go nowhere else: not in chat, git, a report or a screenshot (L4).
6. In the same Supabase screen: sender address `signin@auth.hitmasterzk.com`, sender name `HitMaster ZK6`; set the Site URL and the allowed redirect addresses for the web app; raise the hourly email limit from 30; turn on the bot check for sign-up.

**What I can do once steps 1 to 6 are done:** send one test sign-in to an address the operator names, read the email's headers for SPF, DKIM and DMARC pass, and report.

**Draft sign-in email (for Ledger to rule on; nothing is set anywhere):**

- Subject: `Your HitMaster ZK6 sign-in link`
- Body: `Tap the link to sign in to HitMaster ZK6. It works once and expires in one hour.` / button `Sign in` / `If you did not ask for this, ignore this email. Nobody can sign in without the link.` / `HitMaster ZK6. 18+ only.`
- No board, no numbers, no price, no link other than the sign-in link.

**Still open from section 2:** MKT-107 R9 says "NO email of any kind until the postal address is settled." A sign-in email needs R9 amended in writing, or the postal address settled, before the first one is sent.

> **OPS-14, 2026-12-15:** the sender below is now the fallback. The sender in use is in `constants/mail.ts`; the switch is in `docs/ops14_mail_switch_check.md`.

## 11. Addendum 2026-12-14 — rulings on section 10, and what the operator must end up with

**Ruled (Ledger, 2026-12-14; the operator chose Amazon SES).**

- Sender: Amazon SES.
- MKT-107 R9 is amended: sign-in emails and order-status emails may be sent before the postal address is settled. Nothing promotional, no newsletter and no "board is up" email until it is.
- The sign-in email, exactly:
  - From name: HitMaster ZK6
  - From: signin@auth.hitmasterzk.com (section 10 said `login@`; corrected)
  - Reply-To: zerro@hitmasterzk.com
  - Subject: Your HitMaster ZK6 sign-in link
  - Body: "Tap the link to sign in to HitMaster ZK6. It works once and expires in one hour."
  - Button: Sign in
  - Then: "If you did not ask for this, ignore this email. Nobody can sign in without the link."
  - Footer: "HitMaster ZK6. 18+ only."
  - Nothing else: no board, no numbers, no price, no other link, no tracking pixel, no link tracking. A plain-text part with the same words.

**What the operator must end up with** (these replace the numbered steps in section 10; he sends screenshots and Ledger guides from them):

1. An Amazon Web Services account in his own name, with Amazon SES open in one region.
2. In SES, the domain `auth.hitmasterzk.com` showing "Verified", with DKIM showing "Successful".
3. At the DNS host, only NEW records under `auth.hitmasterzk.com` (three DKIM records, plus the mail-from records if SES asks). The 13 Microsoft 365 records unchanged (L6).
4. SES "production access" granted. Until it is, SES delivers only to addresses he has verified himself.
5. In SES: open tracking and click tracking off for this sender (no configuration set that adds either).
6. One set of SES SMTP credentials, typed straight into Supabase, Authentication, SMTP settings, and nowhere else (L4).
7. In Supabase, Authentication:
   - custom SMTP on, sender `signin@auth.hitmasterzk.com`, sender name `HitMaster ZK6`;
   - the "Magic Link" email template carrying the approved subject and words;
   - Site URL and the allowed return addresses set to the web app's address. That address does not exist until M5, so this last line waits.

**Two things in the ruling that the Supabase screen may not offer; to be checked on his screenshots, not assumed:**

- A Reply-To field. If there is none, replies go to `signin@auth.hitmasterzk.com`, which has no mailbox.
- A plain-text part. Supabase's template is a single HTML body.

If either is missing, the fix is a small "send email" function on our side that builds the message itself. That is a build, and needs a ruling.

**Ruled after this addendum (Ledger, 2026-12-14):** no send-email function for now. If the Supabase screen offers neither a Reply-To nor a plain-text part, the email goes without them and gains one line above the footer: "Need help? Email zerro@hitmasterzk.com". That is the only change allowed to the approved email.
