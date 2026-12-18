# HitMaster — digest for Ledger

`MASTER_AUDIT.md` stays the one source of truth; where this file and the audit differ, the audit wins. Sections 1 and 3 are copied from the audit and the handoff by `npm run digest`. Sections 2, 4 and 5 are written by hand. Counts and pass/fail only: no member detail, key or private count.

Audit list up to 2026-12-16.

## PUBLISH BATCH

Standing rule (operator's word, Ledger 12/16 5:15 PM ET): work is pushed when the suite is green and NOT published one piece at a time. The operator runs this list in this order on the evening of 12/17. Each step names the commit that needs it and the check to run after it. Updated with every push. Last update: console member requests (OPS-15 E), 12/17.

**✅ THE SITTING IS COMPLETE (12/17 evening; Ledger 9:40 PM). All 14 steps of the FINAL PUBLISH BATCH are done; `main` = `8d5384f`. Histories: `console2_members` 20261218013032, `console2b` 20261218013143, `ontime1` 20261218013308. Functions: `web-lead` v12, `site-board` v5, `console-pro` v8. Every row below marked N1c to N8 and B1 on is done. ⚠️ One thing is NOT live: Google Analytics. The variable `ANALYTICS_LIVE` was empty in all three builds (run logs), so no tag is on any page. It must be a repository VARIABLE of exactly that name, value 1, then the three deploys once more.**

**NEXT PUBLISH (built after the sitting; each step on the operator's word).** Branch `day-1218`, not on `main`. Nothing here needs a function or a migration.

| Step | What | Whose hand | Check after it |
|---|---|---|---|
| P1 | Optional, first: a repository VARIABLE named exactly `ANALYTICS_LIVE`, value `1` (Variables tab, not Secrets). It was empty in all three builds of the sitting | operator, a setting | the run log prints `ANALYTICS_LIVE: 1` |
| P2 | Push `day-1218` to `main` (SITE-SIZE-1: the failed 11:05 PM site publish; HELPLINE-1; WTP-RULE-1 and its Pro-block line; MAIL-DELAY-1 items 1 to 4; audit). **Before the evening import, which publishes the site by itself** | Claude Code, on his yes | `origin/main` = the pushed commit |
| P3 | `site-deploy` FIRST, then `member-deploy` (target test), `join-deploy` (target test), branch `main` | operator, browser | site run green, its Build log says `lint clean` and names no page over 60 KB; "Help: 1-800-MY-RESET" under a Pro offer on each, and the number dials |
| P4 | Separate, any time: push `console-3` (the zoom fix) to `main`, then `console-deploy` | Claude Code on his yes, then operator | on his iPhone, tapping a field no longer zooms the page |

**TONIGHT — Ledger 12/17 2:35 AM, items 1 and 2. In this order; each on the operator's word in the session unless marked done.**

| Step | What | Whose hand | Check after it | Way back |
|---|---|---|---|---|
| T0 | ✅ APPLIED 12/17 08:35 UTC (operator pre-cleared; history 20261217083550). Migration `2026_12_17_profile1_photo_storage.sql`: bucket `member-photos` private, 64 KB, WebP/JPEG; 4 owner-only policies | done | bucket private; 4 policies, all signed-in, all with the owner check | rollback block in the file |
| T1 | ✅ APPLIED 12/17 12:04 UTC on the operator's word (history 20261217120430; anon/authenticated no table access, RLS on, 0 policies; send = authenticated only; console functions service only). Migration `2026_12_17_profile1_support.sql` (Contact support: table `member_support`, send 5 a day, console list/done; the member page counts it) | Claude Code, on his yes | anon/authenticated cannot read the table; send needs sign-in; console functions service only | rollback block in the file |
| T2 | ✅ DEPLOYED 12/17 on the operator's word as v7 (was v6; verify_jwt on; signed-out 401). Deploy `console-pro` (adds `support_list`, `support_done`) | Claude Code, on his yes | verify_jwt on; signed-out 401 | redeploy the previous version |
| T3 | ✅ PUBLISHED 12/17 12:10 UTC (run 50049568475, `f21404b`, operator in the browser). Signed-out checks pass; Profile pieces in the live build, no mail link; signed-out send refused. Signed-in look = operator's phone. `member-deploy` from `main`, target test (PROFILE-1 Profile screen) | operator, browser | Profile: photo/initials, Member since, plan line; Contact Support opens the form; no mail link | re-run from `5408751` |
| T4 | ✅ PUBLISHED 12/17 12:12 UTC (run 50049990553, `f21404b`, operator in the browser). Live console carries Messages from members + support_list/support_done; signed-out console-pro 401. `console-deploy` from `main` (REQUESTS: Messages from members) | operator, browser | the section lists messages (or says its migration is not applied) | re-run from `9f1251d` |
| T5 | Reels: nothing to publish. The operator's next `reel:daily` run carries the caption block, the app beat and the last card | operator, as always | captions: one link, 18+ line; last card on each reel | revert the REEL-WEB-02 commit; `FB_SITE_LINK_LIVE` off removes them with the other Facebook site lines |
| T6 | SE1: FIX-1/FIX-2 accepted by Ledger 12/17 9:30 AM. ✅ The merge is on `main` (`067def4`, operator's word 12/17). See TONIGHT'S SITTING | — | — | — |

**Rule in force (Ledger 12/17 1:30 PM):** after any change to sign-in or the return page, run `npx tsx scripts/tap-check.ts <build>` in both engines (`WK=1` for Safari's) before it is pushed. And `npx tsx scripts/session-check.ts <build>` (SESSION-1: sign-ins last), both engines. 15 ways in since CONSOLE-2 (four are a blocked or signed-out member).

**TONIGHT'S SITTING, 12/17 (off-peak, after the evening draws are graded; the operator names the time). Each on his word.**

| Step | What | Whose hand | Check after it | Way back |
|---|---|---|---|---|
| N0 | ✅ DONE 12/17: `067def4` (the `seo-1` merge and the day branch up to it) pushed to `main` on the operator's word in the session. Nothing published by the push. An import or a reel hand-off publishes the site from `main` | — | the four search pages, NC, GA and NY match the pictures after the first site publish | revert the merge |
| N0b | ✅ LIVE 12/17 ~1:20 PM ET: sign-in fix BUG-191 and BUG-192, `8fbe9fd` on `main`, member-deploy run 50124507498 (operator). ✅ A real sign-in with the email's button works (operator, 12/17 ~2:50 PM ET) | operator | lands on Home | re-run from `067def4` |
| N1 | ✅ APPLIED 12/17 ~7:52 PM ET ahead of the sitting (list A, operator's word; history `20261218005032`; checks pass). **Apply `2026_12_17_cta2_ladder.sql` FIRST** (the Free and Pro limits, Played log for Free, tracked numbers, search by number). Safe under the live web app | Claude Code, on his yes | `SELECT public.member_ladder()` = 7, 3, 50, 45, 7; signed-out calls refused | rollback block at the foot of the file |
| N1b | ✅ APPLIED 12/17 ~7:52 PM ET (list A; history `20261218005050`; checks pass). **Then apply `2026_12_17_cta2_invites.sql`** (invite links and free months; needs N1). Safe under the live web app: nothing calls it until N4 | Claude Code, on his yes | `SELECT count(*) FROM member_invites` = 0; signed-out calls refused | rollback block at the foot of the file |
| N1c | **Then apply `2026_12_17_console2_members.sql`** (CONSOLE-2 part A; needs N1 and N1b, because it carries the newest form of two functions from N1). It also removes the old console delete: from here until N6 the console's old "Delete this member" answers an error. Must be before N4: the app's new "Delete my account" topic is refused without it | Claude Code, on his yes | `SELECT count(*) FROM address_hash_salt` = 1; signed-out and member calls refused; plays and prefs foreign keys valid | rollback block at the foot of the file; a deleted account cannot come back |
| N1d | ✅ APPLIED 12/17 ~7:52 PM ET (list A; history `20261218005100`; checks pass). Migration `2026_12_17_cta2_week.sql` (CTA-2 item 11, "Your week": one new read-only function, no table). **After N1.** | Claude Code, on his yes | as a signed-in member `SELECT public.member_week()` = last Monday to Sunday with counts | `DROP FUNCTION public.member_week();` |
| N2 | ✅ APPLIED 12/17 ~7:52 PM ET (list A; history `20261218005111`; checks pass). Optional, same sitting: `2026_12_16_p4_member_events.sql` (the counts of what opens the Pro sheet; the five new origins are in it) | Claude Code, on his yes | the console's origin rows fill | rollback block in the file |
| N2b | Deploy the function `web-lead` (knows the three new consent wordings: join page, log-in page, and the site's box). **Must be before N3:** once N3 is on `main`, an import or a reel hand-off can publish the site by itself, and the site's email box would be refused | Claude Code, on his yes | a form on the live join page and on the live site is still accepted; browser check settings unchanged | redeploy the previous version |
| N2c | Deploy the function `site-board` (marker 8d: one new signed-in-only request; nothing else changes, no new secret). Before N4 | Claude Code, on his yes | `?mark=1` without a sign-in = 401; the board still answers as before; browser check settings unchanged | redeploy the version before (any marker is then refused and the site shows the visitor's page) |
| N3 | Push the CTA-2 commits of `day-1217` to `main` | Claude Code, on his yes | suite green on the commit | revert the commits |
| N3b | Set the repo variable `ANALYTICS_LIVE` = 1 (Settings, Secrets and variables, Actions, Variables). Before N4, N5 and N7, because each build reads it. Skip it and everything else still goes out, without the count | operator, a setting | after N7: Google's Realtime page shows his own visit on each host | delete the variable, run the three deploys again |
| N4 | `member-deploy` from `main`, right after N3 | operator, browser | My plays opens for Free; Track a number saves; a 4th opens the Pro sheet; close and reopen the browser: still signed in (SESSION-1) | re-run from `8fbe9fd` |
| N5 | `site-deploy` from `main`, after N4: the new `/pro/` names the log limits and tracked numbers, so it must not go out before N1 and N4. No import or reel hand-off between N3 and N4 | operator, browser | `/pro/` H1 "Keep your log. Track your numbers. Search every state."; one gold button a page | re-run from `067def4` |
| N6 | Deploy the function `console-pro` (adds `invites` and CONSOLE-2 part A's eight member actions; sign-in check stays on; also SESSION-1: a fresh code for switches, import write and corrections, so the console page must go out right after it), then `console-deploy` from `main` (labels of the new origins, the Invites counts) | Claude Code on his yes; then operator, browser | MEMBERS names them and shows Invites; the operator signs in by email ONE more time, then closes and reopens the browser: straight in, no email | re-run from `f21404b` |
| N7 | `join-deploy` from `main` (the front leads with the account, the list second; AUTH-ID-1's log-in page with a sign-in side). N4 and N6 carry the web app's and the console's new screens | operator, browser | `/login/` shows the New account label; `/login/?mode=signin` the Sign in label; a link asked for there arrives | re-run from `067def4` |
| N8 | Paste the two sign-in emails in the sign-in service. **"Confirm signup"** = `docs/signup_email_template.html`, subject "Welcome to HitMaster: confirm your email". **"Magic link"** = `docs/signin_email_template.html`, subject "Your HitMaster sign-in link". Sender name "HitMaster ZK6" | operator (a setting) | Claude Code checks both word for word; then the operator signs in once as a new address, once as a returning one: the email's button opens our page with "Sign me in", one tap signs in, and the typed code works | paste `docs/signin_email_template_v2.html` in both |

**IN TONIGHT'S BATCH (Ledger 12/17 5:40 PM: "bring both in") — CONSOLE-2 part B and ONTIME-1 step 2.** The one numbered list is the FINAL PUBLISH BATCH comment on issue #3, 18 steps, code = the tip of `day-1217`. B1 goes right after N1c; O1 after N1d; B2 is N3 (one push); B3 is N6 (one `console-pro` deploy, one `console-deploy`). Fallback if the operator wants tonight small: the 16-step batch at `af45f73`, and these four the next sitting.

| Step | What | Whose hand | Check after it | Way back |
|---|---|---|---|---|
| B1 | Apply `2026_12_17_console2b.sql` (5 operator-only functions, 1 table for previews; no member screen touched). Needs N1c | Claude Code, on his yes | signed-out calls refused; `SELECT count(*) FROM console_import_previews` = 0 | rollback block in the file |
| B2 | Push the part B commits to `main` | Claude Code, on his yes | suite green on the commit | revert the commits |
| B3 | Deploy the function `console-pro`, then `console-deploy` from `main` straight after (the switches ask for a typed word on both sides) | Claude Code on his yes, then operator in the browser | TODAY opens with its one line; REQUESTS has its tab; a switch asks for TURN ON | redeploy the previous version; re-run the previous publish |
| O1 | **Apply `2026_12_17_ontime1.sql`** (ONTIME-1 step 2; needs nothing from part B). Then the member app, the site and the console are published as usual: either order works | Check: the console's late line names the closed draws; "As Pro saw it" reads "Posted to Pro before the draws." | Way back: the rollback line at the foot of the file |

| Step | What | Needed by | Check after it |
|---|---|---|---|
| 1 | Facebook lines and the join link ON, on his word the evening of 12/17. He asks for a sign-in link on the join page and opens it on his phone; then Claude Code runs `npm run launch:check -- --link-arrived --sent=<console count> --turn-on`, which flips the switch only if every line passes, and pushes. Comes first so steps 3 and 4 carry it. | launch | `npm run check:search-site` passes; `facebookDoor.test.ts` green; the 12/18 morning captions carry the join address only |
| 2 | ✅ DONE 12/17 3:42 UTC as batch step 12 (operator set the variable; site-deploy run 49969528910; 1655 indexable, sitemap 1655 addresses, join and web app still noindex). Search on his separate word: set the repo variable `SITE_INDEX` = 1 (a setting, his hand). Skip if no word. | launch | after step 3: home and a state page have no noindex tag; robots.txt lists sitemap.xml |
| 3 | ✅ DONE 12/17 3:17 UTC (run 49966352555, `269036a`, started by the operator in the browser; batch step 2). `site-deploy` from `main`. The site also republishes itself after an import; this one catches every later push. | `e57df07` (a straight match shows once its draw is graded), `83c91ef` (home headline), step 1, step 2 | Home headline reads "Six numbers a day for Pick 3 in 42 states and provinces."; a state with a straight match on today's board shows it under "Today, on this morning's board"; robots.txt 2 lines (3 with search) |
| 4 | ✅ DONE 12/17 3:20 UTC (run 49966798038, `92b403e`, started by the operator in the browser; batch step 3; signed-out checks pass). `member-deploy` from `main`, target test (the web app) | `7d68fc5` (speed A, C, D), `897e59c` (triple mark on past days), `9ccd6d6` (Results: one Filter line, video under the table, accounts in More), `edae39e` (WEB-2 section 2, Home order), `136dca9` (WEB-2 section 3, the ticker), `b0ec4f8` (section 2 review fixes), `17b8652` How to play (LAUNCH-1 section 7), `0c9457d` How to play name check (21 states keep names), `1a254fe` Where to play member side (shows nothing until steps 5 to 7 and the operator's save), Played log screens and ticker line 6 (this push; the button opens the Pro sheet for Free, and until step 6b the sheet and My plays say "The Played log is not open yet."), step 1 | Sign-in page readable at once on a slow phone; Results opens on the all-states table with the day and Filter on one line; Filter sheet opens and its count shows; video card under the table; Home More menu lists the four accounts; a past triple day shows its mark; Home reads ticker, matches, yesterday's board, the Triple banner, the six, the chart, the video, the Pro offer (Free); the ticker runs, stops under a finger, and every line opens its door |
| 5 | ✅ APPLIED 12/17 3:24 UTC (history 20261217032419; batch step 4). Migration `2026_12_17_launch1_s7b_where_to_play.sql` (the one "Where to play" link: one settings row, OFF and empty) | Where to play (LAUNCH-1 7b, this push) | `SELECT url, words, is_on, paid FROM where_to_play` = one row: empty, "Where to play online", off, not paid. Members see no change |
| 6 | ✅ DEPLOYED 12/17 ~3:35 UTC as v3 (batch step 10; verify_jwt on; no sign-in = 401). Deploy `console-pro` (adds `where_play`, `where_play_set`, `plays`, `today`, `switches`, `switch_set`, `import_stored`, `import_write`, `result_find`, `result_correct`, `member_page`, `member_delete`, `list_find`, `list_remove`; the typo guard runs again on the server; checks the link and the button words before writing; `today` reads the site and app publish runs from GitHub with the token site-publish already has, read only, no new secret) | steps 5, 6b, 6c, 6d, 6e, 6f, 6g (each action says "not yet" until its migration is in) | Console sign-in opens TODAY; Site and App publish lines show a time and a commit; verify_jwt as before |
| 6b | ✅ APPLIED 12/17 10:15 PM ET (batch step 1). Migration `2026_12_17_web2_s4_played_log.sql` (the Played log: two tables, plays close at the draw's bet cutoff, graded on read; nothing is written until a Pro member logs a play) | Played log (WEB-2 section 4, this push) | `SELECT public.play_close_at(DATE '2026-12-18', 'TX', 'midday')` = 10:30 AM ET; as a signed-in member `SELECT public.member_plays(current_date, current_date)` = no rows. Checked on a throwaway Postgres before this push: `sh scripts/sqlcheck/run.sh ...` 34 of 34 |
| 6c | ✅ APPLIED 12/17 3:26 UTC (history 20261217032620; batch step 5). Migration `2026_12_17_ops15b_console_today.sql` (console TODAY: one read-only function, operator only; writes nothing) | Console TODAY (OPS-15 B, this push) | Console opens on TODAY with 13 lines and the last five faults; Refresh reads again. Checked on a throwaway Postgres: 18 of 18 |
| 6d | ✅ APPLIED 12/17 3:27 UTC (history 20261217032700; batch step 6; five rows all OFF). Migration `2026_12_17_ops15c_switches.sql` (the five switches as server rows, ALL OFF; change only in the console with a reason, logged) | Console SWITCHES (OPS-15 C, this push) | SWITCHES tab lists five, all OFF; a turn-on with a failing check is refused. Checked on a throwaway Postgres: 18 of 18. Turning any switch ON stays the operator's word, after its check passes |
| 6e | ✅ APPLIED 12/17 3:28 UTC (history 20261217032834; batch step 7). Migration `2026_12_17_ops15d1_import_preview.sql` (one read: a date's stored results and the typo-guard setting; writes nothing) | Console IMPORT preview (OPS-15 D1, this push) | IMPORT tab: a paste shows rows per state, new and already stored, dropped lines, held rows, Maryland apart. Checked on a throwaway Postgres: 10 of 10 |
| 6f | ✅ APPLIED 12/17 3:31 UTC (history 20261217033127; batch step 8; refuses, switch off). Migration `2026_12_17_ops15d2_import_write_correct.sql` (D2 write and D3 correction; both refuse while the import_write switch is off, and that switch cannot pass its check before three proven days). Needs 6d and 6e first | Console import write + correct a result (OPS-15 D2/D3, this push) | IMPORT tab says "Writing is off". Checked on a throwaway Postgres: 28 of 28 |
| 6g | ✅ APPLIED 12/17 3:32 UTC (history 20261217033207; batch step 9). Migration `2026_12_17_ops15e_member_requests.sql` (member page, delete a member, one list address; new table `member_deletions` for counts). Needs the console migrations already in the batch | Console member requests (OPS-15 E, this push) | MEMBERS shows "Member requests". Checked on a throwaway Postgres: 24 of 24 |
| 7 | ✅ DONE 12/17 (run 49968887878, `a4bde82`, started by the operator in the browser; batch step 11; signed-out check: noindex, real build, new screens present). `console-deploy` from `main` (the HOW TO PLAY tab; also carries the `home`/`howto`/`played` origin labels and the MEMBERS Played log row) | step 6 | HOW TO PLAY tab opens and shows OFF. Nothing turns on until the operator enters a link, ticks On and saves with a reason; that save is a LOG row |

**PRO-WEEK-1 batch (Ledger 12/16 10:18 PM and 10:46 PM). In this order; each on the operator's word in the session.**

| Step | What | Whose hand | Check after it | Way back |
|---|---|---|---|---|
| PW1 | ✅ APPLIED 12/17 04:17 UTC (history 20261217041703; window closed, 0 Pro weeks; all checks pass). Migration `2026_12_17_pro_week_1.sql` (source `trial`, the offer row CLOSED, the grant inside `member_access`, console reads) | Claude Code, on his yes | history row; live `member_access` equals the file; `pro_week_window()` = closed; signed-out callers cannot grant or set; a signed-in check of `member_access` still answers | `member_access` from `2026_12_16_launch1_roster.sql`; the offer row stays closed, so nobody is granted |
| PW1b | ✅ APPLIED 12/17 05:01 UTC on the operator's yes (history 20261217050142). Calendar-day grant: ends 11:59 PM ET on day 7. Live body equals file; anon no execute; window closed; 0 Pro weeks | done | — | re-apply the grant from `2026_12_17_pro_week_1.sql` |
| PW2 | ✅ DEPLOYED 12/17 on the operator's yes: `console-pro` v4 (was v3), verify_jwt on, signed-out `pro_week` / `pro_week_set` = 401 | done | — | redeploy `console-pro` from `16b0138^` |
| PW3 | ✅ PUBLISHED 12/17 05:06 UTC: `member-deploy` run 49980538524 from `273f6f4` (Part A included), all steps green; `check-member-host` all pass (noindex, 4 signed-out routes → sign-in, 0 outside requests, sign-in readable ≤0.6 s); live script carries the plain lines, help link and timeline | done | — | re-run member-deploy from `92b403e` |
| PW4 | ✅ PUBLISHED 12/17 05:09 UTC: `console-deploy` run 49981097409 from `0e9e0f5`, all steps green; signed out: 200, noindex header + meta, live build (no sample data), Pro week card in the script | done | — | re-run console-deploy from `a4bde82` |
| PW5 | ✅ RAN 12/17: `launch:check` — PASS site, web app, join on the real domain; FAIL (operator steps, unchanged): a sign-in link arrives, links sent today on record. Re-run with `--link-arrived --sent=<count>` before PW8 | done | — | none |
| PW5b | ✅ 12/17 `console-pro` v5 deployed on the operator's yes (BUG-CONSOLE-SW-01 `43fbd4c`: SWITCHES/import write/correction answered 400); verify_jwt on, signed-out 401 | done | — | redeploy from `16b0138` |
| PW6 | ✅ OPENED 12/17 05:28 UTC by the operator from SWITCHES: window open, Thu 12/17 12:28 AM ET → Thu 12/24 11:59 PM ET (7 days on), changed_by set, 0 Pro weeks at open | done | — | close early from SWITCHES with a reason |
| PW7 | `site-deploy` and `join-deploy` from `main`, AFTER PW6 (both read the window at build; carry Part A `d6fd763`: one covered figure, no false "Not on record", one main button, plain lines) | operator, browser | site first door "Get 7 days of Pro free"; join first door "Get 7 days of everything free"; both with "No card. Ends by itself after 7 days." | close the offer, run both again |
| PW7b | ✅ 12/17 05:29 UTC `site-deploy` run 49984016471 from `ec64154`, window OPEN at build — live: home + state page show ONE filled button "Get 7 days of Pro free" → sign-in, its line, plain lines under it, "See today's six free" / "Log in free" as text links. **join-deploy still owed** | done | — | close the window, re-run site-deploy |
| PW7c | ✅ 12/17 05:33 UTC `join-deploy` run 49984526970 from `f574a71`, window OPEN at build — live: "Get 7 days of everything free" → /login/ above the email form, its line, the plain line (web-app wording) + help link under it; noindex header. **PW7 complete** | done | — | close the window, re-run join-deploy |
| PW7a | ✅ 12/17 05:15 UTC `site-deploy` run 49982110950 from `f5e552c` — green. Built with the window CLOSED (PW6 not done yet), so doors show today's words; Part A is live (one filled button on home and above state results, "Log in free" text link, plain lines + help link on home and /pro/, "Result coming", one covered figure). **PW7 still owed after PW6** (site + join) | done | — | re-run site-deploy from `100ecf8` |
| PW8a | ✅ 12/17 `launch:check -- --link-arrived --sent=1`: 5 of 5 PASS (site, web app, join on the real domain; a sign-in link arrives; links sent today 1 < 150). Switches may go on | done | — | none |
| PW8 | ✅ 12/17 ~05:40 UTC: operator turned both switches on in console (live: on, changed_at/by set). Code values on: `FB_SITE_LINK_LIVE` via `launch:check --turn-on` (5/5, record), `JOIN_LINK_LIVE` on his switch. Captions/reels carry them from the next run. **Owed: join-deploy** (login page "The wait is over…"); console-deploy cosmetic (card says code on) | done | — | both constants false, push, join-deploy; switches off |
| PW8b | ✅ 12/17 05:50 UTC `join-deploy` 49986922230 + `console-deploy` 49986941514 from `9f1251d`, both green. Live: join /login/ "The wait is over. The HitMaster web app is open." + "Log in free. No card.", noindex; join home 7-day door + plain line; console live build, noindex. **PRO-WEEK-1 batch COMPLETE** | done | — | see PW8 rollback |
| II1 | ✅ APPLIED 12/17 06:09 UTC on the operator's yes (history 20261217060920): live console_import_write equals file, DO NOTHING, correction gate gone; service_role only | done | — | run the console_import_write block of `2026_12_17_ops15d2_import_write_correct.sql` |
| II2 | ✅ DEPLOYED 12/17 on the operator's yes: `console-pro` v6, verify_jwt on, signed-out `import_write` / `switches` = 401 | done | — | redeploy from `0fa2910` |
| II3 | ✅ PUBLISHED 12/17 06:10 UTC: `console-deploy` run 49989613650 from `2f2c205`, green; live: noindex, live build, IMPORT tab carries the four-figure result + "Nothing new" line, the correction text gone. **IMPORT-INC-1 COMPLETE** (import write switch stays OFF until the operator turns it on) | done | — | re-run from `0fa2910` |
| PY1 | ✅ PUBLISHED 12/17 06:32 UTC: `member-deploy` run 49992794484 from `712dbcf`, green; host check passed (noindex, signed-out); live script carries the PAY-2 words, old Facebook button words gone | done | — | re-run from `4b5964f` |
| PY2 | ✅ PUBLISHED 12/17 06:35 UTC: `site-deploy` run 49993269019 from `5a9ce45`, green; live /pro/: card button + card line + roster line; home plan card: card button + card line; no crypto, no "Opening soon", old words gone. **PAY-2 COMPLETE** | done | — | re-run from `4b5964f` |
| SC1 | ✅ PUBLISHED 12/17 06:54 UTC: `member-deploy` run 49995952165 from `fc28cbe`, green; host check passed; live tap page: "Tap to sign in" shown, address cleared to `/auth-callback`, 0 sign-in service calls on open (scanner-style, made-up code, no tap) | done | — | re-run from `5a9ce45` |
| SC2 | ✅ PUBLISHED 12/17 06:57 UTC: `console-deploy` run 49996335442 from `a0227e5`, green; live: noindex, live build, tap page in the script | done | — | re-run from `5a9ce45` |
| SC3 | ✅ PASTED by the operator 12/17 ~06:57 UTC, after SC1 and SC2: "Confirm signup" and "Magic link" both equal `docs/signin_email_template.html` (checked live, word for word; no ConfirmationURL left). Operator: "signins work". **SCANNER FIX 8c COMPLETE** | done | — | paste `docs/signin_email_template_v1.html` back into both |
| SE1 | Accepted by Ledger 12/17. Now step N1 of tonight's sitting | — | — | — |
| SE2 | ✅ APPLIED 12/17 07:23 UTC on the operator's yes (history 20261217072330): `page_only_results` + `site_public_page_only_results`; MD in histories 0; no other reader; RLS on; anon/authenticated no read; site_build reads the view; 0 rows | done | — | drop the view and table (file's rollback block) |
| SE3 | SEO-1 Maryland: store Maryland rows with `npm run import:results` (a paste that includes the Maryland blocks) or the console IMPORT tab once its write switch is on. NOT the Admin wizard: live admin-ops is v17 (July) without the page-only write; its redeploy is in the held deploy sitting. Then site-deploy | operator | `/maryland/` live | — |
| PW9 | After the window closes: `site-deploy` and `join-deploy` once more (an import publish also does it for the site) | operator, browser | doors back to today's words | none needed |

Not in this batch (each waits for its own word, none needed for 12/18): `2026_12_16_p4_member_events.sql` (now also allows the `home`, `howto` and `played` origins; until it is applied those taps are not counted, nothing breaks; the console's labels for them ride the next `console-deploy`, whenever that is); `2026_12_16_md_page_01_page_only_results.sql` (Maryland page); grading June 19 Evening; the deploy sitting (`admin-ops` + caller checks, with the Admin app change kept uncommitted until then) and stage 2b, both after launch.

Skipped for want of a live change (each needs the operator's word; none needed for 12/18): ticker line 7 "members joined today" (a new server count); the ticker's live dot (the import time on a member read). Operator's hand, no deploy: sign in Free and Pro on the test address so the WEB-2 section 5 pictures can be retaken on live rows (kept in docs/private only).

## 1. Audit entries, last 7 days, newest first

One line each, with the line number in `MASTER_AUDIT.md`. Rules are in full in section 2. A heading may be older than the entry's last note: "BUILT, NOT DEPLOYED" was true when it was written.

<!-- AUTO audit -->
- 2026-12-16 · line 222 · (in STAT-01) R-C and the canonical line AMENDED 2026-12-16 (operator: "yes, push the fix and build it with your wording changes"):
- 2026-12-16 · line 303 · PHONE-R1 — one Results and one Track record for both apps (operator, 2026-12-16) — BUILT, NOT RELEASED
- 2026-12-16 · line 313 · PART 1 OWED ITEMS (Ledger 12/16 9:53 AM) — CLOSED EXCEPT TWO PICTURES (2026-12-16)
- 2026-12-16 · line 322 · WELCOME-2 — THE VISITOR PAGE (Ledger 12/16 3:35 PM ET; operator 12/16: "approve welcome 2 now") — ON main, live at the next site publish (2026-12-16)
- 2026-12-16 · line 333 · SITE-FIX-1 — RESULTS TABLE, BOTTOM BAR, JOIN PAGE AFTER SIGN-UP (Ledger 12/16 2:57 PM ET) — LIVE 4:14 PM ET (2026-12-16)
- 2026-12-16 · line 344 · LAUNCH-1 SECTION 7 — HOW TO PLAY (member app only) — ON main (2026-12-16), not published
- 2026-12-16 · line 369 · WEB-2 SECTION 4 PLAN — THE PLAYED LOG (Ledger 1:36 PM; 6:29 PM: plan only) — plan on main (2026-12-16), nothing built
- 2026-12-16 · line 374 · WEB-2 SECTION 5 — EVERY TAB AND SHEET, 390, FREE AND PRO (Ledger WEB-2 1:36 PM) — ON main (2026-12-16)
- 2026-12-16 · line 380 · WEB-2 SECTION 2 REVIEW FIXES (Ledger review 12/16 5:52 PM, channel) — ON main (2026-12-16), not published
- 2026-12-16 · line 387 · WEB-2 SECTION 3 — THE HOME TICKER (Ledger 12/16 1:44 PM, replaced section; operator's word 1:40 PM) — ON main (2026-12-16), not published
- 2026-12-16 · line 398 · WEB-2 SECTION 2 — HOME IN LEDGER'S ORDER (Ledger order 12/16 1:36 PM) — ON main (2026-12-16), not published
- 2026-12-16 · line 408 · WEB-2 SECTION 1 — RESULTS: ONE FILTER LINE, TABLE ON THE FIRST SCREEN, VIDEO BELOW, ACCOUNTS IN MORE (Ledger order 12/16 1:36 PM) — ON main (2026-12-16), not published
- 2026-12-16 · line 418 · WELCOME-2 HEADLINE FIX (Ledger 12/16 4:52 PM, ruling 1) — ON main (2026-12-16)
- 2026-12-16 · line 424 · SITE-STRAIGHT-NOW — A STRAIGHT MATCH SHOWS ON THE SITE AS SOON AS ITS DRAW IS GRADED (operator 2026-12-16 ~4:40 PM ET, over the MKT-111 hard gate) — ON main (2026-12-16)
- 2026-12-16 · line 432 · TRIPLE-PAST — THE TRIPLE MARK AFTER THE DAY IS OVER (Ledger 12/16 9:57 AM, section 4; queue item 3) — BUILT, live at the next web app publish (2026-12-16)
- 2026-12-16 · line 441 · SPEED-01 — WEB APP SPEED, STEPS A, C, D (Ledger go 12/16 3:35 PM ET) — BUILT, live at the next web app publish; B held until after 12/18 (2026-12-16)
- 2026-12-16 · line 452 · OPS-18 — THE OPERATOR DOOR (step 4.3; Ledger 12/16 9:53 AM, Part 2 item 2; operator asked for it 12/16) — LIVE 4:14 PM ET (2026-12-16)
- 2026-12-16 · line 459 · DOMAIN-01 — THE REAL DOMAIN (operator's word 12/16, Ledger 1:50 PM ET) — ALL THREE ADDRESSES LIVE (2026-12-16)
- 2026-12-16 · line 474 · OPS-15 A — OPERATOR INVENTORY AND PROOF (2026-12-16) — REPORT, NOTHING CHANGED
- 2026-12-16 · line 480 · LAUNCH-1 sections 5 and 6 — THE FACEBOOK DOOR AND THE PRO ROSTER (2026-12-16) — BUILT, NOT DEPLOYED, NOT APPLIED
- 2026-12-16 · line 487 · M5-R2 + LAUNCH-1 section 4 — match colours, the graded board, and Slates after midnight (2026-12-16) — BUILT, NOT DEPLOYED
- 2026-12-16 · line 501 · LAUNCH-1 section 3 — WELCOME RESET AND THE WAY BACK — BUILT, not deployed. 3c is a plan.
- 2026-12-16 · line 682 · OPS-16 — THE DIGEST LEDGER READS (Ledger 2026-12-16 11:00 AM ET, standing) — BUILT
- 2026-12-16 · line 685 · OPS-17 — FREEZE, RECONCILE AND ERROR CHECK (Ledger 2026-12-16 11:08 AM ET, pasted by the operator) — STEPS 1 AND 2 DONE
- 2026-12-16 · line 7865 · LATE BOARDS — 1b BUILT AND MIGRATION APPLIED 2026-12-16 on the operator's yes
- 2026-12-16 · line 7866 · LATE BOARDS — WORDING, OPERATOR 2026-12-16 (over Ledger 1b): "i dont want any set after draw wording on the webapp".
- 2026-12-16 · line 7869 · LATE BOARDS — GRADING PAGE FAULT 2026-12-16 (mine).
- 2026-12-16 · line 7870 · LATE BOARDS — FINAL RULE BUILT 2026-12-16
- 2026-12-16 · line 7877 · LATE BOARDS — 1c COUNTS 2026-12-16 (Ledger amendment 8:39 AM ET; read-only, 1b NOT BUILT).
- 2026-12-15 · line 254 · OPS-10 — LEDGER CHANNEL: GITHUB ISSUES (operator's idea, Ledger 2026-12-15 2:21 PM ET) · ✅ READY
- 2026-12-15 · line 258 · M5-REVIEW — WEB APP REVIEW (Ledger work order 2026-12-15 3:40 PM, part A) · 🟡 A1–A3 REPORTED · A4 fixes started on what is ruled
- 2026-12-15 · line 270 · M5-P0 — WEB APP SPEED AND THE STRAY OPERATOR FILE (Ledger work order 2026-12-15 4:26 PM, P0) — BUILT, NOT DEPLOYED
- 2026-12-15 · line 278 · M5-P1 / M5-P2 — WEB APP DEFECTS, THE ONE PRO SHEET AND THE COVERED STATES (Ledger 2026-12-15 4:26 PM; P0 rulings 4:49 PM) — BUILT, NOT DEPLOYED
- 2026-12-15 · line 289 · M5-P3 — WEB APP BRAND (Ledger 2026-12-15 4:26 PM, items 3.1–3.9) — BUILT, NOT DEPLOYED
- 2026-12-15 · line 509 · LAUNCH-1 sections 0 and 2 — THE COUNT RULE, AND LIVING INSIDE 300 EMAILS A DAY — BUILT, not deployed; one draft migration, not applied.
- 2026-12-15 · line 518 · LAUNCH-1 section 1 — SITE PUBLISH RUN 44 FAILED (Ledger 2026-12-15 11:57 PM) — FIXED in the repo, needs a re-run by the operator.
- 2026-12-15 · line 523 · Q8 — P6, 1280 AND WIDER (Ledger 2026-12-15 4:26 PM) — BUILT from 1024 px up, not deployed. Phones unchanged.
- 2026-12-15 · line 528 · Q8 — P4 MEASURE AND P5 FIRST VISIT (Ledger 2026-12-15 4:26 PM and 8:57 PM) — BUILT, migration NOT applied, not deployed.
- 2026-12-15 · line 534 · LEDGER RULINGS 12/15 9:36 PM — SMALL CHANGES — BUILT, files only, not deployed.
- 2026-12-15 · line 541 · MKT-110 PART B, PROJECT FILES — THE JOIN HOST (Ledger 2026-12-15 8:57 PM, Q6) — FILES ONLY, never run.
- 2026-12-15 · line 546 · OPS-13b / 13c — OPERATOR CONSOLE: MEMBERS, LIST, LOG, PAYMENTS (Ledger 2026-12-15 8:57 PM, Q5) — FILES ONLY on sample data. Nothing applied or deployed.
- 2026-12-15 · line 555 · MKT-114 — VIDEO AND SOCIAL HANDLES (Ledger 2026-12-15 8:06 PM, section 3; Q4 of the 8:57 PM order) — BUILT on the site and the web app, not deployed.
- 2026-12-15 · line 564 · MKT-113c — DRAW TIMES (Ledger 2026-12-15 8:06 PM, section 2; Q3 of the 8:57 PM order) — BUILT on the site and the web app, not deployed.
- 2026-12-15 · line 571 · OPS-14 — SIGN-IN MAIL STOPGAP (Ledger 2026-12-15 8:57 PM, section 3) — FILES ONLY. The operator sets the key and the Supabase mail settings.
- 2026-12-15 · line 580 · MD-PAGE-01 — MARYLAND AS A PAGE-ONLY STATE (Ledger 2026-12-15 7:39 PM, part D; resumed under the 8:57 PM order) — BUILT AS FILES. MIGRATION NOT APPLIED, NOTHING DEPLOYED.
- 2026-12-15 · line 590 · MKT-113b — rulings on the 7:30 PM SEO report (Ledger 2026-12-15 8:06 PM, section 1). BUILT on the site, not deployed.
- 2026-12-15 · line 596 · M5-R — WEB APP RESULTS TAB (Ledger 2026-12-15 7:39 PM, part C) — BUILT, NOT DEPLOYED
- 2026-12-15 · line 605 · MKT-113 — SEO order (Ledger 2026-12-15 7:14 PM) and state-page rulings B1–B3 (7:39 PM). BUILT on the site, not deployed, noindex stays.
- 2026-12-15 · line 615 · MKT-112b — draw names for the seven unread streams (Ledger 2026-12-15 7:06 PM). BUILT, not deployed.
- 2026-12-15 · line 625 · MKT-112 — state pages keyed to how each state searches (Ledger work order 2026-12-15 5:12 PM). BUILT, not deployed.
- 2026-12-15 · line 634 · OPS-13 — operator console, PRO tab: BUILT AS FILES ON SAMPLE DATA (2026-12-15 evening). Nothing applied, deployed or published.
- 2026-12-15 · line 644 · LIVE ACTIONS 2026-12-15 ~5:48 PM ET — on the operator's word in the session ("mark web_leads as applied…, apply the OPS-12 migration with the operator's account as operator, and redeploy...
- 2026-12-15 · line 653 · OPS-01 CHECK — scheduled jobs on the live project (Ledger 2026-12-15 5:31 PM, read-only)
- 2026-12-15 · line 658 · OPS-09 follow-up — "START FULL RUN" BUTTON, state on 2026-12-15 (operator asked to wire it properly)
- 2026-12-15 · line 662 · OPS-12 — OPERATOR FREE / PRO SWITCH (Ledger work order 2026-12-15 3:40 PM, part B) · 🟡 BUILT, NOT APPLIED — one migration and the operator's own account id wait on his yes
- 2026-12-15 · line 698 · OPS-11 — WHO RULES WHAT (operator, by Ledger's paste 2026-12-15 3:41 PM ET) · ✅ RECORDED, STANDING
- 2026-12-15 · line 702 · MKT-111 — LANDING PAGES V3: ONE NUMBER OPEN, EMAIL OPENS SIX (Ledger work order 2026-12-15 2:18 PM ET) · 🟡 STEP 1 BUILT (local, sample rows) — NOTHING DEPLOYED, APPLIED OR PUBLISHED; the...
- 2026-12-15 · line 818 · MKT-110 — SIGN-UP EMAIL WITH THE ALL-DAY BOARD PICTURE (operator, 2026-12-15) · 🟡 EMAIL BUILT, NOT SENT, NO SEND WIRED
- 2026-12-15 · line 864 · PARKED 2026-12-15 (Ledger, operator's word) — CLAUDE CODE HOOKS, SAVED PROCEDURES AND HELPER AGENTS (.claude/ folder) · ⏸ PARKED, NOTHING BUILT
- 2026-12-15 · line 869 · MKT-109 — EMAIL BOX ON THE PUBLIC SITE, THE JOIN PAGE, ONE LEAD LIST (Ledger order, operator rulings 2026-12-15; replaces Ledger's earlier email-box and join-page message) · 🟡 IN BUILD ·...
- 2026-12-15 · line 1316 · BUG-190 — Member web: the screen after a sign-in link crashed ("Cannot destructure property 'scope' of useScope() as it is undefined") — FIXED locally 2026-12-15, needs the operator's mem...
- 2026-12-14 · line 905 · (in MKT-108) MKT-108 Ledger item E, 2026-12-14:
- 2026-12-14 · line 906 · (in MKT-108) WEB-LOAD-01 (found 2026-12-14, OPEN, not fixed):
- 2026-12-14 · line 907 · (in MKT-108) TWO DOORS BUILT ON THE STATIC SITE 2026-12-14 (MKT-108 copy 6.1 / 6.2), NOT UPLOADED.
- 2026-12-14 · line 908 · (in MKT-108) MKT-107 stamp view APPLIED 2026-12-14 (operator: "yes apply the stamp migration").
- 2026-12-14 · line 909 · (in MKT-108) SITE BUILD 2026-12-14 03:38Z (operator-ordered), run 49206541137, commit 9599484 (site files only).
- 2026-12-14 · line 911 · (in MKT-108) (3) "What members got yesterday" BUILT on /pro/ 2026-12-14; COMMITTED 80b4b27, UPLOADED 03:53Z (run 49208254108, 59 tests, lint clean); live on the...
- 2026-12-14 · line 939 · (in MKT-107) M1 steps 3–5 BUILT 2026-12-14 (commit 2b85585 + this one). FIRST UPLOAD NOT DONE: the codespace token cannot start a workflow (GitHub 403), so the...
- 2026-12-14 · line 940 · (in MKT-107) FIRST UPLOAD DONE 2026-12-14 00:39 UTC (operator ran site-deploy run #1): https://hitmasterzk.pages.dev — 9 pages, HTTP 200, X-Robots-Tag: noindex...
- 2026-12-14 · line 941 · (in MKT-107) MIGRATION APPLIED 2026-12-14 on the operator's yes
- 2026-12-14 · line 943 · (in MKT-107) HOOKS BUILT 2026-12-14 (commit 13feaee), ALL INERT UNTIL REEL_GH_TOKEN IS SET:
- 2026-12-14 · line 945 · (in MKT-107) DESIGN + COPY v2 BUILT 2026-12-14 (not uploaded yet — next site-deploy run carries it).
- 2026-12-14 · line 7883 · LATE BOARDS — B5 REPORT 2026-12-14 (Ledger ruling B; read-only, RULE NOT APPLIED YET).
- 2026-12-14 · line 8259 · (in BRAND-11) Added 2026-12-14 (Ledger):
- 2026-12-13 · line 889 · MKT-108 — SITE ACCOUNTS, TWO DOORS, PRO BY CRYPTO PASS (Ledger work order 2026-12-13; parent MKT-107) · 🟡 PHASE 0 REPORTED 2026-12-13 · NOTHING BUILT · no migration, no signup, no server...
- 2026-12-13 · line 914 · MKT-107-R1 — SUPERSEDING ENTRY, 2026-12-13 (Ledger ruling): hitmasterzk.com IS THE SEARCH SITE · MKT-81's tier-1 law no longer governs that host · THE ONE-WAY VALVE replaces it
- 2026-12-13 · line 926 · MKT-107 — hitmasterzk.com: THE SEARCH SITE (Ledger work order v2, 2026-12-13) · 🟡 PHASE 0 REPORTED 2026-12-13 · NOTHING BUILT · no migration, no DNS change · 11 rulings + 7 operator answ...
- 2026-12-13 · line 981 · MKT-99 — ROSTER RECONCILE + PER-SUBSCRIBER PRICE (PRO_GROWTH E6 + Ledger ruling 3 on MKT-95; operator "start mkt-96 and mkt-99 now" 2026-12-13, built out of order ahead of MKT-97) · 🟡 BU...
- 2026-12-13 · line 995 · MKT-96 — POSTING ALERT (10:00 AM ET since 2026-12-17; was 9:15) (Ledger ruling R10; operator "start mkt-96 and mkt-99 now" 2026-12-13, ahead of the run summary) · 🟡 BUILT 2026-12-13, NOT EYEBALLED ON A DEVICE
- 2026-12-13 · line 1002 · ENH-FUNNEL-05 — All seven Meta export formats ingest; 10/14→12/12 series loaded; roster reconciled to Meta ✅ 2026-12-13
- 2026-12-13 · line 1011 · BUG-190 — Sub Import rejected Meta's official subscriber CSV (Email address,First subscribed,Subscriber name) ✅ FIXED 2026-12-13
- 2026-12-13 · line 1054 · (in MKT-95) Follow-up 2026-12-13 (Ledger ruling: 12/12 evening_free already posted, no re-assembly — closed; pull price-stating ad clips from rotation):
- 2026-12-13 · line 1055 · (in MKT-95) Ledger rulings 2, 3, 5, 6 (2026-12-13; ruling 1 closed, ruling 4 closed — no clip states a price):
- 2026-12-13 · line 7773 · SEC-07 — security entry, read it in the audit
- 2026-12-13 · line 8255 · BRAND-11 — Native in-app paywall and tier copy is wrong (filed 2026-12-13 from MKT-108 Phase 0, Ledger ruling D7) · 🟡 OPEN · not started
- 2026-12-12 · line 952 · MKT-106 — BUFFER FREE PLAN: POSTING SCHEDULE v2 + CAPTIONS-SHEET BUFFER BLOCK + ADMIN CHIPS/COPY (Ledger work order 2026-12-12; id = next free after the reserved 96–105) · 🟡 BUILT · shee...
- 2026-12-12 · line 962 · ENH-FUNNEL-06 — FUNNEL INTELLIGENCE REBUILD: tabs, date range, period comparison, funnel stages, trend explorer, billing ledger, cohorts, freshness, export (operator order 2026-12-12 late...
- 2026-12-12 · line 971 · MKT-97 — MINIMUM-DAY BUTTON (rulings R12 / R27; operator "start mkt-97 now" 2026-12-12 evening ET) · 🟡 BUILT · command verified on live data · the Admin BUTTON is OFF until reel-run is r...
- 2026-12-12 · line 1015 · MKT-95 — PRO PRICE $4.99 + OFFICIAL SUBSCRIBE LINK (Ledger urgent work order 2026-12-12, operator rulings A1/A2) · ✅ SHIPPED 2026-12-12 · next build = MKT-96 (alert)
- 2026-12-12 · line 1063 · MKT-94 — RUN HARDENING + QUICK FIXES (Ledger rulings 2026-12-12, first build of the MKT-93 order) · 🟡 BUILT 2026-12-12, PARTLY VERIFIED · H6 NOT BUILT · O4 rows APPLIED 2026-12-12 10:39...
- 2026-12-12 · line 1099 · MKT-93 — Ledger work order 2026-12-12 "FB PERFORMANCE + PRO RETENTION + ZERO-DAY PREVENTION" · 📐 PHASE 0 REPORTED 2026-12-12 · NOTHING BUILT · rulings owed by Ledger · next MKT ID 94
- 2026-12-12 · line 1110 · BRAND-09 — OPERATOR POLICY RULING 2026-12-12: THE PUBLIC PAGE CARRIES PRO + FREE REELS, DIGITS VISIBLE (relayed by Ledger's work order of 12/12, "deliberate and final") · 📝 DOCUMENTED ON...
<!-- /AUTO audit -->

## 2. Standing rules in force

**STAT-01 (closed 2026-09-21: null).** The engine does not beat chance. Nothing may say or imply that it does.

- **R-A.** No aggregate match count is ever a hook, headline, eyebrow or selling line. A count may appear inside a record as what happened, never as what it proves.
- **R-B.** No copy states or implies the signals are likelier than other combinations to draw. Banned: edge, advantage, odds, favored, due, overdue, pressure, hot, cold, trend; also streak, in a row, this month, so far.
- **R-C.** The claims that stand: posted before the draw; graded the same day; 42 states and provinces; every match and every miss on the record; same six for everyone. **Amended by the operator 2026-12-16:** "posted before the draw" is said of today's board, or of a past board that was on time. Never of the record or its totals.
- **Canonical line, as amended 2026-12-16:** "Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record."

**OPS-01 (operator, 2026-06-11).** No background job runs on a schedule. The Daily Workflow click is the only trigger for rebuilds, grading, boards and the daily report. One exception (MKT-93 O1): scheduled posting inside a third-party publishing service. Live check 2026-12-15: 0 scheduled jobs.

**The cardinal rule.** No rule of this name is in the audit, `CLAUDE.md` or the handoff. Ledger: please say which rule is meant, and it goes here with its id.

**Engine gate v2 (`CLAUDE.md`; rationale ENG-TOP30-01; in force 2026-08-02).** Covers the engine files, the board functions and engine rows in `app_config`.

1. Check the live settings against the newest parity preset first.
2. A claim that a signal gains or costs matches needs proof over all 220 sets before any backtest.
3. Backtest 30 and 60 days, ending on the last complete draw day. Record board rate and pick rate, per board and overall.
4. Ship only if both rates are at least the baseline in both windows and the gain is above noise (about 3.3 points on boards, 1.7 on picks). A refuted idea is recorded and not proposed again.
5. The operator may override, with a reason, a written way back and a review date. Config changes get a CONFIG id.

**The one-way valve (MKT-107-R1; changed 2026-12-15 in MKT-109).** No Meta or YouTube surface links to or names hitmasterzk.com or the member app. Single exception: `join.hitmasterzk.com`, once the operator turns on `JOIN_LINK_LIVE` (off). The join page never links to the main site or the member app.

**Late boards (entry "LATE BOARDS — FINAL RULE BUILT 2026-12-16"; Ledger 10:35 AM, operator's yes).**

1. Every graded board counts in every total, late or not. The one exception is a board that could have been built with its own draw's result: unmarked and uncounted everywhere. Today that is the three boards of June 15, 2026.
2. No member or public screen, reel or email says a board was late or when a late board was set. The on-time and late split is for the operator's console only.
3. **On time, the operator's definition (ONTIME-1, 2026-12-17):** a board is on time for a draw when it was visible in the app, to the members entitled to it, before that draw closed. Judged draw by draw. Facebook posting or hand-off time never counts; the 10:00 AM alerts are a reminder only. One database function decides, `board_after_draw`: the board's stored time against each draw's bet cutoff. Pro sees a board the moment it is stored. No dividing line at 12/17: no past board changes.
4. "As Pro saw it", and any line saying what stood before a draw, uses on-time boards only. The nearest earlier on-time day stands in, under its date.
5. How we grade says: "Some past boards were completed after their draws. They are graded the same way and count in the totals."
6. The web app carries no "set after the draw" wording (operator, 2026-12-16).
7. **Free's gates (ONTIME-1):** Free's All-Day gate is 8:45 AM ET, before the earliest cutoff on file (9:48 AM). Free sees Midday and Evening after their draws by design (4:30 PM, and 8:30 AM the next day); for those two, "entitled before the draw" means Pro.
8. **No fixed clock time of a board already posted (ONTIME-1):** "Posted to Pro before the draws.", never "8:30 AM", and only of a board on time for every draw. A plain schedule line ("boards post each morning around 8:30 AM ET") may stay.

State: live since the operator's publishes of 2026-12-16 11:30 AM ET; migration applied the same day.

**Board freeze (ENG-BOARD-FREEZE-01, 2026-09-21).** A board made after the cutoff never replaces the one that was up before it. No board is regenerated unless the operator asks.

**BRAND-09 (operator, 2026-12-12; amended the same day).** Pro and Free reels may show digits on the Facebook Page, Instagram and cross-posts. YouTube gets covered cuts only. The Two-Question filter stays for YouTube and X. Unchanged everywhere: R-A, R-B, no Pro subscriber counts, no "official" for draw results, 42 as the honest count, never post a verify reel with no match.

**WTP-RULE-1 (operator, 2026-12-17, standing).** "The 'where to play' benefit is never promoted publicly. It only appears within the end-funnel call to action for Free members." Never on the site, the join page, a caption, a card, a brief, a share picture or an email. "How to play in every state" may be named. Lint `no-where-to-play-public`.

**HELPLINE-1 (2026-12-17).** The helpline is 1-800-MY-RESET (1-800-697-3738), from one constant. The old number is refused by the public lints.

**Site words (MKT-107 R5, MKT-108 R-4).** The site and the web-only pages may say lottery, numbers, play, results and each state's game name. Still banned there: win and winner promises, guaranteed, system, secret, formula, prediction, every R-B word, and a match count as a headline. Member app screens keep the app's voice.

**Public receipts floor (MKT-91, operator, 2026-10-19).** The two public reels are built only when 3 or more of yesterday's 6 All-Day signals matched.

**Triple board signal (MKT-87, operator, 2026-10-16).** One exact order, identical on all three of the day's boards. Not a claim about accuracy.

**Who rules what (OPS-11, 2026-12-15).** Ledger rules on design, copy, screen content, priorities and scope. The operator's own word in the session is needed for every deploy, migration, publish, key or secret, anything in AWS, the real domain, any send, any spend, the engine gate, the four waiting deploys and stage 2b. A Ledger ruling is never that word.

**The channel (OPS-10, 2026-12-15).** An issue is never the operator's yes. The repo is public. If Ledger and the operator disagree, the operator wins.

**Credentials (Ledger, 2026-12-15; in `CLAUDE.md`, no audit id).** A refused login is a stop. No other stored key is tried. Only the operator makes or changes a key or secret.

**Also standing:** no push before the full suite is green (MKT-109 and the 12/16 9:53 AM order). ZK30 is left alone until ZK6 is verified.

## 3. Reel system handoff: current changelog

The handoff is `assets/marketing/Reel_System_Handoff.txt`. Its newest three versions:

<!-- AUTO reel -->
```text
v7.90 (2026-12-16, late morning Eastern) — CAPTION CHANGE: THE 30-DAY RECORD FAMILY.
  "Posted before the draw" is off every record_public caption and title (operator, 12/16): some past boards were
  completed after their draws, and all graded boards now count. Do not put it back on any line about the record or a
  total. It stays on today's board, and on yesterday's when that board was on time. Counts: every graded board, except
  the three of June 15. Never say in a caption that a board was late or when it was set.

v7.89 (2026-12-16, morning Eastern) — PUBLIC ALL-DAY CUT NOW HIDES CANADIAN PROVINCE CODES TOO. NO CAPTION CHANGE.
  ON, QC, the other provinces and W.Canada are hidden like US state codes, and the render stops if one shows.
  The 12/16 allday_public was made before this and still shows QC and ON; not rebuilt (operator).

v7.88 (2026-12-16, about 3 AM Eastern) — VERIFY REEL FILMS THE NEW RECORD SCREEN; TWO THINGS BUILT AND OFF. NO CAPTION CHANGE.
  1. Verify: the Track record is now the web app's screen: number tiles, gold STRAIGHT MATCH with a star, green BOX MATCH.
     "BOX" in the figures reads "ANY ORDER". Public cut: every tile masked. The same-day midday cut is not test-run yet.
  2. OFF: --surface=web films the web app's Slates grid and number pages for the board reels. Daily run unchanged
     until the operator has seen the sample and says so.
  3. OFF: "WEB APP OPEN" line (first 3 seconds) and three end-card lines, one switch (FB_SITE_LINK_LIVE), the operator's, 12/18.
     Do not type the address into any caption: the caption lint still blocks it.
```
<!-- /AUTO reel -->

## 4. The one approval list

Everything here waits on the operator. "12/18" marks what the launch needs.

| # | Item | Whose hand | 12/18 |
|---|---|---|---|
| 1 | Done 12/16: the site, the web app and the join page are on the real domain. Left: `www` forwards to the site (Ledger, go given). | Ledger | no |
| 2 | Done 12/16: Pro roster migration applied, check passed. | done | done |
| 3 | Done 12/16: `pro-claim` and `console-pro` deployed. | done | done |
| 4 | Done 12/16: sign-in return line and site address. | done | done |
| 5 | Apply `2026_12_16_operator_door.sql`, its check, and store the console's address; then publish the web app. | his yes, then Claude Code; publish is his | needed |
| 6 | Upload the Facebook export in the console, ROSTER tab. | him | needed |
| 7 | Turn on the Facebook lines and the join link, before the 12/18 morning reel run. Yes in principle 12/16; off until he says so on the evening of 12/17. | his word | needed |
| 8 | The deploy sitting: `admin-ops` and the caller checks, with the Admin app change in the same sitting. | his yes, then Claude Code | no: after launch (Ledger 12/16 1:44 PM) |
| 9 | Apply `2026_12_16_p4_member_events.sql` (tap counter and funnel), then its check file. | his yes, then Claude Code | no |
| 10 | Apply `2026_12_16_md_page_01_page_only_results.sql` (Maryland page). | his yes, then Claude Code | no |
| 11 | Grade the on-time board of June 19 Evening. | his yes, then Claude Code | no |
| 12 | OPS-15 D1 proof: save three days' result pastes (as pasted into the Admin import) to files; Claude Code runs `npm run import:proof -- <file> --date=… --session=…` on each (read only; counts and a hash only). Three MATCHes unlock the D2 write switch check. | him (the pastes), then Claude Code | no |

Held until after launch: stage 2b (the reel tools and one Admin check must change first, `docs/operator_inventory.md`) and anything for payments.

## 5. Conflicts between orders since 12/15 and the audit

The audit wins until the operator says otherwise.

| # | The order | The audit | Today |
|---|---|---|---|
| 1 | LAUNCH-1 section 5: HITMASTERZK.COM on reels, in the first 3 seconds and on the end card | The valve: no Meta or YouTube surface names the site | Built, off. The operator said yes 12/16; on at his word the evening of 12/17 |
| 2 | 12/16 10:35 AM: count late boards and do not say so | R-C: "graded the same day" and "posted before the draw" | The second is settled by the operator. **"Graded the same day" is also untrue of boards completed days later: needs a ruling** |
| 3 | 12/16 9:53 AM, Part 3 C: link switches become server settings | The valve entry keeps `JOIN_LINK_LIVE` in code, where the caption lint and repo scan read it | Not built. The scans cannot read a server setting; a plan comes before any move |
| 4 | 12/16 9:53 AM, Part 1 item 9: a roster email gets Pro on sign-in | MKT-108 M3, live: the member taps a button. A roster email is then granted at once; any other waits for Admin | Not built. The only difference is the tap |
| 5 | 12/16 9:53 AM, Part 3 D2: results import in the console | IMPORT-REHAB-01: one write path for every import | Not built. No conflict if the console uses that same path |

Settled, for the record: item 1b of 12/16 1:58 AM and 8:39 AM (late boards in no total) is replaced by the 10:35 AM ruling. The record block line is settled by the 11:08 AM wording.

Two ids were used twice in the audit: OPS-10 (the channel, and the 12/08 no-run day) and BUG-190 (subscriber import, and the sign-in crash). They are not renumbered here.
