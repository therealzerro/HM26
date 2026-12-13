# MKT-107 — hitmasterzk.com, the search site · Phase 0 report

Work order: Ledger v2, 2026-12-13. Report only. Nothing built, nothing migrated, no DNS touched.
All figures below were read on 2026-12-13 (about 6:15 PM ET) from the live database, live DNS and the repo.

---

## 1. Summary

1. M1 (core + state pages) can be built in one session once rulings 1–6 land. It cannot LAUNCH in one session.
2. **Launch blocker 1 — provenance.** All 18,372 stored results carry `source = lotterypost_manual`. Zero rows are marked verified. Under Ledger's starting rule, 0% of rows are publishable today.
3. **Launch blocker 2 — standing law conflict.** MKT-81 (9/18) ruled the domain a tier-1 surface: no three-digit combinations, no state-tied results, no banned vocabulary. This order reverses all three. It needs an explicit superseding ruling.
4. **Launch blocker 3 — operator DNS steps.** The domain is still on GoDaddy parking. Nothing serves on it. Nothing in the app depends on it.
5. No jurisdiction is under 90 days of history. Nothing is held on that test.
6. "Whole history" is short: 4/9/2026 onward (Texas from 1/1). Every one of the 1,000 exact-order numbers has at least 7 draws on record, so no number page is empty.
7. We hold 39 draw streams, not 42 pages' worth. Tri-State is one draw for three states; Western Canada is one draw.
8. Recommended build: a plain TypeScript generator in `/site`, built on the GitHub runner, uploaded with wrangler. No Cloudflare build count. A failed lint uploads nothing.
9. Recommended data path: `site_public_*` views plus one database login that can read only those views. Release times enforced inside the views.
10. Email: collect into our own table at launch. Sending waits for the postal address.
11. Free-group joins cannot be attributed by link. Facebook reports no referrer for group joins. We can count clicks on our side only.
12. Cost stays $0. Estimated file count is about 1,330, against the 20,000 limit.

---

## 2. D1–D8

### D1 — Domain

**Findings**

| Item | Value today | Evidence |
|---|---|---|
| Registrar | GoDaddy.com, LLC. Registered 2026-08-05, expires 2027-08-05 | RDAP (Verisign) |
| DNS host | GoDaddy (`ns59` / `ns60.domaincontrol.com`) | live NS lookup |
| `@` A | 3.33.130.190, 15.197.148.33 (GoDaddy forwarding / parking) | live lookup |
| `www` CNAME | `hitmasterzk.com` | live lookup |
| MX | none | live lookup |
| SPF / TXT at `@` | none | live lookup |
| DKIM | none found on seven common selectors | live lookup |
| `_dmarc` TXT | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc_rua@onsecureserver.net;` (GoDaddy default) | live lookup |
| HTTP | 403 "Request forbidden by administrative rules" | curl |
| HTTPS | fails, no certificate | curl |
| Other subdomains | none found (`mail`, `email` do not resolve) | live lookup |

Unchanged since the MKT-81 report of 9/18.

**Every reference to the domain**

| Where | What | Preserve plan |
|---|---|---|
| `app_config.brand_domain` = `"hitmasterzk.com"` | read by no code path | nothing to do |
| `components/PickDetailModal.tsx:295` | a comment | nothing to do |
| `constants/proOffer.ts:47,50` | `groups/hitmasterzk` — a Facebook group slug, not the domain | nothing to do |
| `app_config.social_pro_group_url` | same Facebook slug | nothing to do |
| Supabase auth redirects | the app does not use Supabase Auth; no `auth/v1`, `redirectTo` or sign-in call exists in `app/`, `lib/`, `hooks/`, `components/` or the edge functions | nothing to break |
| Universal / app links | `app.json` has scheme `hitmaster` only. No `associatedDomains`, no `intentFilters`. No `.well-known` files exist | nothing to break; do not add any in this order |
| Privacy / terms URLs in the app | none point at the domain | nothing to break |
| Email | no MX, no SPF, no DKIM | nothing to break; keep the `_dmarc` record |

**Could not determine**
- Whether GoDaddy forwarding is still switched on (the A records say yes). GoDaddy locks the `@` A record while it is on.
- Whether DNSSEC is on at GoDaddy. If it is, it must be turned off before the nameserver change or the domain stops resolving.
- The Supabase dashboard's Auth URL settings (dashboard only). The app does not use them.

**Recommendation:** move DNS to Cloudflare, keep `_dmarc`, add nothing else. Launch gate item 1 is met by "nothing uses the domain", provided the dashboard check in operator step 0 agrees.

Operator steps are in section 3.

### D2 — Data per jurisdiction

**Totals:** 18,372 rows · 39 draw streams · 333 dates (1/1/2026 → 12/13/2026) · 220 of 220 sets · 1,000 of 1,000 exact orders.

Draw times are the ET times held in `components/DrawTicker.tsx`. They are not held in local time and are not checked against state sources. A dash means the ticker has no row.

| Code | Game name | Sessions | Midday (ET) | Evening (ET) | First date | Rows | Non-Sunday dates with no row |
|---|---|---|---|---|---|---|---|
| AR | Cash 3 | mid (no Sun), eve | 1:44 PM | 7:44 PM | 4/9 | 461 | none |
| AZ | Pick 3 | mid from 6/14, eve | 2:29 PM | 8:45 PM | 4/9 | 430 | none |
| CA | Daily 3 | mid, eve | 3:45 PM | 9:15 PM | 4/9 | 497 | none |
| CO | Pick 3 | mid, eve | 3:10 PM | 9:15 PM | 4/9 | 497 | none |
| CT | Play 3 | mid, eve | 1:45 PM | 10:14 PM | 4/9 | 497 | none |
| DC | DC-3 | mid, eve (2 draws) | 1:45 PM | 7:45 PM | 4/9 | 743 | none |
| DE | Play 3 | mid, eve | 1:25 PM | 7:00 PM | 4/9 | 496 | eve 9/10 |
| FL | Pick 3 | mid, eve | 1:00 PM | 9:15 PM | 4/9 | 497 | none |
| GA | Cash 3 | mid, eve (2 draws) | 12:14 PM | 6:44 PM | 4/9 | 745 | none |
| IA | Pick 3 | mid, eve | 12:58 PM | 8:58 PM | 4/9 | 492 | eve 10/15, 10/16, 10/17 |
| ID | Pick 3 | mid, eve | 3:44 PM | 9:45 PM | 4/9 | 495 | eve 10/31 |
| IL | Pick 3 | mid, eve | 1:25 PM | 10:05 PM | 4/9 | 497 | none |
| IN | Daily 3 (stored as both labels) | mid, eve | 12:59 PM | 8:59 PM | 4/9 | 497 | none |
| KS | Pick 3 | mid, eve | 1:55 PM | 9:55 PM | 4/9 | 495 | none |
| KY | Pick 3 | mid, eve | 1:05 PM | — | 4/9 | 497 | none |
| LA | Pick 3 | eve only | — | 10:25 PM | 4/9 | 247 | eve 6/26 |
| ME,NH,VT | Pick 3 (Tri-State) | mid, eve | — | — | 4/17 | 481 | none |
| MI | Daily 3 (stored as both labels) | mid, eve | 12:24 PM | 6:53 PM | 4/9 | 501 | none |
| MN | Pick 3 | eve only | — | 7:00 PM | 4/9 | 248 | none |
| MO | Pick 3 | mid, eve | 1:30 PM | 9:40 PM | 4/9 | 497 | none |
| MS | Cash 3 | mid, eve | 3:15 PM | 10:00 PM | 4/9 | 496 | eve 6/5 |
| NC | Pick 3 | mid, eve | 2:45 PM | — | 4/9 | 503 | none |
| NE | Pick 3 | eve only | — | 9:15 PM | 4/9 | 248 | none |
| NJ | Pick 3 | mid, eve | 12:40 PM | 10:40 PM | 4/9 | 512 | none |
| NM | Pick 3 | mid, eve | 2:45 PM | — | 4/9 | 496 | eve 5/25 |
| NY | Numbers | mid, eve | 2:00 PM | 10:00 PM | 4/9 | 497 | none |
| OH | Pick 3 | mid, eve | 12:14 PM | 7:14 PM | 4/9 | 497 | none |
| OK | Pick 3 | eve only | — | 9:45 PM | 4/9 | 248 | none |
| ON | Pick 3 | mid, eve | 1:45 PM | 10:15 PM | 4/9 | 492 | mid 10/29, 10/30; eve 10/30 |
| PA | Pick 3 | mid, eve | 12:50 PM | 6:25 PM | 4/9 | 497 | none |
| QC | Quotidienne 3 | eve only | — | 8:50 PM | 4/9 | 245 | eve 9/17, 12/2, 12/11 |
| SC | Pick 3 | mid (no Sun), eve | 12:30 PM | 6:30 PM | 4/9 | 461 | none |
| TN | Cash 3 | mid (2 draws, no Sun), eve | 9:53 AM, 12:53 PM | 6:53 PM | 4/9 | 674 | none |
| TX | Pick 3 | mid (2 draws), eve (2 draws), no Sun | 10:44 AM, 1:10 PM | — | 1/1 | 997 | none |
| VA | Pick 3 | mid, eve | 1:38 PM | 10:30 PM | 4/9 | 497 | none |
| W.Canada | Pick 3 | eve only | — | — | 4/9 | 245 | eve 11/30, 12/2, 12/11 |
| WA | Pick 3 | eve only | — | 10:30 PM | 4/9 | 248 | none |
| WI | Pick 3 | mid, eve | 2:00 PM | 9:30 PM | 4/9 | 496 | eve 5/11 |
| WV | Daily 3 | eve only, no Sun | — | 6:34 PM | 4/9 | 213 | none |

**Under 90 days of history:** none. The shortest stream is Arizona midday (183 days, the draw began 6/14).

**Import delay (last seven days, from `imported_at`):**
- Midday: imported the same day between 4:12 PM and 6:53 PM ET. That is about 2 to 6 hours after the draws.
- Evening: imported the next morning between 5:17 AM and 8:52 AM ET. That is about 7 to 14 hours after the draws.
- 12/7 and 12/8 were both imported on 12/9 at 1:18 PM ET. A missed day runs 1 to 2 days late.

**Could not determine**
- Whether the 20 non-Sunday dates with no row are missed imports or days with no draw.
- Local draw times and the evening time for KY, NC, NM, TX, Tri-State and Western Canada. These must come from each lottery's own site, by hand, in M1.
- How the count of 42 is composed. The database holds 39 codes: 35 single US codes including DC, Tri-State (3 states), Ontario, Quebec and Western Canada. The 42 was settled under STAT-01 G6; I did not re-derive it.

**Options for the page count**
- (a) 39 pages, one per draw stream. Tri-State is one page naming Maine, New Hampshire and Vermont.
- (b) 42 pages. Three or more would hold identical data, which is the thin-page case H5 forbids.

**Recommendation:** (a).

**Date pages:** dates from 1/1 to 4/8 hold Texas rows only. Recommend date pages start at 4/9/2026: 249 pages today.

### D3 — Results provenance

**Findings**
- `histories.source` has one value: `lotterypost_manual`, on all 18,372 rows.
- `verified_at` is null on every row. `discrepancy` is null on every row.
- DATA-06 (10/13) compared about 200 stored draws with results the operator pasted from the official feed. Those rows were repaired but never marked in `verified_at`.
- ARCH-09 reserved `official_<state>` as a source value. No row uses it.
- Share of rows meeting Ledger's bar today, as recorded: **0 of 18,372.**

**Lottery Post terms**
- I did not fetch Lottery Post. I have no terms text in this session.
- Our 7/25 scope note (from archive snapshots, not verified today) recorded: section 18 bars automated harvesting and gives storing results in a database as its example; the copyright page bars reuse in other lottery apps.
- The operator's paste is manual, not automated. Whether republishing pasted results on a public site is allowed is not something that note answers.
- I need the operator to paste the current terms text and the copyright page before I can report what they permit.

**Risk, plainly:** the daily workflow depends on that account. A public site that republishes 18,000 pasted results is the highest-exposure use we could make of it.

**Options**
- (a) Ledger's rule: publish a result only when it is checked against the state lottery's own public source. Today that publishes nothing.
- (b) Publish everything with the reference line. Fastest; carries the full account risk.
- (c) Launch the pages that need no results (home, today, record, how-it-works, free, pro), and open state, date and number pages as rows are verified.

**Recommendation:** (a) with the staging of (c).
- M1 ships the six no-results pages plus state pages in template form, unpublished.
- Verification is by hand at first: the operator or I compare stored rows with the state lottery's own results page, then set `verified_at` and `source = official_<code>`. No scraping.
- A stream's pages open when its last 30 days are verified. Number and date pages open when every stream on them is verified.
- I could not determine how many of the 39 lotteries publish a history page that covers back to 4/9. That is the first M1 task.

**D3d:** "official" is already blocked for results by `lib/social/brandLint.ts` (rule `no-official`). The reference line goes on every results block.

### D4 — What the free tier sees

| Time (ET) | Free group receives | Source |
|---|---|---|
| about 8:45 AM | Free brief and the Free All-Day reel: all six All-Day signals, digits in full | `POSTING_SCHEDULE.txt` v2 step 2; SOCIAL-13 depth rule |
| morning stack | The verify reel: yesterday's board, graded | schedule v2, "unchanged from v1" |
| before about 12:30 PM | `midday_free`: the midday board with every digit covered | `reel:midday --redact` |
| 4:30 PM, some days | `verify_midday`: today's midday board, cover lifted, graded. Only when it was imported in time and has a match | schedule; MKT-62 |
| before about 6:30 PM | `evening_free`: the evening board with every digit covered | `reel:evening --redact` |

Release rule for Pro cuts on the Page and Instagram (`lib/social/bufferPlan.ts:44–47`): Midday 4:30 PM ET the same day; All-Day and Evening 8:30 AM ET the next day.

So the site's public board, to equal the free tier:
- Morning: the All-Day board, six signals, in full.
- Midday board digits: not before 4:30 PM ET the same day.
- Evening board digits: not before 8:30 AM ET the next day.

**One conflict to rule.** E2 lists All-Day with the Pro boards held until 8:30 AM the next day. The free group already gets the full All-Day board the same morning, and E1 puts it on the site. I read E2 as covering the Midday and Evening boards only.

**Could not determine:** whether the site should wait for the operator's free-group post before showing the board. The reel run finishes before he posts.

### D5 — Build and deploy

**a. Location:** `/site` in this repo. The repo is PUBLIC, so nothing private may be committed under it and built output is never committed.

**b. Where the hook attaches**

| Operator action | Attach point |
|---|---|
| Reel run on the codespace | last step of `scripts/run-daily-reels.sh`, after `reel-run-summary.ts` |
| Reel run from Admin | last step of `.github/workflows/reel-daily.yml` |
| Daily Workflow click | after Step 5 in `components/admin/DashboardView.tsx` (`handleFullWorkflow`) |
| Ledger import + grading, Admin | end of the import wizard's hit-detection step (`components/admin/ImportWizardView.tsx`) |
| Ledger import + grading, CLI | end of `scripts/imports/import-results.ts` |

The app cannot run a build. From Admin the hook is a `workflow_dispatch` of a new `site-deploy.yml`, sent through the existing `reel-run` edge function pattern. No `schedule:` block.

**c. Two routes**

| | Cloudflare builds from Git | GitHub runner + wrangler upload |
|---|---|---|
| Cloudflare build count | about 90–120 a month of 500 | 0 |
| Every reel commit triggers a build | yes, unless path filters are set | no |
| Database secret lives in | Cloudflare | GitHub (already holds the reel secrets) |
| Lint gate before publish | inside the Cloudflare build | a step before upload; fail = no upload |
| GitHub minutes | none | free (public repo) |

**Recommendation:** GitHub runner + `wrangler pages deploy`.

**d. Data path — migration needed (not applied)**
- `site_public_results`: jurisdiction, game, date, session, digits, set. Only rows that pass the provenance rule.
- `site_public_boards`: date, scope, the six posted orders. The release times are a `WHERE` clause on `now()` in ET, so an early build never receives the rows.
- `site_public_record`: date, scope, posted order, match type, matched jurisdiction. Graded rows only. Reads `adaptive_tracking.posted_order`.
- `site_public_config`: `pro_price_display`, `social_pro_url`, `social_free_group_url`.
- One login role, `site_build`: `SELECT` on those four views and nothing else. `anon` and `authenticated` get no grant on them.
- The build connects with that login's connection string, held as a GitHub secret. No service key and no anon key in the build.

Finding to note: `slate_snapshots`, `adaptive_tracking` and `histories` are readable today with the app's anon key (public select policies). That is how the app works and is outside this order. It is why the site build must not use the anon key.

**e. Framework**

| | Client JS | Build time for ~1,330 pages | New dependencies | Reuses our lint and helpers |
|---|---|---|---|---|
| Plain TypeScript generator (`tsx`) | none | seconds | 0 | directly |
| Eleventy | none | seconds | 1 tool + plugins | through data files |
| Astro | none by default | under a minute | a framework | through imports |

**Recommendation:** the plain generator. It imports `lib/social/brandLint.ts`, `lib/jurisdictionNames.ts`, `constants/proOffer.ts` and `lib/dateUtils.ts` as they are.

**f. File budget**

| Type | Files |
|---|---|
| Stream pages | 39 |
| Date pages (4/9 onward) | 249, plus 1 a day |
| Number pages | 1,000 |
| Fixed pages, sitemap, robots, 404, CSS, icons, share images | about 40 |
| **Total** | **about 1,330** |

Limits read today from Cloudflare's docs: 20,000 files per site, 25 MiB per file, 500 builds a month on the free plan. After a year of daily date pages the total is about 1,700.

**g. Failure mode**
- Order of steps: build → lint every string → the release-time test → upload.
- Any failure exits before the upload. Cloudflare keeps serving the last deployment.
- The reason is written to the same run summary Admin already shows.
- Rollback: Cloudflare dashboard → the Pages project → Deployments → a previous deployment → "Rollback to this deployment".

**Release-time test (E2):** a three-digit grep cannot work, because every number has its own page. The design is two layers:
1. The view withholds the rows, so the build never has them.
2. The generator tags each board block with scope and date. The test fails the build if any block for an unreleased scope and date exists in any HTML, JSON or asset. It runs against fixtures at three clock times as well.

### D6 — Email capture

**a. Routes**

| | Double opt-in | One-tap unsubscribe | Export | Cost under 1,000 | Notes |
|---|---|---|---|---|---|
| A. Our own table + `lead-capture` edge function; sender added later | when a sender is added | built by us | SQL | $0 | the MKT-81 design: RLS on, zero policies, service role only |
| B. MailerLite free form | built in | built in | yes | $0 only to 250 or 500 subscribers; sources disagree, and a June 2026 cut to 250 is reported | not enough for 1,000 |
| C. Brevo free form | built in | built in | yes | $0; limit is 300 emails a day, reported | third-party figures, not checked on Brevo's own page |

Every list tool requires a postal address before it will send. Route A is the only one that can collect at launch without one.

**Recommendation:** A. Collect at launch into `web_leads` with a consent timestamp. Add the sender, the confirmation email and the unsubscribe link when the address is settled. The group button sits beside the form, never behind it.

**Could not determine:** current free-tier numbers from the vendors' own pricing pages. Check before choosing a sender.

**b. Postal address**
- FTC guidance: a valid address may be a street address, a PO box registered with USPS, or a private mailbox at a registered commercial mail receiving agency.
- USPS PO box: one undated source quotes from $4.67 a month. Price depends on the post office and box size. Check the local price.
- Virtual mailbox: I found no current price. Sources disagree on whether a purely virtual address qualifies; a real receiving mailbox at a registered agency does.
- A confirmation email is a legal question I cannot settle: whether it counts as commercial. Until ruled, nothing is sent.

**c.** Emails go in `web_leads` only. RLS on, no policies. Never in git, never in a report, never in a log line.

### D7 — Measurement

- **Cloudflare Web Analytics:** free, no cookies. It needs one small script. Pages read the same with JavaScript off; those visits are not counted.
- **UTM:** `utm_source=site&utm_medium=<page type>&utm_campaign=<cta id>` on every outbound link. Page types: `home`, `today`, `state`, `date`, `number`, `record`, `free`, `pro`, `how`.
- **CTA clicks:** Web Analytics does not count clicks. Design: links go through `/go/<cta id>`, a small Pages Function that adds one count and redirects. Works without JavaScript. Free plan allows 100,000 requests a day.
- **Search Console and Bing:** operator steps 9 and 10 in section 3. The sitemap is submitted once.
- **Admin → Funnel "Site" row (design only):** sessions (typed in or pulled from Cloudflare on a button press), CTA clicks and email sign-ups (counts from our own tables). Counts only.

**Limit to state now:** Facebook does not report where a group join came from. "Joins attributed to the site" at 90 days can only be CTA clicks on our side, set against the baseline of 15 joins per 30 days. A membership question ("How did you find us?") is the only direct measure.

### D8 — Effort and sequence

| Milestone | Task | Effort | Operator | Ledger |
|---|---|---|---|---|
| M1 | Migration: four views + `site_build` role | 1 hour | approve the migration | — |
| M1 | Generator, shared layout, CSS, footer, lint wiring | half a session | — | title patterns |
| M1 | `/`, `/today/`, `/record/`, `/how-it-works/`, `/free/`, `/pro/`, `/privacy/`, `/terms/`, 404, sitemap, robots | half a session | review privacy and terms | final copy for five pages |
| M1 | 39 stream pages (template + game facts table) | 2–3 hours | — | 39 intros |
| M1 | Local draw times and source-page list for 39 lotteries, by hand | 2–3 hours | — | — |
| M1 | `site-deploy.yml`, wrangler upload, release-time test, run summary line | 2 hours | Cloudflare token + account id into GitHub secrets | — |
| M1 | DNS move and Pages project | — | about 45 minutes (section 3) | — |
| M2 | Date pages, multi-state callouts | 2 hours | — | — |
| M2 | 1,000 number pages, internal links | 2 hours | — | — |
| M2 | Verification passes to open streams | ongoing, by hand | paste or confirm state results | provenance ruling |
| M3 | `web_leads`, `lead-capture`, form, thank-you page, `/go/` counter | 3 hours | — | form copy |
| M3 | Admin Funnel "Site" row | 2 hours | — | — |
| M3 | Launch gate: rendered examples, phone check, rollback shown once | 1 hour + reviews | phone check, privacy/terms sign-off | sign the examples |

---

## 3. Operator steps (iPad)

| # | Step | Taps | Minutes | What can go wrong | Undo |
|---|---|---|---|---|---|
| 0 | Supabase dashboard check | Authentication → URL Configuration. Read Site URL and Redirect URLs. Send me a screenshot | 2 | a redirect there names the domain | I add it to the preserve list before anything moves |
| 1 | Record today's DNS | GoDaddy → My Products → hitmasterzk.com → DNS. Screenshot every record | 3 | none | — |
| 2 | Check DNSSEC | same page → DNSSEC. If on, turn it off | 2 | left on: the domain stops resolving after step 6 | turn it back on later inside Cloudflare |
| 3 | Create the Cloudflare account | cloudflare.com → Sign up → free | 5 | none | — |
| 4 | Add the domain | Add a site → hitmasterzk.com → Free plan. Cloudflare lists the records it found | 5 | it misses the `_dmarc` record | add it by hand from the step 1 screenshot |
| 5 | Remove forwarding at GoDaddy | Domain → Forwarding → Delete | 2 | none; the domain serves nothing today | re-create the forward |
| 6 | Change nameservers | GoDaddy → Nameservers → Change → "I'll use my own" → the two names Cloudflare shows | 5 | a typing error. Takes up to 24 hours, usually under one | set them back to `ns59.domaincontrol.com` and `ns60.domaincontrol.com` |
| 7 | Create the Pages project and a token | Workers & Pages → Create → Pages → Direct upload → name it. Then My Profile → API Tokens → "Edit Cloudflare Pages". Put the token and the account id into GitHub repo secrets | 10 | token pasted into chat or a file | revoke the token, make a new one |
| 8 | Connect the domain (after the first upload) | Pages project → Custom domains → add `hitmasterzk.com`, then `www.hitmasterzk.com` | 5 | added before step 6 finishes: stays "pending" | remove the custom domain; the site stays on its pages.dev address |
| 9 | Web Analytics | Analytics → Web Analytics → enable for the site | 2 | none | disable |
| 10 | Search Console | search.google.com/search-console → Add property → Domain → copy the TXT value → Cloudflare DNS → add TXT → Verify → Sitemaps → submit | 10 | TXT typed wrong | delete the TXT and re-add |
| 11 | Bing Webmaster | bing.com/webmasters → Import from Search Console | 5 | none | — |

About 55 minutes in total, plus the wait in step 6. Steps 0–7 can be done today. Steps 8–11 wait for the first upload.

---

## 4. Rulings needed from Ledger

1. **MKT-81 supersession.** Does this order replace the 9/18 law that the domain is a tier-1 surface (no three-digit combinations, no state-tied results, no banned vocabulary)? If yes, may the Page, Instagram, YouTube or any ad link to the domain? MKT-81's reason was that Meta reviews the destination of a link.
2. **Provenance rule.** Option (a), (b) or (c) in D3. And who verifies: the operator, me against pasted state results, or both.
3. **All-Day in E2.** Is the All-Day board shown on the site the same morning (as in the free group), with only Midday and Evening held to their release times?
4. **Page count.** 39 pages (one per draw stream) or 42.
5. **Vocabulary switch (I1).** Confirm the allowed nouns. `CLAUDE.md` bans "lottery" and "Pick 3" on public strings; it will need one line exempting `/site` once ruled.
6. **Date pages start at 4/9/2026**, leaving out the Texas-only dates before it.
7. **Posting stamp on `/today/`.** Which moment is "posted": the reel run's finish, or the free-group post (`marketing_reels.posted_at`)?
8. **Build route and framework.** GitHub runner + wrangler; plain TypeScript generator.
9. **Email route A**, and whether a confirmation email may be sent before the postal address is settled.
10. **CTA counting** through `/go/<id>` (a Pages Function).
11. **Missing-row dates** (20 in D2): show the gap as "no result on record", or hold the stream until each is checked.

---

## 5. Questions only the operator can answer

1. Is GoDaddy forwarding on for the domain, and is DNSSEC on? (steps 1–2 show both)
2. Does the Supabase dashboard list any redirect URL on the domain? (step 0)
3. Please paste Lottery Post's current terms of use and copyright page text.
4. Is any email address at hitmasterzk.com in use or planned?
5. PO box or private mailbox: which, and when?
6. Which of the 20 missing-row dates were real no-draw days, if you know?
7. May I apply the `site_public_*` migration to the live database when M1 starts?

---

Sources for figures read from the web today:
- Cloudflare Pages limits — https://developers.cloudflare.com/pages/platform/limits
- Cloudflare Pages direct upload — https://developers.cloudflare.com/pages/get-started/direct-upload/
- FTC CAN-SPAM compliance guide — https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
- MailerLite free plan changes (third party) — https://blog.groupmail.io/mailerlite-free-plan-alternatives/
- Free email tool comparison (third party) — https://zapier.com/blog/free-email-marketing-software
- PO box price quote (third party, undated) — https://blog.aweber.com/?p=101180
