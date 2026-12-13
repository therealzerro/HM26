# MKT-93 — Phase 0 report: FB performance, Pro retention, zero-day prevention

**For:** Ledger (content agent) · **From:** Claude Code · **Date:** 2026-12-12 (Sat) · **Work order:** Ledger 12/12, with Item 8 added the same day
**Status:** Phase 0, report only. Nothing was built. The only writes are the Item 0 documentation: MASTER_AUDIT `BRAND-09` (the ruling) and `MKT-93` (this order), plus the handoff changelog line (v7.40).

**Sources.** Live database, read-only, 12/12: `marketing_reels` (1,163 rows, one per reel date and kind), `social_posts` (832 rows, the in-app hand-off log), `pro_subscribers`, `pro_onboarding_touches`, `fb_page_daily`, `fb_group_daily`, `fb_earnings_daily`, `subscriber_import_history`, `app_config`. Code and docs at HEAD `cbcfc7c`. Git history is shallow and starts 11/07, so nothing before that date can be diffed; older history comes from MASTER_AUDIT and the handoff.

**Three terms used throughout.**
- **Export** = a row in `marketing_reels` (the reel was rendered and published to Admin → Reels). `created_at` is the export time.
- **Hand-off** = a row in `social_posts` with `kind='reel'` (the operator pressed the share button in Admin for a target: free group, pro group or cross-post). It records intent, not a confirmed Meta post.
- **Export day** = the day the reel was made. Verify and record reels carry the previous day's content date, so they are shifted by one day in every table here.

---

## 1. Summary

1. **Meta's 18 zero-reel days match our hand-off log exactly.** On 6 of them nothing was exported. On 11 the full set was exported and nothing was handed off. On 1 (11/02) only the Pro room was handed off. No other day since 10/22 has a hand-off gap.
2. **So two thirds of the zero days were "made, not posted".** Content existed at a median 06:26 AM ET on those days. 5 of the 11 were late runs (first export after 9:30 AM).
3. **Posting volume did fall around 10/22.** Hand-offs went from 6.5 a day (9/12–10/21) to 3.9 (10/22–11/30) to 2.8 (12/1–12/12).
4. **Public-labelled reels fell on their own, by rule.** The 10/19 receipts floor (MKT-91) skipped the public All-Day cut on 31 of 47 run days since 10/21. The track-record reel was held on 18 run days by the 30-of-30 gate. Public exports went from 2.38 a day to 1.33 to 0.92.
5. **The repo cannot see the Page.** No Page post of a reel is logged anywhere. Pro reels were handed off to the Pro group only (115 times, 10/15–12/12). The "Pro boards public before the draw" suspect cannot be confirmed or killed from here; what the exports show is that every Pro reel exists hours before its draws.
6. **Roster: the app says 45 active, Meta says 44.** The match is a coincidence. No Meta export of any kind has been imported since 10/15, so the app has seen none of the joins or cancels since then.
7. **PRO_GROWTH status:** E1–E3 are built. E3 has never been used (0 ticks). E2 only shows when Admin is open and leaves no log. E4–E6 are scoped, not built.
8. **Caption lint, 10/14–12/12, 461 stored captions: zero findings** on the rules that still stand.
9. **Funnel:** no endcard carries a link, the caption link is not tappable on most reel surfaces, and the Pro link in config points at a Facebook group URL, not the Page Subscribe flow.
10. **Search:** the public caption family is word-for-word the same in December as on 9/8 (two hashtags, same link line). Caption construction did not change; what changed is how often those reels were made and posted.
11. **One pipeline fault is worth fixing first:** a failure in the public (redacted) render stops the Pro and Free All-Day reels too, and then the rest of the run. That happened on 10/24.
12. **Item 8 (added 12/12):** Upload-Post does everything asked, at $24 a month. Buffer's free plan cannot put a first comment on a Reel and has no webhooks. Scheduled and fallback posting needs the operator to lift the no-scheduled-posts rule in his own words.
13. **Not determinable from the repo:** what was actually posted on the Page and when, 3-second retention by kind, the Pro lag of about three weeks, and Meta-side settings (Page button, linked group, entry questions).

---

## ITEM 0 — Policy update: the public Page carries Pro + Free reels

### 0.0 Documentation (done)

- `MASTER_AUDIT.md` → **BRAND-09**: the ruling, its date, what it supersedes for Page content (tier-1 redaction, the EXACT ORDER / ANY ORDER relabel, the tier-1 bans on digits, STRAIGHT/BOX MATCH, pricing and Pro wording), and what stands everywhere.
- `MASTER_AUDIT.md` → **MKT-93**: this order and its headline findings. Next MKT id is 94.
- `assets/marketing/Reel_System_Handoff.txt` → **v7.40** changelog line. It warns that the body below it still states the old law.
- No lint, export or caption code was changed.

### 0.a Inventory: what goes out, and when

**(1) Findings.** The repo cannot see Page posts. Posting is manual in Meta and nothing writes back. `social_posts` holds three Page rows, all from 7/9 and none of them a reel; every reel hand-off since 7/27 has one of three targets: free group, pro group, cross-post. The table below is therefore exports and in-app hand-offs, 10/15–12/12 (59 days).

| Kind | Exports | Export time ET (median, range) | Hand-offs | Target | Hand-off time ET (median, range) | Scope draw window |
|---|---|---|---|---|---|---|
| allday_pro | 53 | 06:34 (00:26–17:22) | 42 | pro group | 08:32 (05:21–11:41) | all draws that day |
| midday_pro | 53 | 06:50 (00:47–17:32) | 40 | pro group | 08:31 (05:22–10:55) | midday draws |
| evening_pro | 51 | 06:59 (00:56–17:42) | 33 | pro group | 08:31 (05:24–18:13) | evening draws |
| allday_free | 53 | 06:34 (00:26–17:22) | 33 | free group | 07:55 (05:23–10:16) | all draws that day |
| midday_free | 53 | 06:50 (00:47–17:32) | 28 | free group | 08:30 (05:23–17:55) | midday draws |
| evening_free | 51 | 06:59 (00:56–17:42) | 12 | free group | 07:58 (05:49–17:26) | evening draws |
| verify | 51 | 06:30 (00:13–17:00) | 39 | free group | 08:33 (05:22–10:55) | previous day, already drawn |
| verify_midday | 10 | 17:50 (16:32–19:43) | 11 | free group | 18:02 (16:37–20:03) | same-day midday, already drawn |
| allday_public | 22 | 06:25 (00:38–17:22) | 1 | cross-post | 16:22 | all draws (digits covered) |
| verify_public | 21 | 06:15 (00:23–17:00) | 1 | cross-post | 16:21 | previous day |
| record_public | 34 | 06:54 (00:59–18:31) | 9 | cross-post | 07:57 (07:18–09:59) | 30-day strip |

**(2) Evidence.** `marketing_reels` grouped by kind, `reel_date` 10/15–12/12; `social_posts` where `kind='reel'`, grouped by `image_meta->>'reel_kind'` and `target_name`, `created_at` ≥ 10/15 ET.

**(3) Not determinable.** Which of these reels were posted on the Page, at what time, and with what caption. Meta's per-post export (Item 7) is the only source.

### 0.b Pro boards before the draw

**(1) Findings.**
- **The app holds no draw clock for the 42 jurisdictions.** `histories` has `date_et` and `session` and no draw time. The only schedule in code is Texas (`lib/zk30/txDrawSchedule.ts:17`, approximate: 10:00, 12:27, 18:00, 22:12 ET). The posting schedule carries two deadlines only: midday free live "before ~12:30 PM ET" and the evening pair "before ~6:30 PM ET" (`constants/postingSchedule.ts`).
- So the three "complete" definitions in the order cannot be filled with real times from app data. I did not invent them.
- **What the exports do show.** All 157 Pro exports in the window were made on the board's own day. 151 were made before noon ET, the median near 06:45. Under any definition of "complete", an All-Day or Evening Pro reel posted the same morning is before its draws. For Midday, at most 2 exports (10/24 at 17:32, 11/03 after 15:22) could be after the last midday draw.
- **In the app's own log, no Pro reel was handed to a non-Pro target** in the window: 115 Pro hand-offs, all to the pro group.

**(2) Evidence.** Same queries as 0.a; `information_schema.columns` for `histories`; grep for draw schedules across `lib/`, `constants/`, `scripts/`.

**(3) Not determinable.** The count of Pro boards posted publicly before the draw. It needs Meta publish times (Item 7) and a draw clock (question R1).

**(4) Options.** (a) Ledger or the operator supplies three ET times and they go in one constants file. Effort S, no risk. (b) Build a 42-row schedule table by hand from the states' published times. Effort M; goes stale when a state moves a draw. (c) Skip the clock: treat a board as complete the next morning, when it is graded. Effort none; coarse for Midday.

**(5) Recommendation.** (a) for the lock in 0.c, with (c) as the rule for All-Day and Evening, since the latest evening draws run late at night ET and the graded board the next morning is the honest "after".

### 0.c "Pro after the draw" — design only

Pro's own posting does not change: the Pro room gets all three boards in the morning.

| Option | What the operator sees | Effort | Risk |
|---|---|---|---|
| **A. Reminder only** | On each Pro reel card in Admin → Reels, a line: "Public release after 4:30 PM" (midday) or "Public release tomorrow morning" (all-day, evening). The morning public slot shows the Free All-Day reel as "Post this to the Page now". | S | Relies on the operator reading it. |
| **B. Release button with a timer** | Each Pro card gets a second share button, "Share to Page", greyed out with a countdown until the scope's release time. The pro-group button is untouched. Hand-offs through it log `target_name='public page'`, which also gives us the Page record we lack today. | M | The timer is only as good as the three times in R1. A wrong time blocks a legitimate post, so it needs a "release anyway" long-press that logs an override. |
| **C. Separate after-draw cut** | The evening before, nothing. The next morning the verify reel already shows yesterday's Pro boards with results. The rule becomes "the public copy of a Pro board is the verify reel". No new button. | S | Midday and Evening Pro boards never appear on the Page ungraded. That may be exactly the point, or less than the operator wants. |

**(5) Recommendation.** B, because it both enforces the rule and creates the missing Page hand-off log. C costs nothing and can run from tomorrow as the interim rule.

### 0.d Law drift list

Every place that still enforces or states the old tier-1 rules on Page content. "Proposed" is a proposal for ruling, not a change made.

**Code that enforces**

| # | File | Rule today | Proposed new state |
|---|---|---|---|
| D1 | `lib/social/brandLint.ts:9-14, 36-61, 131-187` | Tier 1 and 3: full forbidden list, 3-digit numbers blocking, no pricing, no Pro wording, no state codes | Tier 1 for the **Facebook Page** uses the tier-2 list. Keep the universal block (R-A, R-B) at `:73-98`. Needs R2: do cross-posts (tier 3) and the other tier-1 platforms follow? |
| D2 | `scripts/reel-captions.ts:737-782, 784-868, 870-922` | Public caption families: "no digits, no state names, no match counts, no session words, no pricing, no Pro CTA" | Keep the families as they are (they are also the search captions, Item 6). Add nothing until R3. |
| D3 | `scripts/render-allday-body.ts:51-68, 153-187, 241`; `scripts/reel-redact.ts:26-37, 259-428`; `scripts/reel-relabel.ts:50-61, 354-398`; `package.json:40` | `--redact --relabel` render of allday_public; aborts if a 3-digit number survives | Either retire the redacted cut for Facebook, or keep it for YouTube only (R4). Whatever is ruled, move it out of the All-Day chain so its failure cannot stop Pro and Free (see 2.f iv). |
| D4 | `scripts/render-verification-reel.ts:167-170, 425-518`; `package.json:38` | verify_public sweep: STRAIGHT→EXACT ORDER, BOX→ANY ORDER, fail-closed | Same as D3. |
| D5 | `scripts/render-record-body.ts:162, 210-216, 300-304`; `scripts/render-public-hook.ts:153-167`; `scripts/render-reel-stamp.ts:87-98` | Tier-1 lint and 3-digit assert on record body, hook cards, stamp eyebrow | Follow D1. |
| D6 | `scripts/reel-provenance.ts:339-345`; `assemble-allday-reels.ts:188-198`; `assemble-verification-reel.ts:129`; `assemble-record-reel.ts:70` | Public assembly refuses a body without the public tag | Unchanged while public cuts exist. |
| D7 | `scripts/public-hook-config.ts:117-142`; `assemble-verification-reel.ts:99-126`; `assemble-allday-reels.ts:336-359` | **MKT-91 floor:** public cuts are built only on a 3-of-6 day | The floor was an operator rule about receipts, not tier-1 law. It is the main reason public exports fell. Needs R5. |
| D8 | `components/admin/ReelsView.tsx:80-120, 189-204, 292-305, 356-375, 614-633` | Non-public cuts "cannot clear Q1"; cross-post blocked without the Q1/Q2 ack; no "public page" target for reels | Add a Page target for Pro and Free cuts (this is 0.c option B). |
| D9 | `components/admin/PublishView.tsx:192-205, 532, 657-667, 1033, 1097-1127`; `supabase/functions/fb-publish/index.ts:24-30, 60-99, 194-196, 233-240` | Two-Question NO/NO required for Page and cross-post images; server-side tier-1 word list | Two-Question filter: R6. The edge function is the only automated Page poster and this order bars automation, so leave it. |
| D10 | `lib/social/captions.ts:9-10, 36-41`; `briefLint.ts:65-87`; `briefCopy.ts:67-69, 160-167`; `sessionLabels.ts:8-34`; `publishImages.ts:22-28` | Public brief: aggregate only, redacted images, Daytime/Nighttime labels | R7: does the ruling cover the brief images, or reels only? |
| D11 | `constants/socialPlatforms.ts:55-56, 114-205` | YouTube, TikTok, Reddit, X, Instagram are tier 1 with Two-Question | Not covered by a Facebook Page ruling. Leave. |
| D12 | `constants/reelKinds.ts:46-69`; `lib/social/captionAssembler.ts:75-76, 95, 132, 159-160`; `constants/captionBanks.v2.json:159, 186, 232, 260, 370, 387` and the `public` question variants | Caption v2: `_public` kinds are tier 1; tier-1 CTA bank is empty | v2 is not live (`live_kinds: []`). Rule with the v2 rollout, not now. |
| D13 | `scripts/check-reel-assets.ts:1130-1166, 1276, 1348-1410` | Public kinds need a Q1/Q2 gate record; tier-1 lint of public captions and hooks | Manual check only, not part of the daily run. Follow D1. |
| D14 | `scripts/render-captions-pdf.ts:202-212, 244-252` | Public brief caption at tier 1; public reels labelled "(cross-post)" | Add a Page line per reel once R2 is ruled. |

**Docs that state the old law**

| # | File | Proposed |
|---|---|---|
| D15 | Handoff body: lines 96, 392-399 (§F public capture), 583-588 (§I barred lanes), 755-763, 7112-7120 (§6 hard constraints: "Public page = brand-only; reels are GROUP content"), 8706-8740 | Rewrite §F, §I and §6 after the rulings. v7.40 already flags them stale. |
| D16 | `REEL_COMMANDS.txt:8-10, 57-75, 229-234, 285-291`; `assets/marketing/POSTING_SCHEDULE.txt:68-76`; `constants/postingSchedule.ts` | Update with the new morning public slot (Free reel) and the after-draw Pro release. |
| D17 | `assets/HitMaster_Brand_Rehab_Skill_Brief_v2.md:30, 89-99, 130-184, 194-223, 535-571, 702-720, 782` (Two-Question filter, tier 1 brand-only, no 3-digit numbers) | The canonical brief. Needs a dated amendment block, not an edit in place (R8). |
| D18 | `CLAUDE.md:53-59` (tier map: "public page = brand-only") | One-line amendment after R8. The in-app copy rules in CLAUDE.md are a different surface and are not touched by this ruling. |
| D19 | `assets/HitMaster_Master_Marketing_Brand_Reference.md:134-158, 350`; `HitMaster_Designer_Agent_Skill_Brief.md:65, 301`; `docs/ai_content_and_platforms.md:52-53, 76`; `AllDay_Reel_Endcard_Revision_Brief_2026-07-27.md:89-91` | Older or generator-side docs. Omni prompt law (no on-screen text, no digits in generated frames) is a generator rule, not a Page rule: leave. |

**Rules that stay, and where they are enforced today**

| Rule | Enforced by | Gap |
|---|---|---|
| R-A, R-B | `brandLint.ts:73-98` (every tier, blocking), `briefLint.ts:37-51`, the v2 bank lint | none |
| No Pro subscriber count | handoff text only | **no code rule** |
| No "official" for results | removed by hand under BUG-181 | **no lint rule**; `app/(tabs)/index.tsx:831` still reads "verified vs official draws" in the consumer UI |
| 42 states & provinces | record copy `reel-captions.ts:900-920` | **no lint rule**; public captions say "40+ states and provinces" (legal form, 54 captions in the window) |
| Never post a zero-match verify | `render-verification-reel.ts:418-422`, `assemble-verification-reel.ts:99-124`, `run-daily-reels.sh:89-91` | none |

**(6) Rulings needed:** R1–R8 in the list at the end.

---

## ITEM 1 — Lint, re-scoped

**(1) Findings.** 461 stored captions, reel dates 10/14–12/12, every kind (under the new ruling any kind may reach the Page).

| Rule | Captions flagged |
|---|---|
| R-A: aggregate match count as hook or selling line | 0 |
| R-B: edge, advantage, odds, favored, due, overdue, pressure, hot, cold, trend, streak, in a row, this month, so far | 0 |
| Any Pro subscriber count | 0 |
| "official" describing results | 0 |
| "40+ STATES" without "& PROVINCES" | 0 |

So the output table (date | kind | id | string | rule) is empty.

Two notes that are not violations:
- 54 captions say "40+ states and provinces" or "40+ states & provinces" (allday_public 23, verify_public 22, allday_pro 5, allday_free 4). That is the legal form. If Ledger wants "42" everywhere, it is a copy ruling (R9).
- Single-day records appear as allowed, for example allday_pro 12/10: "Yesterday's receipts: 4 of 18 signals verified across 4 states".

**On-screen strings.** Reel text is burned into video and is not stored as text. The strings come from code, and code lints them at render time with the universal R-A/R-B block (`brandLint.ts:73-98`), so a reel that rendered passed. Static strings checked by hand: endcards (`scripts/endcard-config.ts`), hook cards (`scripts/public-hook-config.ts`), record body lines. No finding. `CTA_HOOK_COPY.sub` reads "40+ STATES & PROVINCES" (legal form).

**Bypass and override events in the window.**
- `social_posts.override_used`: 0 rows true, ever.
- `--skip-preflight` and `--allow-all-matched` are written only to the run-log header on the codespace (`~/.hm26_reel_runs`, outside the repo). From commit messages since 11/07, `--allow-all-matched` ran on operator word for the 12/06 and 12/10 record reels; record was held on other 30-of-30 days.
- There is no `--skip-lint` or `--force` in the reel path.

**(2) Evidence.** One regex query per rule over `marketing_reels.caption` (`~*`, word-bounded), plus a negative look-ahead for the bare "40+ states".

**(3) Not determinable.** Captions as actually posted (the operator can edit in Meta). Captions-PDF archive text was not re-parsed: the PDF is rendered from the same stored rows. The R-A check is a pattern match for counts over multi-day windows; a count phrased in words would not be caught.

**(5) Recommendation.** Add lint rules for the three stay-rules that have none today (Pro counts, "official", bare "40+ STATES"). Effort S.

---

## ITEM 2 — Pro retention and zero-day prevention

### 2.a PRO_GROWTH order (10/15) status

Source: MASTER_AUDIT MKT-86 (line ~336), `docs/mkt86_scopes_e4_e6.md`.

| Item | Status | Shipped | Used? |
|---|---|---|---|
| **E1** minimum Pro day (`npm run brief:pro`, the framed Pro brief) | Built | 10/15 | **Unknown.** Output goes to a gitignored folder and brief shares are not logged (`social_posts` has no brief rows). |
| **E2** Pro-not-posted banner (`components/admin/ProNotPostedBanner.tsx`) | Built | 10/15 | **No log.** It is a client-side check that runs only while Admin is open, polls every 5 minutes and can be dismissed for the day. Its condition was true on 23 of 59 days (2.b). Whether anyone saw it is not recorded. |
| **E3** onboarding ticks (`pro_onboarding_touches`, Onboarding card) | Built | 10/15 | **Never.** 0 rows. |
| **E4** weekly growth readout | Scoped only | — | — |
| **E5** conversion trace | Scoped only. Its first dependency (the `caption_meta` column) landed 10/25, but 0 rows carry it because no kind is live on Caption v2. | — | — |
| **E6** roster reconcile script | Scoped only | — | — |

### 2.b Pro posting record, 10/15–12/12

"Posted" here means handed off to the pro group in Admin. Summary: **59 days · 36 on time · 6 late (after 9:30) · 17 missed.** Of the 17 missed: 6 had no export at all, 11 had the Pro reels exported and never handed off.

Evening Pro was left out of the hand-off on 10 of the 42 posted days (the rows showing `allday+midday` or `allday` only).

E1 column: not shown, because E1 use is not logged anywhere.

| Date | Pro reels exported (n @ first ET) | First Pro hand-off in app (ET, scopes) | Status | Export after 9:30? | E2 banner condition |
|---|---|---|---|---|---|
| 10-15 Thu | 3 @ 04:03 | 08:47 (allday+evening+midday) | ok | no | no |
| 10-16 Fri | 3 @ 07:05 | 08:40 (allday+evening+midday) | ok | no | no |
| 10-17 Sat | 3 @ 05:13 | 05:25 (allday+evening+midday) | ok | no | no |
| 10-18 Sun | 3 @ 05:36 | 06:45 (allday+evening+midday) | ok | no | no |
| 10-19 Mon | 3 @ 07:02 | 07:17 (allday+evening+midday) | ok | no | no |
| 10-20 Tue | 3 @ 09:06 | 09:18 (allday+evening+midday) | ok | no | no |
| 10-21 Wed | 3 @ 07:55 | 08:28 (allday+evening+midday) | ok | no | no |
| 10-22 Thu | 3 @ 06:41 | 08:45 (allday+evening+midday) | ok | no | no |
| 10-23 Fri | 3 @ 09:07 | 09:23 (allday+evening+midday) | ok | no | no |
| 10-24 Sat | 3 @ 17:22 | — | MISSED | yes | condition met |
| 10-25 Sun | 3 @ 05:12 | 07:00 (allday+evening+midday) | ok | no | no |
| 10-26 Mon | 3 @ 06:31 | 07:03 (allday+evening+midday) | ok | no | no |
| 10-27 Tue | 3 @ 11:08 | — | MISSED | yes | condition met |
| 10-28 Wed | 3 @ 08:19 | 08:32 (allday+midday) | ok | no | no |
| 10-29 Thu | 3 @ 03:54 | 07:47 (allday+evening+midday) | ok | no | no |
| 10-30 Fri | 3 @ 06:30 | 07:19 (allday+evening+midday) | ok | no | no |
| 10-31 Sat | 3 @ 05:56 | 08:33 (allday+evening+midday) | ok | no | no |
| 11-01 Sun | 3 @ 05:18 | — | MISSED | no | condition met |
| 11-02 Mon | 3 @ 06:34 | 08:51 (allday+midday) | ok | no | no |
| 11-03 Tue | 3 @ 15:22 | — | MISSED | yes | condition met |
| 11-04 Wed | 3 @ 00:38 | 08:55 (allday+midday) | ok | no | no |
| 11-05 Thu | 3 @ 06:29 | 07:40 (allday+evening+midday) | ok | no | no |
| 11-06 Fri | 3 @ 07:07 | 07:30 (allday+evening+midday) | ok | no | no |
| 11-07 Sat | 3 @ 05:58 | 07:48 (allday+evening+midday) | ok | no | no |
| 11-08 Sun | 3 @ 05:51 | 06:57 (allday+evening+midday) | ok | no | no |
| 11-09 Mon | 3 @ 07:43 | 09:37 (allday+evening+midday) | LATE | no | condition met |
| 11-10 Tue | 3 @ 09:19 | 09:23 (allday+evening+midday) | ok | no | no |
| 11-11 Wed | 3 @ 09:00 | 09:20 (allday+midday) | ok | no | no |
| 11-12 Thu | 3 @ 02:36 | 07:22 (allday+evening+midday) | ok | no | no |
| 11-13 Fri | 3 @ 07:23 | 10:54 (allday+evening+midday) | LATE | no | condition met |
| 11-14 Sat | **none** | — | MISSED | n/a | condition met |
| 11-15 Sun | **none** | — | MISSED | n/a | condition met |
| 11-16 Mon | 3 @ 00:26 | 08:29 (allday+evening+midday) | ok | no | no |
| 11-17 Tue | 2 @ 10:34 | — | MISSED | yes | condition met |
| 11-18 Wed | **none** | — | MISSED | n/a | condition met |
| 11-19 Thu | 3 @ 07:10 | 09:55 (allday+evening+midday) | LATE | no | condition met |
| 11-20 Fri | 3 @ 07:38 | 08:33 (allday+evening+midday) | ok | no | no |
| 11-21 Sat | 3 @ 05:49 | 06:55 (allday+evening+midday) | ok | no | no |
| 11-22 Sun | 3 @ 05:44 | 06:31 (allday+evening+midday) | ok | no | no |
| 11-23 Mon | **none** | — | MISSED | n/a | condition met |
| 11-24 Tue | 3 @ 04:23 | 05:21 (allday+evening+midday) | ok | no | no |
| 11-25 Wed | 3 @ 01:57 | 07:33 (allday+midday) | ok | no | no |
| 11-26 Thu | 3 @ 08:39 | 09:34 (allday) | LATE | no | condition met |
| 11-27 Fri | 3 @ 11:40 | 11:41 (allday) | LATE | yes | condition met |
| 11-28 Sat | 3 @ 06:04 | — | MISSED | no | condition met |
| 11-29 Sun | 3 @ 05:43 | 09:07 (allday+evening+midday) | ok | no | no |
| 11-30 Mon | 3 @ 07:50 | 08:35 (allday+midday) | ok | no | no |
| 12-01 Tue | 3 @ 06:21 | 07:55 (allday+evening+midday) | ok | no | no |
| 12-02 Wed | 3 @ 08:43 | — | MISSED | no | condition met |
| 12-03 Thu | 3 @ 06:31 | — | MISSED | no | condition met |
| 12-04 Fri | 3 @ 08:19 | 08:36 (allday+evening+midday) | ok | no | no |
| 12-05 Sat | 2 @ 06:26 | — | MISSED | no | condition met |
| 12-06 Sun | 3 @ 06:14 | — | MISSED | no | condition met |
| 12-07 Mon | 3 @ 07:32 | — | MISSED | no | condition met |
| 12-08 Tue | **none** | — | MISSED | n/a | condition met |
| 12-09 Wed | **none** | — | MISSED | n/a | condition met |
| 12-10 Thu | 3 @ 07:17 | 10:16 (allday+evening+midday) | LATE | no | condition met |
| 12-11 Fri | 3 @ 07:40 | 08:45 (allday+midday) | ok | no | no |
| 12-12 Sat | 3 @ 05:53 | 08:15 (allday+midday) | ok | no | no |

**(2) Evidence.** `marketing_reels` where kind ends `_pro`, min `created_at` per reel date; `social_posts` where `tier=4`, min `created_at` per ET day.

### 2.c Onboarding

- Pro joins in the last 30 days that the app can see: **0.** The newest `date_subscribed` on the roster is 10/14. Meta shows 2 new in the last 28 days; the app has not been told.
- Day 1 / day 3 / day 21 messages ticked: **0 of 0.** `pro_onboarding_touches` is empty since it was created.
- 11 active roster rows carry "unknown real start" (dated by import day), so they are excluded from onboarding counts by design.

### 2.d Roster reconcile

| | Count | Source |
|---|---|---|
| Meta active subscribers, 12/11 | 44 | operator screenshot |
| App active | 45 | `pro_subscribers` where `status='active'` |
| App churned | 37 | same table; all 37 were marked on 10/15 |
| Last roster import | 10/15 | `subscriber_import_history` (email-only export, 45 rows) |
| Pro group members, last value held | 54 on 10/14 | `fb_group_daily` |

Why 45 is not a real match for 44:
1. **Stale by 58 days.** Nothing has been imported since 10/15. Meta's own figures for 10/1–12/11 are 19 new and 24 cancelled; almost all of that movement is after the app's last look.
2. **Identity is unknown.** The 45 are the people on the 10/15 email list. Some have cancelled since and some of the 44 are people the app has never seen. The size of the overlap cannot be computed without a new export.
3. **11 rows have no real start date.**
4. **One row is flagged for deletion** (BUG-177) and still present.
5. **Comped or manual members:** none recorded (no zero-price rows).
6. **Group headcount is a different number** (54 on 10/14): the Pro group can hold members whose subscription has lapsed until they are removed.

**How E6 closes it.** `scripts/roster-reconcile.ts <export> [--apply]` as scoped: accepts all three Meta layouts, prints a dry-run diff (new, matched, re-activated, active-but-absent) with masked identities, and on `--apply` marks absent members churned. It refuses to churn more than 40% without `--force`. Effort S (half a day). The operator's part: download the supporter list from Meta once a month, with dates if Meta offers them.

### 2.e What happened around 10/22

**Dated list, 10/15–11/05, from MASTER_AUDIT** (git cannot help: history starts 11/07).

| Date | Entry | Effect on daily output |
|---|---|---|
| 10/15 | MKT-86 (Pro growth order), ENG-AT-POSTED-01, BUG-184–187, ENH-FUNNEL-04, GROWTH import | Builds; captions sheet gained the Pro room section (daily question, onboarding counts, Monday featured post) = new manual reading each morning |
| 10/16 | MKT-87, MKT-88, MKT-89, MKT-90 | Four reel/caption builds in one day; Pro room seal; hard Pro CTA on the same-day verify |
| 10/17 | BUG-188 | **Verify reel failed closed on the morning run** (late straight could not upgrade a box stamp); data repaired by hand |
| 10/17 | MKT-88b | Captions PDF republished; operator: "we are short of time" |
| 10/19 | **MKT-91** | **Public receipts floor.** From 10/21 the two public cuts stop being built on days below 3 of 6 |
| 10/24 | **BUG-189** | **Run stopped at All-Day** (16:45 ET run): the public cut leaked a state code, and the tier-1 abort took Pro and Free All-Day down with it. Fixed the same day. 10/24 is a Meta zero-reel day |
| 10/24–10/25 | ENG-REVIEW-04, COHORT-02, SYS-INV-01, BRIEF-FP-01, FAULT-MON-01, OPS-CLOSEOUT-01, MKT-85 builds 2–4 | Engine and data studies; the reel preflight gained a fifth (fail-open) section |
| 11/01 | ENG-REVIEW-05, ENG-REVIEW-06 | Engine studies |
| 11/03 | ENG-PAIRREP-01 / CONFIG-20, ENG-DIGITREP-01 | Engine change shipped by override; the 11/03 reel run started 15:07 ET |

Later no-run days are logged as OPS-08 (11/14, 11/15) and OPS-10 (12/08): the Daily Workflow was not clicked, so no boards existed and the reel gate could not pass.

**Record reel holds.** On 18 of the run days 10/15–12/11 no record reel was exported. The record body aborts when all 30 days are matched unless the operator states `--allow-all-matched` for that run.

**Before and after, measured.**

| | 9/12–10/21 | 10/22–11/30 | 12/1–12/12 |
|---|---|---|---|
| Days | 40 | 40 | 12 |
| Days with an export | 38 | 36 | 10 |
| Days with any hand-off | 36 | 30 | 5 |
| Exports per day | 8.9 | 7.6 | 6.6 |
| Public exports per day | 2.38 | 1.33 | 0.92 |
| Hand-offs per day | 6.5 | 3.9 | 2.8 |
| Hand-offs: free / pro / cross | 122 / 107 / 32 | 70 / 80 / 6 | 16 / 13 / 4 |
| First export, median ET | 06:33 | 06:26 | 06:43 |
| First hand-off, median ET | 08:07 | 08:32 | 08:36 |
| Runs that started after 9:30 | 3 | 5 | 0 |

**Operator minutes per day.**
- **Render:** the run takes about 34 minutes from first to last export in every period (median; 35–46 minutes in the four December run logs). It is unattended but needs the codespace awake and the dev server up.
- **Hand-off taps in Admin:** median 6 minutes from first to last hand-off before 10/22, 3 minutes after (fewer reels handed off).
- **Not measurable:** the ledger import and Daily Workflow before the run, and the time spent inside Meta posting each reel, pasting captions and cross-posting. That is most of the operator's morning and nothing records it.
- So "minutes per day, before vs after" is **unknowable from the repo.** What the data does say: the render time did not grow, and the number of morning steps on the captions sheet did (10/15–10/17).

**Meta vs our log.** Meta counted 335 Page items for 9/12–10/21 and 107 for 10/22–11/30. Our hand-offs were 261 and 156. In the second period our hand-offs exceed Meta's Page items, because group hand-offs are not Page content. The Page fell further than group posting did. The repo cannot say why, only that Page posting left no trace here.

### 2.f Zero-day prevention — design

**What the record says the design must fix.**
- 12 of 18 zero days had finished reels sitting in Admin. The failure was the last step, not production.
- 6 of 18 had nothing, because the Daily Workflow was not run, so no boards existed.
- The existing alert (E2) is invisible unless Admin is already open.
- One public-cut failure can stop the Pro and Free reels (BUG-189).

**i. Minimum day (1 public reel + Pro brief + Free board)**

| Piece | Today | Gap |
|---|---|---|
| Pro brief | `npm run brief:pro`; needs the dev server and a browser on the codespace; about 1 minute | Not startable from a phone |
| Free board | The free social brief (MKT-92 shows the All-Day six) through the same script with the free tier | Same |
| 1 public reel | Only the full 34-minute run produces one | No short path |

Proposed: a second button beside "Start reel run" (OPS-09): **"Minimum day"**. It runs on the same GitHub runner and makes three things only: the Pro brief image, the Free brief image, and the Free All-Day reel (one render, one assemble). Estimated 6–8 minutes of runner time, unattended, startable from the phone with the codespace asleep.
- Effort M. Depends on OPS-09's one-time token setup, which is still owed.
- Risk: the runner still needs today's boards. On a day the Daily Workflow has not run, the minimum day has nothing to show. Piece iii covers that.
- Can it be ≤5 minutes of operator time with one tap? Yes for the operator (one tap, then wait); no for wall-clock (about 8 minutes).

**ii. Alert by 9:30 AM ET**

| Option | New paid service? | Effort | Notes |
|---|---|---|---|
| Fix E2 so it also fires when nothing at all has been exported today, and show it on the Home tab for the admin role, not only inside Admin | No | S | Still needs the app open |
| Local notification scheduled by the app on the operator's phone for 9:30 ET daily, cancelled when a hand-off is logged | No | S–M | Works with the app closed. It is a device-side reminder, not a server job, so it does not break the no-cron rule. Needs a ruling (R10) because the standing rule says never propose scheduled jobs |
| GitHub Actions scheduled check that emails the operator | No | S | **This is a scheduled job. Barred by OPS-01 unless the operator lifts it.** Listed for completeness only |
| Phone alarm at 9:15 labelled "Post Pro + Free" | No | none | Zero build. Honest baseline |

**iii. Fallback reel (no new assets, no Omni render, no gate pass)**

Two fallbacks, because the two failure modes differ:
- **Boards exist, run failed or was skipped:** "today's board" reel assembled from the brief image (a still with a slow push-in), a stock opener from the registered rotation and the stock endcard. Built by the minimum-day button. No capture of the live app beyond the brief image, no redaction, no public gate. Effort M.
- **No boards exist (Daily Workflow not run):** an evergreen reel from the queue in piece v. It needs nothing from today. Effort S once the queue exists.

Risk for both: a fallback that is too easy becomes the daily reel. Mitigation: the Admin card says "FALLBACK" and the weekly readout counts fallback days.

**iv. Asset gate policy: gate failures must never block posting**

Where the daily run can stop today:

| Where | Condition | What stops | Fallback today |
|---|---|---|---|
| `run-daily-reels.sh:51-54` | dev server not reachable | whole run | none |
| `reel-preflight.ts:100-164` | D−1 ledger thin, D−1 not graded, D boards missing, 7-day integrity | whole run | `--skip-preflight` (CLI only; the runner cannot pass it) |
| `run-daily-reels.sh:89-96` | any failure in allday, midday or evening | **all remaining kinds** | resume with `--from=` |
| `package.json:40` chain | **public redact/relabel render fails** | **Pro + Free + public All-Day, then the run** | none |
| `package.json:38` chain | public verify sweep fails, or hook-count mismatch | **group verify too** (publish is last in the chain) | `--classic-open` |
| `render-public-hook.ts:160-167`, `render-reel-stamp.ts:94-98` | tier-1 lint fails on a card | the All-Day scope, then the run | none |
| `assemble-allday-reels.ts:192-478` | missing body, CTA, endcard or bed | that scope, then the run | none |
| `render-record-body.ts:173` | 30 of 30 matched | record only | `--allow-all-matched` |
| MKT-91 floor | below 3 of 6 | public cuts only (skip, not a failure) | previous public row stays |
| carrier / intro / endcard rotation | asset missing | nothing: rotation walks to the next registered asset | **yes, already degrades** |
| GitHub runner `reel-daily.yml` | missing secrets, preflight, 90-minute timeout | whole job | re-dispatch with `from` |

Proposed policy, three changes:
1. **Public cuts last and isolated.** Render and publish Pro and Free first in every chain; a public-cut failure is logged and skipped, never fatal. Effort S. This alone would have saved 10/24.
2. **A failed kind does not stop the next kind.** Midday and Evening continue when All-Day fails. Effort S.
3. **Previous approved asset on gate failure.** Already true for carrier, intro and endcard. Extend to the hook card and stamp: on lint failure fall back to the classic open instead of aborting. Effort S–M.
The preflight stays fail-closed: it protects against publishing a board graded on a half-imported ledger. On a preflight failure the minimum day (brief only) is the answer, not a bypass.

Risk: a silently skipped public cut is a quiet zero-public day. The run summary must print what was skipped, and the Admin banner must say it.

**v. Queue-ahead**

Yes, with one limit. Evergreen reels (brand, how-it-works) carry no date and no board, so they can be batch-made on Tuesday and Wednesday and held. Proposed: a new kind `evergreen`, a folder of finished mp4s registered once, and a rotation pointer so Admin always shows "next evergreen" with its caption. Effort M (kind, table constraint, Admin card; the reels themselves are content work for Ledger and the generator).
- Sunday receipts is dated: it can be made Sunday morning from the week's record, not ahead.
- Board reels cannot be queued: the board does not exist until the morning.
- Risk: evergreen captions still pass R-A/R-B and the stay-rules; lint them once at registration.

**vi. Stories**

Nothing in the pipeline makes or depends on Stories: no script, no Admin view, no schedule entry, no doc. The only mention in the repo is a 10/15 growth note (90 Stories published, 1 interaction). Where the 292 Stories come from is not in the repo; the likely source is Facebook's own "share to story" option at posting time. Dropping them needs no code change. Recommendation: drop.

**The operator's morning after i–iv ship** (Thu–Mon, 10–15 minutes available)

| Step | Time |
|---|---|
| 1. Phone reminder fires at 9:15 if nothing is handed off (or earlier, operator's choice) | 0 |
| 2. Open Admin. If the full run finished: go to step 4. If not: tap "Minimum day" | 0:30 |
| 3. Wait for the three items to appear (do something else) | about 8 min unattended |
| 4. Pro brief → share to Pro group | 1 min |
| 5. Free All-Day reel → share to Free group and to the Page | 2 min |
| 6. Free brief → share to Free group | 1 min |
| Total hands-on | about 5 minutes |

On a day with no boards: step 2 shows "No boards today" and offers the next evergreen reel. One share, 2 minutes. The Pro room gets nothing that day unless the Daily Workflow runs; that is R11.

**(6) Rulings needed:** R10–R14.

---

## ITEM 3 — Volume reconciliation, 9/1–12/12

**Counts.**
- 103 days. 95 with an export, 8 with none (9/24, 9/29, 11/14, 11/15, 11/18, 11/23, 12/08, 12/09).
- 13 days exported with no hand-off at all.
- **Against Meta's 18 zero-reel days (B2): 6 no export · 11 exported, nothing handed off · 1 (11/02) Pro room only.**
- Since 10/22, every day with a hand-off gap is on Meta's list and every day on Meta's list has a gap. The two records agree completely.
- "Content wasn't made": **6.** "Content was made but not posted": **12.**

Columns: Public = allday_public + verify_public + record_public. Free and Pro = the three board reels each. Verify = verify + verify_midday. There is no weekly/other reel kind in the table (the Sunday recap is an image and is not registered in `marketing_reels`).

| Date | Public | Free | Pro | Verify | First export ET | Hand-offs free/pro/cross | Flag |
|---|---|---|---|---|---|---|---|
| 09-01 Tue | 1 | 3 | 3 | 0 | 07:33 | 1/3/0 |  |
| 09-02 Wed | 2 | 3 | 3 | 2 | 07:18 | 5/3/1 |  |
| 09-03 Thu | 2 | 3 | 3 | 2 | 00:50 | 5/3/1 |  |
| 09-04 Fri | 2 | 3 | 3 | 1 | 00:45 | 4/3/1 |  |
| 09-05 Sat | 2 | 3 | 3 | 1 | 07:41 | 4/3/1 |  |
| 09-06 Sun | 2 | 3 | 3 | 1 | 01:45 | 4/3/1 |  |
| 09-07 Mon | 2 | 3 | 3 | 1 | 08:25 | 3/3/1 |  |
| 09-08 Tue | 2 | 3 | 3 | 1 | 08:26 | 4/3/1 |  |
| 09-09 Wed | 2 | 3 | 3 | 1 | 09:18 | 5/3/1 |  |
| 09-10 Thu | 2 | 3 | 3 | 1 | 06:15 | 4/3/1 |  |
| 09-11 Fri | 3 | 3 | 3 | 1 | 06:24 | 4/3/1 |  |
| 09-12 Sat | 3 | 3 | 3 | 1 | 05:12 | 4/3/2 |  |
| 09-13 Sun | 3 | 3 | 3 | 1 | 04:17 | 4/3/2 |  |
| 09-14 Mon | 3 | 3 | 3 | 1 | 06:52 | 5/4/1 |  |
| 09-15 Tue | 3 | 3 | 3 | 1 | 08:19 | 4/4/1 |  |
| 09-16 Wed | 3 | 3 | 3 | 1 | 09:32 | 2/3/1 | late run |
| 09-17 Thu | 3 | 3 | 3 | 1 | 04:05 | 4/4/1 |  |
| 09-18 Fri | 3 | 3 | 3 | 2 | 04:33 | 5/4/1 |  |
| 09-19 Sat | 3 | 3 | 3 | 1 | 05:32 | 4/3/2 |  |
| 09-20 Sun | 3 | 3 | 3 | 1 | 05:33 | 4/3/2 |  |
| 09-21 Mon | 3 | 3 | 3 | 1 | 06:24 | 3/2/1 |  |
| 09-22 Tue | 0 | 0 | 2 | 0 | 17:20 | 0/2/0 | late run |
| 09-23 Wed | 3 | 2 | 2 | 1 | 16:52 | 1/2/1 | late run |
| 09-24 Thu | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT |
| 09-25 Fri | 3 | 3 | 3 | 1 | 07:55 | 0/2/0 |  |
| 09-26 Sat | 3 | 3 | 3 | 1 | 06:20 | 4/3/1 |  |
| 09-27 Sun | 3 | 3 | 3 | 1 | 07:36 | 0/0/0 | EXPORTED, NOT HANDED OFF |
| 09-28 Mon | 3 | 3 | 3 | 1 | 07:14 | 2/2/1 |  |
| 09-29 Tue | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT |
| 09-30 Wed | 3 | 3 | 3 | 1 | 09:20 | 0/0/0 | EXPORTED, NOT HANDED OFF |
| 10-01 Thu | 3 | 3 | 3 | 2 | 05:39 | 4/2/2 |  |
| 10-02 Fri | 3 | 3 | 3 | 1 | 02:50 | 4/3/1 |  |
| 10-03 Sat | 3 | 3 | 3 | 2 | 06:25 | 4/3/1 |  |
| 10-04 Sun | 3 | 3 | 3 | 2 | 05:06 | 5/3/2 |  |
| 10-05 Mon | 2 | 3 | 3 | 1 | 06:42 | 4/3/1 |  |
| 10-06 Tue | 2 | 3 | 3 | 1 | 09:00 | 3/3/1 |  |
| 10-07 Wed | 2 | 3 | 3 | 1 | 07:55 | 4/3/0 |  |
| 10-08 Thu | 2 | 3 | 3 | 1 | 06:24 | 4/3/0 |  |
| 10-09 Fri | 2 | 3 | 3 | 1 | 06:42 | 4/3/1 |  |
| 10-10 Sat | 3 | 3 | 3 | 2 | 04:45 | 5/3/2 |  |
| 10-11 Sun | 2 | 3 | 3 | 1 | 05:25 | 4/3/1 |  |
| 10-12 Mon | 2 | 3 | 3 | 2 | 06:48 | 4/3/1 |  |
| 10-13 Tue | 2 | 3 | 3 | 1 | 09:19 | 4/3/0 |  |
| 10-14 Wed | 2 | 3 | 3 | 1 | 00:45 | 3/3/1 |  |
| 10-15 Thu | 2 | 3 | 3 | 1 | 03:49 | 4/3/0 |  |
| 10-16 Fri | 3 | 3 | 3 | 2 | 06:51 | 6/4/1 |  |
| 10-17 Sat | 2 | 3 | 3 | 1 | 05:13 | 4/3/0 |  |
| 10-18 Sun | 3 | 3 | 3 | 1 | 05:22 | 4/3/0 |  |
| 10-19 Mon | 2 | 3 | 3 | 2 | 06:48 | 5/3/0 |  |
| 10-20 Tue | 2 | 3 | 3 | 2 | 08:52 | 2/3/0 |  |
| 10-21 Wed | 0 | 3 | 3 | 1 | 07:44 | 4/3/0 |  |
| 10-22 Thu | 0 | 3 | 3 | 2 | 06:30 | 6/3/0 |  |
| 10-23 Fri | 2 | 3 | 3 | 1 | 08:53 | 3/3/0 |  |
| 10-24 Sat | 2 | 3 | 3 | 1 | 17:00 | 0/0/0 | EXPORTED, NOT HANDED OFF · late run · META ZERO-REEL |
| 10-25 Sun | 0 | 3 | 3 | 1 | 05:01 | 4/3/0 |  |
| 10-26 Mon | 1 | 3 | 3 | 2 | 06:20 | 5/3/1 |  |
| 10-27 Tue | 0 | 3 | 3 | 1 | 10:57 | 0/0/0 | EXPORTED, NOT HANDED OFF · late run · META ZERO-REEL |
| 10-28 Wed | 2 | 3 | 3 | 1 | 08:04 | 3/2/0 |  |
| 10-29 Thu | 2 | 3 | 3 | 1 | 03:40 | 3/3/0 |  |
| 10-30 Fri | 1 | 3 | 3 | 0 | 06:30 | 3/3/1 |  |
| 10-31 Sat | 3 | 3 | 3 | 1 | 05:42 | 3/3/1 |  |
| 11-01 Sun | 1 | 3 | 3 | 1 | 05:06 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 11-02 Mon | 1 | 3 | 3 | 1 | 06:23 | 0/2/0 | Pro room only · META ZERO-REEL |
| 11-03 Tue | 3 | 3 | 3 | 1 | 15:07 | 0/0/0 | EXPORTED, NOT HANDED OFF · late run · META ZERO-REEL |
| 11-04 Wed | 3 | 3 | 3 | 2 | 00:23 | 2/2/0 |  |
| 11-05 Thu | 3 | 3 | 3 | 1 | 06:15 | 3/3/1 |  |
| 11-06 Fri | 1 | 3 | 3 | 1 | 06:56 | 3/3/1 |  |
| 11-07 Sat | 1 | 3 | 3 | 1 | 05:47 | 2/3/0 |  |
| 11-08 Sun | 3 | 3 | 3 | 2 | 05:36 | 4/3/0 |  |
| 11-09 Mon | 1 | 3 | 3 | 1 | 07:31 | 2/3/0 |  |
| 11-10 Tue | 1 | 3 | 3 | 1 | 09:07 | 3/3/1 |  |
| 11-11 Wed | 3 | 3 | 3 | 1 | 08:46 | 1/2/0 |  |
| 11-12 Thu | 1 | 3 | 3 | 1 | 02:24 | 3/3/0 |  |
| 11-13 Fri | 1 | 3 | 3 | 1 | 07:11 | 1/3/0 |  |
| 11-14 Sat | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 11-15 Sun | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 11-16 Mon | 1 | 3 | 3 | 1 | 00:13 | 3/3/0 |  |
| 11-17 Tue | 0 | 2 | 2 | 1 | 10:23 | 0/0/0 | EXPORTED, NOT HANDED OFF · late run · META ZERO-REEL |
| 11-18 Wed | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 11-19 Thu | 1 | 3 | 3 | 1 | 06:59 | 1/3/0 |  |
| 11-20 Fri | 1 | 3 | 3 | 1 | 07:27 | 3/3/0 |  |
| 11-21 Sat | 3 | 3 | 3 | 1 | 05:35 | 2/3/0 |  |
| 11-22 Sun | 1 | 3 | 3 | 1 | 05:33 | 2/3/0 |  |
| 11-23 Mon | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 11-24 Tue | 3 | 3 | 3 | 1 | 04:08 | 3/3/0 |  |
| 11-25 Wed | 1 | 3 | 3 | 1 | 01:45 | 3/2/0 |  |
| 11-26 Thu | 1 | 3 | 3 | 1 | 08:28 | 0/1/0 |  |
| 11-27 Fri | 1 | 3 | 3 | 1 | 11:29 | 0/1/0 | late run |
| 11-28 Sat | 1 | 3 | 3 | 1 | 05:52 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 11-29 Sun | 0 | 3 | 3 | 1 | 05:32 | 1/3/0 |  |
| 11-30 Mon | 3 | 3 | 3 | 2 | 07:36 | 4/2/0 |  |
| 12-01 Tue | 3 | 3 | 3 | 2 | 06:07 | 4/3/3 |  |
| 12-02 Wed | 0 | 3 | 3 | 1 | 08:32 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 12-03 Thu | 1 | 3 | 3 | 1 | 06:20 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 12-04 Fri | 0 | 3 | 3 | 1 | 08:06 | 3/3/0 |  |
| 12-05 Sat | 0 | 2 | 2 | 1 | 06:15 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 12-06 Sun | 1 | 3 | 3 | 1 | 06:03 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 12-07 Mon | 1 | 3 | 3 | 1 | 07:21 | 0/0/0 | EXPORTED, NOT HANDED OFF · META ZERO-REEL |
| 12-08 Tue | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 12-09 Wed | 0 | 0 | 0 | 0 | — | 0/0/0 | NO EXPORT · META ZERO-REEL |
| 12-10 Thu | 0 | 3 | 3 | 2 | 07:05 | 5/3/0 |  |
| 12-11 Fri | 3 | 3 | 3 | 1 | 07:26 | 3/2/1 |  |
| 12-12 Sat | 2 | 3 | 3 | 1 | 05:38 | 3/2/0 |  |

**(2) Evidence.** `marketing_reels` and `social_posts` joined on ET day, as defined at the top.

**(3) Not determinable.** Whether a hand-off became a Meta post, and Page posts made without the app. On B2's note that Meta's 107 items exceed the agent's ~49: our log shows 156 hand-offs in that period, mostly to groups, so the difference is not explained by cross-posts we can see.

---

## ITEM 4 — Hook inventory (first 3 seconds)

**(1) Findings.** Durations are ffprobe on the newest finals (12/12; verify_midday and record_public from 12/10). Audio is the measured level for each of the first three seconds. Every endcard is a 6.5-second motion clip whose text fades in at 4.5s, so the CTA text is readable for about the last 2 seconds of each reel.

| Kind | First frame | Motion 0–3s | On-screen text 0–3s | Audio 0–3s | Opener asset | Length | CTA text readable from |
|---|---|---|---|---|---|---|---|
| verify | Anchor intro | moving | gold chip "YESTERDAY'S RESULTS / FRI · DEC 11" | intro sting; voice from 7.9s | `anchor_intro_verify.mp4` (pinned), 5.6s | 27.6s | 25.6s |
| verify_midday | Anchor stands up | moving | chip "TODAY'S MIDDAY DRAWS · GRADED" + date | intro sting; voice from 5.6s | `anchor_intro_rise.mp4` (pinned), 6.0s | 28.5s | 26.5s |
| allday_pro | Anchor intro (12/12: coffee) | moving | chip "ALL-DAY / SAT · DEC 12" | **near-silent** on the coffee intro (1.9s silent head); voice from 8.5s | rotation of 12 intros | 34.4s | 32.4s |
| allday_free | Anchor intro (12/12: monitors) | moving | chip "ALL-DAY / date" | intro sting; voice from 8.3s | rotation of 12 | 34.2s | 32.2s |
| midday_pro | Anchor intro (12/12: board) | moving | violet chip "PRO ROOM · MIDDAY / date" | intro sting; voice from 8.3s | rotation of 12 | 34.2s | 32.2s |
| evening_pro | Anchor intro (12/12: reveal) | moving | violet chip "PRO ROOM · EVENING" | intro sting; voice from 8.8s | rotation of 12 | 34.7s | 32.7s |
| midday_free, evening_free | cyan text card, then the covered grid at 2.0s | **static** | "COVERED UNTIL TOMORROW · PRO IS READING THESE DIGITS NOW · BEFORE THE DRAW · 40+ STATES & PROVINCES" + wordmark | voice from 0.8s | CTA hook card (MKT-77) | 16.0s | 14.0s |
| allday_public | cyan text card, then a still grid at 2.0s | **static** | "YESTERDAY'S BOARD · 3 of 6 · SIGNALS VERIFIED · 40+ STATES & PROVINCES · CHECKED AGAINST THE DRAW RESULTS" + wordmark | **silent to 1.6s**, then voice | hook card (MKT-66) | 27.5s | 25.5s |
| verify_public | gold text card, then the board at 2.0s | card static; push-in from 1.6s | "YESTERDAY'S RECEIPTS · N of 6 · SIGNALS VERIFIED" + wordmark | **silent to 1.6s**, then voice | hook card | 21.3s | 19.3s |
| record_public | gold text card, then the 30-tile strip | static until 1.6s; tiles light 2.4–2.9s | "30 DAYS · THE RECORD · EVERY MATCH · EVERY MISS · CHECKED AGAINST THE DRAW RESULTS" + wordmark | voice from 0.0s over a hum bed | record hook card | 16.3s | 13.9s |

Not reels, or not built:
- **Sunday receipts (MKT-83):** a still image. No reel.
- **Weekly straights reel:** approved, not built (`docs/mkt83_weekly_straights_reel_report.md:1`).
- **Spoofs:** no such kind exists.

**Flags.**

| Flag | Kinds |
|---|---|
| Slow intro: no data on screen before about 8 seconds, voice from 5.6–8.8s | verify, verify_midday, allday_pro, allday_free, midday_pro, evening_pro |
| Static slate or text card in the first 3 seconds | allday_public, verify_public, record_public, midday_free, evening_free |
| Silent or near-silent start | allday_public and verify_public (to 1.6s); allday_pro on coffee-intro days |
| Brand card or logo | none opens on a logo alone, but all five card openers carry the wordmark, and the stinger with the wordmark lands at about 5.3s on the intro kinds |

The 12/10 reel in B3 (26% 3-second hold, 11s average watch, 4% finish) is allday_pro: a 6.2-second intro, voice at 8.5s, 34 seconds long. The average viewer leaves about when the first number appears.

**(2) Evidence.** `scripts/assemble-allday-reels.ts:57, 361-388, 442, 513-584`; `scripts/assemble-verification-reel.ts:84-88, 178-222, 282`; `scripts/assemble-record-reel.ts:91-108, 150-155`; `scripts/anchor-intros.ts:48-225`; `scripts/reel-rotation.ts:166-219`; `scripts/intro-chip-config.ts:51-80`; `scripts/public-hook-config.ts`; `scripts/record-config.ts:91-95, 155`; `scripts/endcard-config.ts:41-171, 244-251`.

**(3) Not determinable.** What the Anchor does frame by frame inside each intro (only frame 0 was viewed). The exact word the voice starts on in the public carrier. Retention per kind: Meta data, Item 7.

**Stale docs found on the way:** `assemble-record-reel.ts:9-13` and the MKT-79 title say record_public ships silent; the code default is voice from 0.0s. The handoff gives the verify_midday chip without the word DRAWS.

**(4) Options: hook-first openers inside existing law** (hook in the first second, sustain to 6s, brand at the tail, the Anchor never speaks, cowboy voice only, no generated on-screen text, R-A/R-B).

| # | Opener | For | Effort | Risk |
|---|---|---|---|---|
| H1 | **Board first, intro second.** Frame 0 is today's first signal tile landing with the dated chip; cowboy voice starts at 0.0s; the Anchor intro is cut to 2 seconds and moved behind the first tile, or dropped | allday_pro/free, midday_pro, evening_pro | M | Changes the look the Pro room knows. Keep `--classic-open` as rollback |
| H2 | **Stamp first on verify.** Frame 0 is the single best result of yesterday (the STRAIGHT MATCH stamp with state and digits, MKT-86 stamp) slamming in, voice from 0.0s; the board follows. A single day's result is allowed under R-A | verify, verify_midday | M | On a box-only day the stamp is weaker; needs a box variant |
| H3 | **Voice from frame 0 on the card openers.** Remove the 1.6s silent head; start the carrier at 0.0s as record_public already does | allday_public, verify_public | S | None found |
| H4 | **Motion on the card openers.** Replace the 2-second still with tiles flipping in under the same text | all five card kinds | S–M | Render time |
| H5 | **Shorter Pro and Free board reels.** 34s with a 4% finish rate; a 20–22s cut puts the CTA text at about 18s | board kinds | M | Less time per tile |
| H6 | **CTA earlier.** Hold the endcard text for the full 6.5s instead of fading it in at 4.5s, or burn the CTA line as a lower third from the midpoint | all | S | None found |

**(5) Recommendation.** H3 and H6 first (small, no look change). Then H2 on verify and H1 on allday_free as a two-week trial, one kind at a time, judged on 3-second hold from the Item 7 ledger. Without Item 7 there is no way to tell whether a new opener worked.

**(6) Rulings:** R15, R16.

---

## ITEM 5 — Funnel map (reel → Free group → Pro)

**(1) Findings.**

| Step | Coded or manual | Current state |
|---|---|---|
| Endcard CTA | Coded (`scripts/endcard-config.ts:40-174`) | Text only, **no URL on any endcard**, readable about 2 seconds. Public: "THE FULL BOARD IS FREE / JOIN THE COMMUNITY", "SEE THE FULL RECORD FREE", "JOIN THE FREE COMMUNITY". Free session cuts and verify_midday name Pro and "$2.49/MO". allday_pro, allday_free and verify endcards carry no ask at all |
| Caption line 1 | Coded (`scripts/reel-captions.ts:343-357, 580-583`) | Public kinds: `Free board every morning: <free group URL>`. midday_free and evening_free: `Pro reads these digits before the draw: <pro URL>`. **allday_pro, allday_free, verify, midday_pro, evening_pro: no link anywhere.** verify_midday: Pro link at the end |
| Link values | `app_config` | `social_free_group_url` = `facebook.com/groups/3851453614997541`. `social_pro_url` = `facebook.com/groups/hitmasterzk`. **The Pro link is a group URL.** Pro is billed through Page subscriptions; whether that group URL lands a stranger on a Subscribe step is not knowable from here (R17) |
| hitmasterzk.com | Not wired | Parked domain; MKT-81 reported, nothing built |
| First comment | Manual | None generated for public reels. The captions sheet prints first-comment text for two things only: the same-day verify Pro push and the Morning Brief question |
| Page CTA button | Manual, undocumented | Unknown |
| Page linked group | Manual, undocumented | Unknown |
| Subscribe button visibility | Manual, undocumented | Unknown |
| Group entry questions | Manual, undocumented | Unknown. The audit notes instant approval was switched on in the free group, 9/6–9/8 |
| Pinned posts | Manual, noted in docs | 9/6–9/8: public FAQ pin, three featured videos, free-group FAQ pin, a Pro pinned comment with a `/subscribenow` URL. The 10/15 one-time setup block (Pro pinned guide, group rules) printed until 10/17; nothing records that it was done |
| Monday featured Pro post | Text coded (`render-captions-pdf.ts:51-57, 143-155`), posting manual | Variant A/B/C by ISO week. **No log of it ever being posted** (the proposed `featured_post_log` table was not built) |

**Group link as caption line 1, 10/15–12/12.**

| Scope | Captions | Group link on line 1 |
|---|---|---|
| Public kinds (allday_public, verify_public, record_public) | 77 | 77 (100%), free group |
| midday_free, evening_free | 104 | 104 (100%), **Pro** URL |
| allday_pro, allday_free, verify, midday_pro, evening_pro | 261 | 0 (0%) |
| verify_midday | 10 | 0 on line 1 (link at the end in all 10) |
| **All kinds** | **452** | **181 (40%)** |

This matters more after the ruling: the reels now going on the Page are the Pro and Free cuts, and five of those eight kinds carry no link and no ask in the caption.

**Clickable routes from a Facebook reel**, as the repo's docs understand it: a URL in a reel caption is text, not a tap, on most surfaces (`reel-captions.ts:331-334`, MKT-74). What can be tapped: the Page name; a link in a comment; on the Page itself, the CTA button, pins and featured items. 271 link clicks on 1.8M views is consistent with a caption link that cannot be tapped.

**(4) Proposed best routes. Not built.**
1. **Pinned first comment with the link, on every Page reel.** The captions sheet prints the comment text per reel (free group link in the morning, Subscribe link on the same-day verify). Effort S. Manual paste, about 20 seconds a reel. If Item 8 ships, the publishing service can post it.
2. **Page name → Page button → the right door.** Make the Page CTA button and the top pin do one job each: button to the Free group, pin to Subscribe. Operator sets it once in Meta. Effort none in code. Needs R17 for the real Subscribe URL.
3. **Say the route out loud and on screen.** Endcard and voice line: "Tap our name. The free board is pinned." Effort S (endcard text and one voice line). It turns the only reliably tappable thing into the instruction.

**(5) Recommendation.** All three; 1 and 2 this week by hand, 3 with the opener work in Item 4. Also add the link line to the five kinds that have none, now that they go to the Page (R18).

**(3) Not determinable.** Every Meta-side setting above marked unknown. Whether any Monday featured post ran.

**AMENDMENT 2026-12-12 (operator change, relayed by Ledger) — the funnel map as it stands now.** The table above is the 12/12 morning finding and is left as written; this block is current.

| Step | State from 12/12 |
|---|---|
| Page action button | **Points to the FREE GROUP** (operator set it 12/12). It is no longer a Pro subscribe route. This settles the "Page CTA button: unknown" row and proposed route 2 |
| Pro sign-up routes | Four, and only these: (1) pinned comments on the Page; (2) the first comment under each verify reel (`Pro reads every board first — <price> 👇 <subscribe link>`, printed on the captions sheet and copied from Admin → Reels, MKT-106); (3) the free group's featured Pro post (Monday featured post, text on the sheet); (4) the endcard price lines |
| Pro link value | `social_pro_url` = Meta's own subscribe link (MKT-95), mirrored in `constants/proOffer.ts`. The old group URL and the `/subscribenow` URL are retired and lint-blocked |
| Free group routes | Page action button; caption line 1 on every Page-reachable kind (R18); the first comment under free and covered reels; the Instagram bio link ("link in bio" line in every Instagram caption); the YouTube description link (works once the channel is verified) |
| First comments | Printed per reel on the sheet's Buffer block; posted and pinned by hand (Buffer's free plan has none) |

Path a stranger takes: reel on Page / Instagram / YouTube → Page name or first comment → **Free group** (button, link, bio) → inside the free group: verify reels, the featured Pro post and the covered session boards → **Pro** through the subscribe link.

---

## ITEM 6 — Search discovery

**(1) Findings.** Meta did not tell us which kind each of the three September reels was. The public kinds stored for those dates are below, exactly as drafted. Every public caption starts with the same first line and ends with the same two hashtags:

> `Free board every morning: https://www.facebook.com/groups/3851453614997541`
> …body…
> `#DataAnalysis #PatternAnalysis`

| Date | Kind | Body (exact) |
|---|---|---|
| 9/12 | allday_public | Four measures. Six signals. Published before the draw, every single morning. Energy, momentum, pattern and consistency — scored across 40+ states and provinces. |
| 9/12 | verify_public | Four measures, six signals, 40+ states and provinces — and a record checked every single morning. The values are covered here. They're open in the community. |
| 9/12 | record_public | 29 of 30 days. That's the last thirty, AUG 14 – SEP 12, graded against the official results across 40+ states and provinces — 18 exact-order matches in 39 states and provinces. Published before the draw, checked after. |
| 9/13 | allday_public | Six ranked signals, out before the first draw of the day. Scored across 40+ states and provinces overnight, with the reasoning shown on every one. |
| 9/13 | verify_public | We grade our own analysis in public, across 40+ states and provinces, every morning. No edits, no retroactive claims, misses included. |
| 9/13 | record_public | Thirty days on the record, AUG 15 – SEP 13. 29 of 30 showed a verified match; 17 were exact-order; 39 states and provinces are on the board. The dim days are the misses — they stay. |
| 9/18 | allday_public | Six signals. 40+ states and provinces. Scored overnight, published before the first draw. Every one shows its reasoning — energy, momentum, pattern, consistency. |
| 9/18 | verify_public | Scored across 40+ states and provinces. Published before the draw, graded the next morning where anyone can see it. That order is the only thing that makes a record worth reading. |
| 9/18 | record_public | Published first. Checked after. Thirty days of it, AUG 20 – SEP 18: 29 of 30 days matched, 15 exact-order, across 38 states and provinces. That order is the only thing that makes a record worth reading. |
| 12/10 | allday_pro (the reel in B3; no link, no hashtags) | Pro first look 💎 12/10's All-Day six are on your board before anywhere else. Yesterday's receipts: 4 of 18 signals verified across 4 states — including a STRAIGHT MATCH in FL. ⏎⏎ TRIPLE BOARD SIGNAL: 8-4-2 is posted in the same exact order on all three of today's boards. |
| 12/10 | verify_public | We grade our own analysis in public, across 40+ states and provinces, every morning. No edits, no retroactive claims, misses included. |
| 12/10 | record_public | The last thirty days, one strip. Gold is a day with a match; dim is a miss, and the misses stay. Six signals, posted before the draw, graded the same day. |
| 12/10 | allday_public | not built (floor: 2 of 6) |
| 12/11 | allday_pro (no link, no hashtags) | You see it first: the 12/11 All-Day board, all six signals in full detail. Yesterday the board verified 6 signals in FL, TX, DE and 1 more — including STRAIGHT MATCHES in FL and TX. |
| 12/11 | allday_public | Scored across 40+ states and provinces. Six signals, ranked, before anyone draws anything. Then graded against the draw results the next morning, in public. |
| 12/11 | verify_public | 40+ states and provinces. Six signals a day. Every one checked the next morning against the draw results. Most methods never show what happened next. Ours does. |

**Words in each that a search could match.**
- September public family: "draw", "signals", "states and provinces", "pattern", "published before the draw", "record", "exact-order", "matches", the date range, `#DataAnalysis`, `#PatternAnalysis`, and the Page name itself. The three record captions also carried "official results" and the 30-day counts (both retired on 9/21).
- December public family: the same words. The bodies rotate from the same fixed set.
- December Pro captions: "Pro", "All-Day", "board", "signals", "STRAIGHT MATCH", state codes (FL, TX, DE), a three-digit triple ("8-4-2"). No hashtags.

**What changed in caption construction between September and December.**

| Date | Change |
|---|---|
| 9/2 | Hashtags `#DataAnalysis #PatternAnalysis` added to public captions; public bodies replaced with the current set (MKT-66b, MKT-67) |
| 9/8 | Link moved to line 1 (MKT-74) |
| 9/12 | record_public launched with the "N of 30" family |
| 9/21 | record_public family replaced: counts and "official" retired (STAT-01 Phase 6) |
| 10/16–10/17 | Triple-board line, Pro room line, same-day verify hard sell added to Pro and free-room captions (MKT-88/89/90) |
| 10/19 | No caption change. Public cuts stop being built below 3 of 6 (MKT-91) |
| 10/25 | Caption v2 wired. **Not live** (`live_kinds: []`). If switched on as built, tier-1 v2 captions carry **no hashtags** (`lib/social/captionAssembler.ts:159-161`) |
| 11/07–12/12 | No commit touches a caption file |

So: allday_public and verify_public captions are identical in construction since 9/8. Caption v2 did not ship in between. The one public family that changed is record_public (9/21), which lost its numbers.

What differs in December is not the wording. It is that the captions reaching the Page are now mostly the Pro and Free ones, which have no hashtags and no shared search words, and that the public family is built on about a third of days.

**(3) Not determinable.** Which kind the three September reels were, what text was actually posted, and which query terms Facebook Search matched. Meta does not export search terms.

**(5) Recommendation.** Report only, per the order. One mechanical flag for Ledger's keyword ruling: if Caption v2 goes live as built, the public hashtags disappear (R19).

---

## ITEM 7 — FB metrics ledger (design only)

**Source file.** Meta Business Suite → Insights → Content → Export, one row per post. Columns I expect, from Meta's export format as I know it. **Not verified against a real file: the repo holds no sample** (R20).

| Expected Meta column | Maps to | If missing |
|---|---|---|
| Post ID | `meta_post_id` | reject the file (it is the key) |
| Publish time | `publish_time_et` | reject. Meta exports this in Pacific time by default; convert, and confirm on the sample |
| Post type / Caption type | `format` | null |
| Duration (sec) | `duration_s` | null |
| Title / Description | `caption_prefix` (first 80 chars) | null; match falls back to time only |
| Views (older files: Impressions) | `views` | null |
| Reach / Viewers | `viewers` | null |
| 3-second video views | `three_sec_views` | null; hold % not shown |
| Average seconds viewed | `avg_watch_s` | null |
| Views to 95% / ThruPlays | `completion_views` | null; completion % not shown |
| Reactions, Comments, Shares | same names | null |
| Link clicks | `link_clicks` | null |
| Follows | `follows` | null |
| Estimated earnings (USD) | `earnings` | null |
| Permalink | not stored | — |

The parser reads headers by name, not position, accepts both old and new header spellings, and prints "column not in this export" per metric. A missing optional column never fails the import.

**Table `fb_post_metrics`** as specified in the order, with two corrections:
- `caption_meta_id` cannot be a foreign key as written. `caption_meta` is a JSON column on `marketing_reels`, not a table, and it is NULL on every row today. Proposed: **`reel_id uuid null references marketing_reels(id)`**, plus `reel_kind text` copied at match time. Hook and CTA ids are read through the reel row once Caption v2 is live.
- Add `source_file text` and `export_window daterange` so a re-import can be traced.
- `caption_prefix` is the only text kept. No commenter names, no profile fields, no permalink.

**Import.** Admin → Sub Import, new "Posts" tab, admin role only, through the existing `subscriber-admin` edge function (service role). Upsert on `meta_post_id`: re-import updates the counts and `imported_at`, never duplicates. All times stored in ET. A row in `subscriber_import_history` per import.

**RLS.** Enabled; `revoke all from anon, authenticated`; service role only, read through the admin edge function. Same pattern as `fb_page_daily`.

**Join to our reels.** The order's rule (surface + publish time ±10 minutes + first 40 characters) will not work as written:
1. **There is no publish time on our side for the Page.** Hand-offs are logged for groups only. ±10 minutes has nothing to compare against until a Page hand-off exists (0.c option B, or Item 8).
2. **The first 40 characters are the same for every public caption** ("Free board every morning: https://www.fac…") and for both free session cuts. They cannot tell kinds apart.

Proposed match ladder, recording which rung matched in `match_method`:

| Rung | Rule | Expected to resolve |
|---|---|---|
| 1 `exact_caption` | Whole stored caption equals Meta's description after whitespace normalisation | Any unedited post |
| 2 `body_prefix` | Same ET date, and 60 characters of the body after line 1 match | Public kinds (the bodies differ) |
| 3 `date_duration` | Same ET date and `duration_s` within 0.5s of one export | Works where lengths differ: 16.0 / 16.3 / 21.3 / 27.5 / about 34. **Fails between allday_free, midday_pro and evening_pro (34.2–34.7s)** and between midday_free and evening_free (both 16.0s) |
| 4 `handoff_time` | Page hand-off within ±10 minutes | Only after Page hand-offs are logged |
| 5 `manual` | Operator picks the reel in Admin | Remainder |
| — `unmatched` | Photos, stories, shares, posts made outside the app | Stay unmatched by design |

**Match rate: cannot be estimated today.** There is no Meta file to test against. Known ambiguity cases: the operator edits the caption in Meta; the same reel posted twice; verify reels whose content date is the day before the post; a reel posted a day late; captions truncated by Meta's export.

**Readout** (weekly, Admin only), grouped by reel kind, hook id, CTA id and post hour. Medians, never totals. A group with fewer than 5 posts shows "n < 5" in place of a number.
- 3-second hold % = `three_sec_views / views`
- completion % = `completion_views / views`
- average watch seconds
- follows per 1,000 viewers
- link clicks per 1,000 viewers
- Shares are not ranked. Audience engagement = reactions + comments + (shares − `operator_shares`), shown only where `operator_shares` is filled.
- Hook id and CTA id stay empty until Caption v2 is live on at least one kind; until then the readout groups by kind and hour only.

Never member-facing. No Pro count on it.

**(4) Effort and risk.** M: one migration, one parser with tests, one edge action, one Admin tab and one readout card. Risks: Meta renames columns (handled by name-tolerant parsing); the operator has to export weekly, and nothing has been imported since 10/15; small groups read as findings (handled by the n < 5 rule).

**(6) Rulings:** R20–R22.

---

## ITEM 8 — Multi-platform publishing scope (added by Ledger 12/12; scope only)

Target: one tap in Admin posts an export to the Facebook Page, YouTube Shorts and X. TikTok is out. Facebook groups stay manual (Meta removed the Groups API on 2024-04-22; confirmed in Meta's v19.0 changelog).

### 8.a Buffer API (free plan) vs Upload-Post ($24/mo)

Vendor facts were read from the vendors' own docs and pricing pages on 12/12. "Not found" means the docs do not say.

| Capability | Buffer, Free plan | Upload-Post, Basic $24/mo ($16/mo billed yearly) |
|---|---|---|
| API | GraphQL, personal API key | REST, API key |
| Plan limits | 3 channels (Page + YouTube + X uses all three). 10 scheduled posts per channel at a time | 5 profiles, unlimited uploads. A free tier exists: 10 uploads a month, 2 profiles |
| Rate limits | 150 requests / 15 min, 600 / day | 60 requests / min. Daily caps: Facebook 25 per Page, YouTube 30, X 10 |
| Facebook Page Reel | Yes (`type: reel`) | Yes (`facebook_media_type=REELS`) |
| YouTube Short | Yes (`type: short`, title required) | Yes; no Shorts flag, YouTube classifies by length and shape (ours qualify) |
| X video | Video attaches as an asset; no X video example in the docs | Yes. **Links are stripped from X captions unless a $19/mo add-on is bought** |
| X cost | Not found | X allowance included: about 53 posts a day on Basic; over it, the X post fails |
| Scheduling | `dueAt` (UTC) | `scheduled_date` + timezone, up to 365 days out |
| **First comment on Facebook** | **No for Reels**: the API rejects `firstComment` when the type is reel. Also a paid-plan feature | **Yes** (`facebook_first_comment`); if the comment fails the post still publishes, with a warning |
| Caption per platform | Yes: one call per channel | Yes: one call, per-platform title and description fields |
| Upload | Binary (100 MB per request) or public URL | Binary or public URL |
| Limits vs our exports | 1 GB. Ours: 5–16 MB, 16–35 s, 9:16 mp4 | Reels 3–90 s, 9:16. Ours fit |
| Success / failure | **Polling only.** No webhooks in the docs or roadmap | **Webhook** `upload_completed`, signed, 6 retries; plus a status endpoint with per-platform result and post URL |
| Account connection | In Buffer's own app | A connect link per profile, OAuth on their page |

Platform limits, for reference: Page Reels 3–90 s, 9:16, 30 API posts per Page per day. Shorts up to 3 minutes. X video up to 512 MB. All of our exports fit all three.

**A third option the order did not list: Meta's own API for the Page.** `supabase/functions/fb-publish` already exists, holds a Page token in function secrets, is admin-key gated, and posts text and photos with scheduling. It does not post Reels today. Extending it to Reels costs nothing per month and keeps Page content off a third party. It would cover the Page only; YouTube and X would still need a service or their own API work. Whether Meta's Reels endpoint accepts a scheduled time and how a first comment is added were not verified in this phase.

**Reading the table.**
- Buffer's free plan fits the three channels exactly and costs nothing, but it cannot put a first comment on a Reel, and it has no webhooks. Item 5 found the first comment to be the best clickable route, so that gap matters.
- Upload-Post does everything asked in one call. Costs: $24 a month, the X link add-on if links on X are wanted, and a new company holding posting rights to the Page, the channel and the X account.

### 8.b Design

**Admin → Reels, per export card: "Publish".**
- Checkboxes: Page · YouTube · X. Groups are not listed; their share buttons stay as they are.
- Time: "Now" or a time picker in ET. The default comes from the posting schedule. For Pro cuts the default is the scope's release time ("Pro after the draw", Item 0.c) and an earlier time is refused.
- Caption per platform, pre-filled and editable: Page = the stored caption; YouTube = title + description with `#Shorts`; X = shortened, link dropped unless the add-on is bought. Each is linted for its platform before the button unlocks. Caption v2 ids are recorded when v2 is live.
- First comment (Page only): pre-filled with the link line from Item 5.

**Server side.**
- New edge function `social-publish` (admin-key gated, service role). It sends the bucket URL of the export and the captions to the service. The service holds the schedule, so **no cron or scheduled job runs on our side.**
- New edge function `social-publish-webhook` receives success or failure and updates the log. With Buffer it would instead poll when Admin opens the status view.
- Log: one `social_posts` row per platform per export (`platform`, `scheduled_for`, `status`, `fb_post_id` or post URL, `error_text`; all of these columns exist already), plus `image_meta.reel_kind` and the reel id. This is also the Page publish time that Item 7's join is missing.

**Status in Admin.** A strip per export: Page ✓ 8:31 · YouTube scheduled 9:00 · X ✗ (reason) with a retry button. Failures also feed the red banner from 2.f ii.

**Queue-ahead.** Evergreen reels made on Tuesday and Wednesday are scheduled for Thursday through Monday in one sitting. Five days × one reel × three platforms is 5 per channel, inside Buffer's limit of 10 and inside both services' daily caps.

**Fallback reel.** Each evening, or in the Tuesday batch, the next evergreen reel is scheduled for 9:30 AM the next day as "fallback". When the operator publishes any reel that morning, Admin cancels the fallback. If the operator does nothing, it posts. A day with zero public posts then needs two failures: no operator and no queue.

**Conflicts with standing rules that the operator has to lift in his own words** (R23):
- OPS-01: "the Daily Workflow click is the only trigger; never scheduled jobs". A fallback that posts with no tap on the day is a scheduled post.
- Handoff §I bars "a public-page reel lane" and bypassing the Two-Question gate.
- X is registered as disabled pending a go-ahead (`constants/socialPlatforms.ts:178-190`). YouTube is limited to allday_public and record_public by standing condition (`:107-138`).
- YouTube and X remain tier 1 under BRAND-09 (the ruling covers the Facebook Page). So the digit-visible Pro and Free cuts could go to the Page only, and YouTube and X would receive the public cuts, unless ruled otherwise (R24).

### 8.c Secrets

- The service API key lives in Supabase function secrets only (`SOCIAL_PUBLISH_KEY`), beside the existing `FB_PAGE_TOKEN`. Never in git, never in an `EXPO_PUBLIC_` variable, never in the app bundle.
- The app calls the edge function with the admin key the operator already enters once (same gate as `fb-publish` and `subscriber-admin`). `verify_jwt` checked after deploy.
- Webhook requests are accepted only with a valid signature.
- The video URL handed to the service is the existing public bucket URL. That bucket is already public; note that Pro cuts sit in it before their release time.
- No member data is sent. Captions only.

### 8.d Effort, risks, the operator's morning

| Piece | Effort |
|---|---|
| `social-publish` + webhook functions, secrets, log rows | M |
| Admin Publish sheet (checkboxes, time, captions, lint) and status strip | M |
| Per-platform caption transform and lint | S (the transform exists in `constants/socialPlatforms.ts`) |
| Queue-ahead and fallback cancel logic | M; depends on the evergreen queue (2.f v) |
| One-time setup by the operator: create the account, connect Page, channel and X, paste the key into Supabase secrets | 20–30 minutes |
| Total | L (about a week of build, in two parts: publish-now first, scheduling and fallback second) |

Risks:
1. **Page standing.** The Page was de-recommended twice in May. API posting through a third-party app is a new signal on a Page with that history. Start with one reel a day through the API for two weeks before moving the full set.
2. **A third party holds the keys** to the Page, the channel and X. Revocable, but it is a new dependency; if the service is down, the share buttons remain as the manual path.
3. **Unattended posts.** A scheduled Pro cut posts whether or not the board was regenerated or a result came in. The never-post-a-zero-match-verify rule must be checked at schedule time, and verify reels should not be scheduled ahead at all.
4. **X.** No links without the add-on; the X account has no history; an account that only posts scheduled video may get little reach. Low cost to try, low expectation.
5. **Cost.** $24 a month is a third of the current net Pro revenue quoted in B4 (about $72 a month).

**The operator's morning after it ships** (Thu–Mon):

| Step | Time |
|---|---|
| 1. Open Admin. The status strip shows what posted overnight or is queued | 0:30 |
| 2. Tap Publish on the Free All-Day reel: Page + YouTube + X are pre-ticked, captions pre-filled. Confirm | 1 min |
| 3. Pro cuts: tap Publish; they queue for their release times on the Page | 1 min |
| 4. Groups, by hand as today: Pro brief and Pro reels to the Pro group, Free reel and brief to the Free group | 4–5 min |
| Total | about 7 minutes, of which the groups are most |

On a morning he cannot open the app, the fallback reel posts at 9:30 on all three platforms. The groups get nothing that day; no tool can change that.

**(5) Recommendation.** Do not start with the scheduling half. Sequence:
1. Prove the service on its free tier with one reel a day to the Page for a week (Upload-Post free tier: 10 uploads a month), watching Page health.
2. If clean, take Upload-Post Basic. The first comment on Reels and the webhooks are the two things this project needs and Buffer's free plan lacks. If the first comment is ruled unnecessary, Buffer's free plan is enough and costs nothing.
3. Scheduling, queue-ahead and fallback only after R23.

**(6) Rulings:** R23–R27.

---

## 3. Recommended build sequence

| # | Build | Proposed id | Effort | Depends on | The operator must |
|---|---|---|---|---|---|
| 1 | **Run hardening:** public cuts last and isolated; one failed kind does not stop the next; classic-open fallback on a card lint failure (2.f iv) | MKT-94 | S | R4, R12 | Nothing. Eyeball one run |
| 2 | **Alert:** E2 fires when nothing is exported or handed off, visible outside the Admin tab; optional phone-side 9:15 reminder (2.f ii) | MKT-95 | S | R10 | Allow notifications once |
| 3 | **Minimum-day button** on the GitHub runner: Pro brief + Free brief + Free All-Day reel, and the brief-still fallback reel (2.f i, iii) | MKT-96 | M | OPS-09 token setup (owed) | Run `scripts/setup-reel-button.sh` once; eyeball the first run |
| 4 | **Evergreen queue:** new kind, registration, "next evergreen" card (2.f v) | MKT-97 | M | R13; reels from Ledger and the generator | Batch on Tue/Wed |
| 5 | **Roster reconcile script** (E6) | MKT-98 | S | A fresh Meta supporter export | Download the list monthly |
| 6 | **Pro after the draw:** Page share button with release timer on Pro cuts; logs Page hand-offs (0.c B) | MKT-99 | M | R1, R2 | Use the new button for Page posts |
| 7 | **Law drift cleanup:** lint tiers, docs, handoff body, three missing lint rules (0.d, Item 1) | MKT-100 | M | R2–R9 | Nothing |
| 8 | **Hook openers:** H3 + H6 first, then H2 and H1 as trials (Item 4) | MKT-101 | S then M | R15, R16; item 10 to measure | Eyeball each new opener |
| 9 | **Funnel:** first-comment text on the captions sheet, link line on the five bare kinds, "tap our name" endcard line (Item 5) | MKT-102 | S | R17, R18 | Set the Page button and pin once; paste the comment |
| 10 | **FB metrics ledger** (Item 7) | MKT-103 | M | R20 (one sample file) | Export from Meta weekly |
| 11 | **Multi-platform publishing** (Item 8), in two parts | MKT-104 | L | R23–R27; items 4 and 6 | Create the account, connect three channels |

The order follows the work order (zero-day first, then roster, Pro-after-draw, hooks, funnel, metrics). One change: the metrics ledger is listed after hooks but should be **built before the hook trials are judged**, because it is the only way to read a 3-second hold by kind.

Nothing above touches the engine, `compute-slate`, `run-hit-detection` or any board.

---

## 4. Rulings needed from Ledger

**Item 0**
- **R1.** Give the three ET times: Midday complete, Evening complete, All-Day complete. Or accept "All-Day and Evening release the next morning; Midday at 4:30 PM".
- **R2.** Does the ruling cover cross-posts to outside groups (tier 3) as well as the Page? The order says both have been happening; the audit entry records the Page only.
- **R3.** Public caption families: keep as they are, or rewrite now that digits and Pro wording are allowed?
- **R4.** The redacted public cuts (allday_public, verify_public): retire for Facebook, or keep for YouTube and cross-posts?
- **R5.** MKT-91 floor (public cuts only on a 3-of-6 day): keep, lift, or move it to the Page copy of the verify reel only? It is the operator's own rule of 10/19.
- **R6.** Two-Question filter: retired for Page reels, kept for images, or kept everywhere?
- **R7.** Do the public brief images follow the ruling, or reels only?
- **R8.** May Skill Brief v2 and CLAUDE.md's tier map be amended with a dated block? Confirm that in-app, store and push copy rules are untouched.
- **R9.** "40+ states and provinces" in captions and on cards: leave, or change to "42 states & provinces" everywhere?

**Item 2**
- **R10.** Is a phone-side daily reminder acceptable under "no scheduled jobs"? (It runs on the device, not a server.)
- **R11.** On a day with no boards (Daily Workflow not run), what does the Pro room get: nothing, or a fixed "no board today" card?
- **R12.** Confirm the minimum day = Pro brief + Free brief + one Free All-Day reel, and that a fallback reel built from the brief still is acceptable on the Page.
- **R13.** Evergreen reels: who writes them, how many, and may one run on a day that also has a board reel?
- **R14.** Stories: confirm drop. The operator turns off "share to story" when posting.

**Item 4**
- **R15.** Approve H3 (voice from frame 0 on card openers) and H6 (CTA text readable longer) as untested small changes?
- **R16.** Which kind gets the first opener trial, and may the Anchor intro be cut to 2 seconds or dropped on that kind?

**Item 5**
- **R17.** What is the real Subscribe URL for Pro? Config holds `facebook.com/groups/hitmasterzk`. If the Page subscription has its own link, it should replace this everywhere.
- **R18.** Add a link line to allday_pro, allday_free, verify, midday_pro and evening_pro captions when they go to the Page? Which link on each?

**Item 6**
- **R19.** Keyword and hashtag ruling for Page captions. Note: Caption v2 as built drops the public hashtags.

**Item 7**
- **R20.** Send one real per-post export file (any two weeks) so the column map and the match rate can be tested before the build.
- **R21.** Accept `reel_id` in place of `caption_meta_id`, and the five-rung match ladder?
- **R22.** Who fills `operator_shares`, and when?

**Item 8**
- **R23.** The operator's own word is needed to lift, for this build: the no-scheduled-posts rule (OPS-01), the handoff §I bar on a public-page reel lane, and the hold on X.
- **R24.** Which cuts go to YouTube and X: public cuts only (they remain tier 1), or the digit-visible cuts as on the Page?
- **R25.** Is a first comment on Page Reels required? If yes, Buffer's free plan is out.
- **R26.** Approve the one-week proof on the free tier before any paid plan?
- **R27.** May the fallback reel post with no tap on the day?

---

## 5. Handoff

- `assets/marketing/Reel_System_Handoff.txt` bumped **v7.39 → v7.40** (2026-12-12): one changelog block naming this order (MKT-93, Phase 0 reported, Item 8 included, nothing built) and the Item 0 documentation (BRAND-09), with the warning that the tier-1 sections of the body are stale for the Page until the 0.d rulings are executed.
- `MASTER_AUDIT.md`: BRAND-09 and MKT-93 added. Next MKT id 94; the ids in the build sequence above are proposals and are not reserved.
- Stopped here. No build starts before Ledger's rulings.

---

## ADDENDUM 2026-12-12 — Item 8: Instagram replaces X

Ledger update: Buffer's free plan is live with three channels — Facebook Page, YouTube, Instagram. X is not connected. Read every "X" in Item 8 as Instagram, with these differences (Buffer's API documentation, read 12/12):

- **Post type:** Instagram takes `type: reel` and requires `shouldShareToFeed`. Thumbnail is set only by `thumbnailOffset`.
- **Automatic publishing** works only for Business or Creator Instagram accounts. A personal account gets a phone notification instead of a post. Not determinable from here: which account type `hitmaster_app` is.
- **Limits:** reels 3 seconds to 15 minutes, 300 MB, 100 API posts per 24 hours. Every current reel fits.
- **First comment:** not available on reels through Buffer on any plan; same as the Page.
- **Content rule (R24):** Instagram carries the same digit-visible Pro and Free cuts as the Page. YouTube carries covered cuts only.
- **Standing repo note:** `constants/socialPlatforms.ts` marks Instagram `enabled:false` with "DO NOT ENABLE" (reason recorded there: Meta enforces across linked accounts, and the Page was de-recommended twice). R24 now allows Instagram; the flag is unchanged until MKT-104 builds.

