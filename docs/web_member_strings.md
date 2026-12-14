Member-facing strings on the classic app screens — for wording review
2026-12-14
This file lists the strings as they are in the code today. Nothing in the app was changed.

## How to read this file

- One table per screen. One row per string. Text is copied from the code, with placeholders such as `${n}` or `{pick.rank}` left as written.
- "(read aloud)" marks an accessibility label or hint that a screen reader speaks.
- Rule codes in the last column:
  - **B1** — the word "energy" in any form a user sees.
  - **B2** — a Signal Check line that gives advice or judges a number. **B2-other** — the same kind of advice line on another screen.
  - **B3** — a banned word as a whole word. **B3-near** — a close form of a banned word that the whole-word match misses (for example "strongest", "Unlock", "locked", "Hit" as a verb, "unplayed", "guarantees", "trending"). These are listed so the reviewer can decide; they are counted apart from B3.
  - **B4** — rank shown in a way other than "Posted 1st … 6th".
  - **B5** — Budget Planner: automatic weighting by rank or score, or a pay / return figure. **B5-other** — a pay figure on another screen.
  - **B6** — wording that implies a number is more or less likely to be drawn.
- Lines that are symbols only (an emoji, `✕`, `›`, `→`, `•  •  •`) are not listed.
- Shared pieces (the number card, the number detail sheet, Signal Check, the scope switch, the "last match" pill) are listed once, on the first screen that uses them. Later screens point back to them.
- Tier check in code: role `free` shows as "FREE", role `premium` as "PRO", role `admin` as "PLUS". Strings that only the admin role can reach are left out, except where noted.

---

## 1. Home cards

Files: `app/(tabs)/index.tsx`, `components/PickCard.tsx`, `components/SignalBar.tsx`, `components/EnergyMeter.tsx`, `components/PickExplainerModal.tsx`, `components/LockedPicksSummary.tsx`, `components/TrialOfferBanner.tsx`, `components/LastHitPill.tsx`, `components/DailyRecapCard.tsx`, `components/EnergySparkline.tsx`, `components/HitCard.tsx`, `components/HitBadge.tsx`, `components/HitCelebrationOverlay.tsx`, `components/FreshnessLine.tsx`, `components/ScopeSegment.tsx`, `components/DrawTicker.tsx`, `components/HeatCheckFAB.tsx`, `components/LoadingPhrase.tsx`, `components/RegenConfirmationModal.tsx`, `components/BrandMark.tsx`, `lib/theme/heat.ts`, `hooks/useEnergyBandHitRates.tsx`, `hooks/useDataIngestion.tsx` (regenerate messages), `app/(tabs)/_layout.tsx` (tab label).

### 1a. Home screen itself — `app/(tabs)/index.tsx`

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 1.1 | Tab bar label and tab title — app/(tabs)/_layout.tsx:155-156 | `Home` | fixed | |
| 1.2 | Tab bar icon label (read aloud) — app/(tabs)/_layout.tsx:49 | `${label} — new matches` | built from data: `Home — new matches` when the tab has a badge; otherwise `Home` | |
| 1.3 | Header title — index.tsx:788 | `Today's Signals ⚡` | fixed (word "Signals" is coloured) | |
| 1.4 | Header tier badge — index.tsx:795 | `Seeker` | built from data: role free → `Seeker`; role premium → `Oracle+ ♛`; role admin → `Mystic ♛` | B3: "Seeker" |
| 1.5 | Header tier badge — index.tsx:795 | `Oracle+ ♛` | see row above (role premium) | B3: "Oracle+" |
| 1.6 | Header tier badge — index.tsx:795 | `Mystic ♛` | see row above (admin role only) | B3: "Mystic" |
| 1.7 | Header day-count badge — index.tsx:799 | `🔥 {dailyStreak}d` | built from data: shown when the count of days opened in a row is above 0 | |
| 1.8 | Header day-count badge, second part — index.tsx:801 | `· next {nextStreakMilestone}` | built from data: next of 3, 7, 14, 30, 60, 90 above the current count; hidden past 90 | |
| 1.9 | Toast on open — index.tsx:359 | `❄️ Streak freeze used — your ${newStreak}-day streak is safe!` | built from data: shown when one missed day was covered | B3: "Streak", "streak" |
| 1.10 | Toast on open — index.tsx:365 | `🔥 3-day streak! Keep it going.` | built from data: count reaches 3 today | B3: "streak" |
| 1.11 | Toast on open — index.tsx:366 | `🔥 1 week streak!` | count reaches 7 | B3: "streak" |
| 1.12 | Toast on open — index.tsx:367 | `🔥 2 week streak!` | count reaches 14 | B3: "streak" |
| 1.13 | Toast on open — index.tsx:368 | `🔥 1 month streak — legend.` | count reaches 30 | B3: "streak" |
| 1.14 | Toast on open — index.tsx:369 | `🔥 60-day streak!` | count reaches 60 | B3: "streak" |
| 1.15 | Toast on open — index.tsx:370 | `🔥 90-day streak!` | count reaches 90 | B3: "streak" |
| 1.16 | Toast on open, fallback — index.tsx:371 | `🔥 ${newStreak}-day streak!` | fallback branch; cannot be reached with the six values above | B3: "streak" |
| 1.17 | Hero, left column number label — index.tsx:827 | `AVG ENERGY` | fixed. The number above it is the mean score of the unlocked numbers | B1: "ENERGY" |
| 1.18 | Hero, left column note — index.tsx:828 | `2 of 6` | built from data: free → `2 of 6`; otherwise `6 signals` | |
| 1.19 | Hero, left column note — index.tsx:828 | `6 signals` | see row above | |
| 1.20 | Hero, scope name — index.tsx:78, 829 | `☀️ Midday` | built from data: scope midday → `☀️ Midday`; evening → `🌙 Evening`; allday → `◈ All Day` | |
| 1.21 | Hero, scope name — index.tsx:78 | `🌙 Evening` | see row above | |
| 1.22 | Hero, scope name — index.tsx:78 | `◈ All Day` | see row above | |
| 1.23 | Hero, middle column label — index.tsx:834 | `MATCH TODAY` | built from data: count is 1 → `MATCH TODAY`; otherwise `MATCHES TODAY` | |
| 1.24 | Hero, middle column label — index.tsx:834 | `MATCHES TODAY` | see row above | |
| 1.25 | Hero, middle column note — index.tsx:835 | `verified against the draw results` | fixed | |
| 1.26 | Hero, right column label — index.tsx:841 | `NEXT DRAW` | fixed | |
| 1.27 | Hero, right column time — index.tsx:128 | `${hr}h ${mn}m` | built from data: an hour or more left → `${hr}h ${mn}m`; less → `${mn}m ${sc}s` | |
| 1.28 | Hero, right column time — index.tsx:128 | `${mn}m ${sc}s` | see row above | |
| 1.29 | Match banner title — index.tsx:858 | `ZK6 MATCH TODAY · {hitBanner.digits} in {hitBanner.jurisdiction}` | built from data: shown when a draw today matches an unlocked number | |
| 1.30 | Match banner second line — index.tsx:859 | `☀️ Midday · Straight match ✓` | built from data: session midday → `☀️ Midday`, otherwise `🌙 Evening`; then straight → `Straight match ✓`, otherwise `Match ✓` | |
| 1.31 | Match banner second line — index.tsx:859 | `🌙 Evening · Match ✓` | see row above | |
| 1.32 | No-match card title — index.tsx:867 | `Today's slate didn't match — here's what got close.` | fixed. Card shows when there is no match and a draw shared 2 of 3 digits with a number | B2-other: "here's what got close" (frames a miss as near) |
| 1.33 | No-match card body — index.tsx:869 | `Signal #{lossCard.pick.rank} ({lossCard.pick.combo}) shared 2 of 3 digits with {n} draw today: ${d.jurisdiction} ${d.session} (${d.result_digits}), ….` | built from data: `draw` when n is 1, else `draws`; up to 4 draws listed; ends `…` when more than 4, else `.` | B4: "Signal #{rank}" |
| 1.34 | No-match card footer — index.tsx:871 | `Tomorrow's slate will avoid recently-drawn box-sets.` | fixed | |
| 1.35 | Matches section title — index.tsx:878 | `🎯 TODAY'S MATCHES` | fixed | |
| 1.36 | Numbers section title — index.tsx:906 | `ZK6 PICKS` | fixed | |
| 1.37 | Numbers section pill — index.tsx:671 | `HIGH CONFIDENCE` | built from data: every number has score ≥ 70 → `HIGH CONFIDENCE`; 4 or 5 numbers ≥ 70 → `MEDIUM CONFIDENCE`; fewer → `LOW CONFIDENCE` | B2-other: judges the board good |
| 1.38 | Numbers section pill — index.tsx:672 | `MEDIUM CONFIDENCE` | see row above | B2-other: judges the board |
| 1.39 | Numbers section pill — index.tsx:673 | `LOW CONFIDENCE` | see row above | B2-other: judges the board bad |
| 1.40 | Line under the pill — index.tsx:673, 921 | `Thin slate — heavy cooldown overlap today` | shown only with `LOW CONFIDENCE` | B2-other: judges the board |
| 1.41 | Generate button — index.tsx:916 | `Generate` | built from data: shown when there are no numbers or while loading; `Generating…` while running | |
| 1.42 | Generate button — index.tsx:916 | `Generating…` | see row above | |
| 1.43 | Loading line in the numbers area — components/LoadingPhrase.tsx:6 | `⚡ Consulting the data oracle…` | built from data: one of 8 lines, rotating every 2.2 s | B3-near: "oracle" (lower case, not the tier name) |
| 1.44 | Loading line — LoadingPhrase.tsx:7 | `⚡ Sifting through historical draws…` | rotating | |
| 1.45 | Loading line — LoadingPhrase.tsx:8 | `⚡ Running cooldown checks…` | rotating | |
| 1.46 | Loading line — LoadingPhrase.tsx:9 | `⚡ Weighing 4 signal channels…` | rotating | |
| 1.47 | Loading line — LoadingPhrase.tsx:10 | `⚡ Filtering for box-set conviction…` | rotating | |
| 1.48 | Loading line — LoadingPhrase.tsx:11 | `⚡ Cross-checking yesterday's hits…` | rotating | B3: "hits" |
| 1.49 | Loading line — LoadingPhrase.tsx:12 | `⚡ Tuning rail constraints…` | rotating | |
| 1.50 | Loading line — LoadingPhrase.tsx:13 | `⚡ Picking from 1,000 candidates…` | rotating | |
| 1.51 | Toast when "Watch ad" is tapped — index.tsx:935 | `👁 Watch-to-unlock launches soon — upgrade for instant access` | fixed | B3-near: "unlock" |
| 1.52 | Free-tier box, line 1 — index.tsx:952 | `{n} of 6 signals hidden` | built from data: n = number of locked numbers (4 for free) | |
| 1.53 | Free-tier box, title — index.tsx:953 | `You saw the free tier` | fixed | |
| 1.54 | Free-tier box, body — index.tsx:954 | `Oracle+ unlocks the full K6 slate — plus the optimal straight order and deep analytics.` | fixed | B3: "Oracle+", "optimal"; B3-near: "unlocks" |
| 1.55 | Free-tier box, button — index.tsx:956 | `Upgrade · $9.99/mo ♛` | fixed | |
| 1.56 | Toast after regenerate — index.tsx:496 | `✓ Slate regenerated` | fixed (may be admin-only: regenerate succeeds only for the admin role) | |
| 1.57 | Message box title — index.tsx:979 | `Regenerate Slate` | fixed | |
| 1.58 | Message box body — hooks/useDataIngestion.tsx:708 | `Admin access required` | built from data: this is the message a non-admin gets after confirming Generate. Other messages in that function sit behind the admin check and are left out | |
| 1.59 | Message box body — index.tsx:501 | `Error: ${err.message}` | built from data: any thrown error text | |
| 1.60 | Message box body — hooks/useDataIngestion.tsx:934 | `Regeneration failed: ${raw}` | built from data: raw error text | |
| 1.61 | Message box button — index.tsx:981 | `Close` | fixed | |
| 1.62 | "More" sheet heading — index.tsx:234 | `More` | fixed | |
| 1.63 | "More" sheet section — index.tsx:239 | `Live data` | fixed | |
| 1.64 | "More" sheet action — index.tsx:244 | `Signal Check any combo` | fixed | |
| 1.65 | "More" sheet section — index.tsx:247 | `Engine` | fixed | |
| 1.66 | "More" sheet status line — index.tsx:250 | `⚡ ZK6 ${version} · ${boxRows} box rows · scope: ${scope}` | built from data: shown when the snapshot reports box rows; `version` defaults to `v2.0` | |
| 1.67 | "More" sheet status line — index.tsx:251 | `🔶 Sample data only — import draws in Results tab` | shown when the snapshot reports 0 box rows | |
| 1.68 | "More" sheet section — index.tsx:254 | `About` | fixed | |
| 1.69 | "More" sheet disclaimer — index.tsx:256 | `HitMaster signals are for analytical research only — not guarantees. Use responsibly.` | fixed | B3-near: "guarantees" |
| 1.70 | First-run screen 1 title — index.tsx:143 | `Welcome to HitMaster` | fixed | |
| 1.71 | First-run screen 1 body — index.tsx:143 | `Your daily numerical pattern analysis. The ZK6™ Engine analyzes years of public draw data to surface your highest-signal combinations.` | fixed | B2-other: "highest-signal combinations" |
| 1.72 | First-run button — index.tsx:143-145 | `Next →` | fixed | |
| 1.73 | First-run screen 2 title — index.tsx:144 | `Your Daily K6 Slate` | fixed | |
| 1.74 | First-run screen 2 body — index.tsx:144 | `Each morning your K6 Slate is powered by 3 signals — Energy, Momentum, and Pattern — ranked by Energy Score.` | fixed | B1: "Energy", "Energy Score"; B4: "ranked by Energy Score" |
| 1.75 | First-run screen 3 title — index.tsx:145 | `Join 2,400+ Members` | fixed | |
| 1.76 | First-run screen 3 body — index.tsx:145 | `Members across 18 states use HitMaster daily. Upgrade to Oracle+ to see all 6 signals.` | fixed | B3: "Oracle+" |
| 1.77 | First-run screen 4 title — index.tsx:146 | `Your free preview` | fixed. Screen is dropped when no numbers are loaded | |
| 1.78 | First-run screen 4 body — index.tsx:146 | `A preview of today's ZK6 signals — yours on the free tier. Oracle+ unlocks all 6.` | fixed | B3: "Oracle+"; B3-near: "unlocks" |
| 1.79 | First-run screen 4 button — index.tsx:146 | `See My Signals` | fixed | |
| 1.80 | First-run preview tile, rank — index.tsx:185 | `#{p.rank}` | built from data: the last two numbers on the board | B4: "#{rank}" |
| 1.81 | First-run preview tile, score — index.tsx:187 | `{p.energy}°` | built from data: score 0–100 with a degree sign | |
| 1.82 | First-run skip link — index.tsx:194 | `Skip` | fixed; shown from the second screen on | |
| 1.83 | Grid ("coffee") mode, stamp label — index.tsx:705 | `GENERATED · ET` | fixed | |
| 1.84 | Grid mode, stamp value — index.tsx:104, 706 | `${time} · ${date}` | built from data: board build time in upper case, e.g. `7:11 AM · AUG 19` | |
| 1.85 | Grid mode tile, rank — index.tsx:731 | `#{pick.rank}` | built from data: 1–6 | B4: "#{rank}" |
| 1.86 | Grid mode tile, match stamp — index.tsx:719 | `STRAIGHT MATCH` | built from data: straight match → `STRAIGHT MATCH`; box match → `MATCH` | |
| 1.87 | Grid mode tile, match stamp — index.tsx:719 | `MATCH` | see row above | |
| 1.88 | Grid mode tile, score line — index.tsx:755 | `ENERGY {pick.energy}` | built from data: unlocked tile | B1: "ENERGY" |
| 1.89 | Grid mode tile, locked line — index.tsx:757 | `♛ ORACLE+` | locked tile | B3: "ORACLE+" |

### 1b. Number card (list view) — `components/PickCard.tsx` and what it renders

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 1.90 | Locked card (read aloud) — PickCard.tsx:249 | `Signal ${pick.rank} locked — Oracle+ only` | built from data | B3: "Oracle+"; B3-near: "locked"; B4: "Signal {rank}" |
| 1.91 | Locked card hint (read aloud) — PickCard.tsx:250 | `Double tap to upgrade and unlock all 6 signals.` | fixed | B3-near: "unlock" |
| 1.92 | Locked card, rank badge — PickCard.tsx:238 | `#{pick.rank}` | built from data | B4: "#{rank}" |
| 1.93 | Locked card title — PickCard.tsx:252 | `♛ Signal #{pick.rank} — Oracle+` | built from data | B3: "Oracle+"; B4: "Signal #{rank}" |
| 1.94 | Locked card badge — PickCard.tsx:254 | `UPGRADE TO ORACLE+` | fixed | B3: "ORACLE+" |
| 1.95 | Card (read aloud) — PickCard.tsx:283 | ``Signal ${pick.rank}, combo ${digits}, energy ${pick.energy} ${heat.label}, match — straight ${pick.hitResult}`` | built from data: `heat.label` is one of the five score words (see the score-word row below); the match part is added only on a matched card, with `straight` or `box` | B1: "energy"; B3: "HOT" (when score is 65–79); B4: "Signal {rank}" |
| 1.96 | Card hint (read aloud) — PickCard.tsx:284 | `Double tap to open signal details. Long press to share.` | fixed. (Long press in code saves the number to a list; it does not share) | |
| 1.97 | Match banner on card — PickCard.tsx:290 | `⭐ STRAIGHT MATCH` | built from data: straight → `⭐ STRAIGHT MATCH`; box → `🎯 BOX MATCH`; then ` — ${pick.hitResult}` when the drawn digits are known | |
| 1.98 | Match banner on card — PickCard.tsx:290 | `🎯 BOX MATCH` | see row above | |
| 1.99 | Banner on card — PickCard.tsx:298 | `🔥 STRONG SIGNAL — Energy {pick.energy}/100` | built from data: shown when score ≥ 85 and the card has no match | B1: "Energy"; B3: "STRONG"; B2-other: judges the number good |
| 1.100 | Rank badge — PickCard.tsx:126, 314 | `🥇` | built from data: rank 1 → `🥇`; rank 2 → `🥈`; rank 3 → `🥉`; rank 4–6 → `#{pick.rank}` | B4: medal for rank |
| 1.101 | Rank badge — PickCard.tsx:126 | `🥈` | see row above | B4: medal for rank |
| 1.102 | Rank badge — PickCard.tsx:126 | `🥉` | see row above | B4: medal for rank |
| 1.103 | Rank badge — PickCard.tsx:318 | `#{pick.rank}` | see row above (rank 4–6) | B4: "#{rank}" |
| 1.104 | Label over the digits — PickCard.tsx:327 | `⚡ Best Straight` | fixed | B3: "Best" |
| 1.105 | Line under the digits — PickCard.tsx:344 | `Box: {pick.comboSet}` | built from data: e.g. `Box: {1,4,7}` | |
| 1.106 | Build time line — PickCard.tsx:351-353 | `Generated ${genTime} · ${scopeLabel} scope` | built from data: time like `7:11 AM ET`; scope label `Midday`, `Evening` or `All Day` (PickCard.tsx:57); either half can be missing | |
| 1.107 | "Why" box label — PickCard.tsx:361 | `WHY THIS SIGNAL` | fixed | |
| 1.108 | "Why" box text — PickCard.tsx:70 | `⚡ Signal synergy: Multiple indicators aligned` | built from data: shown when the number carries the `synergy` flag (not set by the Home or Slates screens today) | B2-other: judges the number |
| 1.109 | "Why" box text — PickCard.tsx:73 | `high energy` | built from data: added when BOX reading ≥ 0.65. Parts are joined with ` · ` | B1: "energy" |
| 1.110 | "Why" box text — PickCard.tsx:74 | `pair momentum surging` | added when PBURST reading ≥ 0.65 | B6: "surging" describes a pair reading as rising |
| 1.111 | "Why" box text — PickCard.tsx:75 | `strong digit pattern` | added when CO reading ≥ 0.65 | B3: "strong" |
| 1.112 | "Why" box text — PickCard.tsx:76 | `overdue (${pick.drawsSince}d)` | added when draws since last match > 200 | B3: "overdue"; B6: "overdue" describes the number |
| 1.113 | "Why" box text — PickCard.tsx:77 | `Multiple signals converging on this combo` | shown when none of the four parts above applies | |
| 1.114 | Small chips row — PickCard.tsx:262 | `BOX` | fixed label; chip is lit when BOX reading ≥ 0.65 | |
| 1.115 | Small chips row — PickCard.tsx:263 | `MB` | fixed label for PBURST; lit when ≥ 0.65 | |
| 1.116 | Small chips row — PickCard.tsx:264 | `CO` | fixed label; lit when ≥ 0.65 | |
| 1.117 | Small chips row — PickCard.tsx:265 | `DGC` | fixed label; lit when ≥ 0.65 | |
| 1.118 | Small chips row, count — PickCard.tsx:374 | `{n}/{4} signals converging` | built from data: n = how many of the four readings are ≥ 0.65 | |
| 1.119 | Stats row, first value — PickCard.tsx:383 | `—` | built from data: draws-since unknown → `—`; 0 → `Recent`; ≥ 500 → `Cold`; otherwise the number | |
| 1.120 | Stats row, first value — PickCard.tsx:385 | `Recent` | see row above | |
| 1.121 | Stats row, first value — PickCard.tsx:387 | `Cold` | see row above | B3: "Cold" |
| 1.122 | Stats row, first label — PickCard.tsx:390 | `draws ago` | fixed | |
| 1.123 | Stats row, second value — PickCard.tsx:394 | `{pick.timesDrawn}×` | built from data: shown when above 0 | |
| 1.124 | Stats row, second label — PickCard.tsx:395 | `all-time matches` | fixed | |
| 1.125 | Stats row, third label — PickCard.tsx:401 | `energy` | fixed; the value above it is the score | B1: "energy" |
| 1.126 | Tag — PickCard.tsx:410 | `{pick.multiplicity}` | built from data: `singles`, `doubles` or `triples` as stored in the snapshot | |
| 1.127 | Tag — PickCard.tsx:415 | `⚡ SUPER SIGNAL` | built from data: shown with the `synergy` flag (not set today) | B2-other: judges the number good |
| 1.128 | Tag — PickCard.tsx:420 | `Pair {pick.topPair}` | built from data | |
| 1.129 | Tag — PickCard.tsx:425 | `Limited data` | shown when times drawn is 0 or missing | |
| 1.130 | Reading bar label — PickCard.tsx:430 | `BOX` | fixed; value shown as 0–100 | |
| 1.131 | Reading bar label — PickCard.tsx:431 | `PBURST` | fixed | |
| 1.132 | Reading bar label — PickCard.tsx:432 | `CO` | fixed | |
| 1.133 | Reading bar label — PickCard.tsx:433 | `DGC` | fixed | |
| 1.134 | Reading bar (read aloud) — components/SignalBar.tsx:33 | `${label} signal` | built from data: `BOX signal`, `PBURST signal`, `CO signal`, `DGC signal` | |
| 1.135 | Reading bar value (read aloud) — SignalBar.tsx:34 | `${valuePct} of 100` | built from data | |
| 1.136 | Draws-since line — PickCard.tsx:84 | `Fresh match ✓` | built from data: hidden when draws-since is unknown, ≥ 500, or times drawn is 0; draws-since < 30 → `Fresh match ✓`; > 200 → `Overdue ⚠`; otherwise `Building pressure` | |
| 1.137 | Draws-since line, detail — PickCard.tsx:84 | `Matched ${ds} draws ago` | with `Fresh match ✓` | |
| 1.138 | Draws-since line — PickCard.tsx:85 | `Overdue ⚠` | see two rows above | B3: "Overdue"; B6: "Overdue" describes the number |
| 1.139 | Draws-since line, detail — PickCard.tsx:85 | `${ds} draws without a match` | with `Overdue ⚠` | |
| 1.140 | Draws-since line — PickCard.tsx:86 | `Building pressure` | see three rows above (30–200 draws) | B3: "pressure"; B6: "Building pressure" describes the number |
| 1.141 | Draws-since line, detail — PickCard.tsx:86 | `${ds} draws since last match` | with `Building pressure` | |
| 1.142 | Dots beside the bar — PickCard.tsx:458 | `+{pick.timesDrawn - 5}` | built from data: shown when times drawn > 5 | |
| 1.143 | Score ring, word under it — components/EnergyMeter.tsx:132, lib/theme/heat.ts:51-55 | `ON FIRE` | built from data, the score word: score ≥ 90 → `ON FIRE`; ≥ 80 → `BLAZING`; ≥ 65 → `HOT`; ≥ 45 → `WARM`; below 45 → `COOL` | B2-other: judges the number |
| 1.144 | Score ring word — heat.ts:52 | `BLAZING` | see row above | B2-other: judges the number |
| 1.145 | Score ring word — heat.ts:53 | `HOT` | see row above | B3: "HOT" |
| 1.146 | Score ring word — heat.ts:54 | `WARM` | see row above | B2-other: judges the number |
| 1.147 | Score ring word — heat.ts:55 | `COOL` | see row above | B2-other: judges the number; B3-near: "COOL" (not "cold") |
| 1.148 | Score ring (read aloud) — EnergyMeter.tsx:83 | `Energy: ${value}, ${label}` | built from data: label is the score word | B1: "Energy"; B3: "HOT" (65–79) |
| 1.149 | Score ring value (read aloud) — EnergyMeter.tsx:84 | `${value} of 100, ${label}` | built from data | B3: "HOT" (65–79) |
| 1.150 | Hint under the ring — PickCard.tsx:471 | `tap ↗` | fixed | |
| 1.151 | Past-record footer — PickCard.tsx:483-485 | `{bandStat.total} picks at {bandKey} energy hit {rate}% historically` | built from data: shown when the band has ≥ 50 rows in `daily_intelligence` over 60 days. Band (useEnergyBandHitRates.tsx:22-26): score ≥ 90 → `90-100`; ≥ 80 → `80-89`; ≥ 70 → `70-79`; ≥ 60 → `60-69`; below → `<60` | B1: "energy"; B3-near: "hit" (verb); B6: a past match rate tied to the number's score |
| 1.152 | Past-record footer (read aloud) — PickCard.tsx:479 | `Verified by historical record: ${bandStat.total} picks at ${bandKey} energy hit ${rate} percent of the time.` | built from data | B1: "energy"; B3-near: "hit" (verb); B6: "hit … percent of the time" |
| 1.153 | Bottom row — PickCard.tsx:110, 114 | `Last match: ${date}` | built from data: date like `Aug 19, 2026`; `Last match: Unknown` if the date cannot be read | |
| 1.154 | Bottom row — PickCard.tsx:110, 116 | `Last match: Unknown` | see row above | |
| 1.155 | Bottom row button — PickCard.tsx:502 | `❓ Why this signal?` | fixed | |
| 1.156 | Bottom row button (read aloud) — PickCard.tsx:500 | `How was signal ${digits} made? Opens explainer.` | built from data | |
| 1.157 | Bottom row button — PickCard.tsx:511 | `📤 Share` | fixed | |
| 1.158 | Bottom row button (read aloud) — PickCard.tsx:509 | `Share pick ${digits}` | built from data | |
| 1.159 | Share text, line 1 — PickCard.tsx:225 | `🎯 Today's ZK6 signal: ${digits} (Energy ${pick.energy}/100)` | built from data | B1: "Energy" |
| 1.160 | Share text, line 2 — PickCard.tsx:226 | `Powered by HitMaster ZK6™ Intelligence` | fixed | |
| 1.161 | Share text, line 3 — PickCard.tsx:227 | `Get your daily signals: hitmaster.app` | fixed | |
| 1.162 | Share text, line 4 — PickCard.tsx:228 | `#HitMaster #ZK6 #DataIntelligence` | fixed | |
| 1.163 | Alert after share — PickCard.tsx:229 | `Copied to clipboard` | shown when sharing falls back to copy | |
| 1.164 | Alert after share, body — PickCard.tsx:229 | `Sharing is unavailable here — the text is on your clipboard.` | fixed | |
| 1.165 | Saved-list name made on long press — PickCard.tsx:205 | `My Numbers` | fixed; shows later in the Number Book | |
| 1.166 | Saved-list note made on long press — PickCard.tsx:217 | `ZK6 Pick #${pick.rank} · ${date} ${scope}` | built from data; shows later in the Number Book | B4: "Pick #{rank}" |

### 1c. "Why this signal?" sheet — `components/PickExplainerModal.tsx`

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 1.167 | Close button (read aloud) — PickExplainerModal.tsx:136 | `Close explainer` | fixed | |
| 1.168 | Title — PickExplainerModal.tsx:151 | `How this signal was made` | fixed | |
| 1.169 | Score pill label — PickExplainerModal.tsx:157 | `energy` | fixed; the number above it is the score | B1: "energy" |
| 1.170 | Summary line — PickExplainerModal.tsx:38 | `${setStr} is matching more often than average across recent history — the strongest signal driving this pick.` | built from data: the summary is chosen by which of the four readings is highest. Highest BOX → this line | B6: "matching more often than average"; B3-near: "strongest" |
| 1.171 | Summary line — PickExplainerModal.tsx:40 | `The digit pairs in ${combo} are showing momentum lately — recent draws are clustering around these pairs.` | highest PBURST | B6: "showing momentum lately" describes pairs |
| 1.172 | Summary line — PickExplainerModal.tsx:42 | `${combo}'s digits co-occur in observed draws at an above-average rate across the historical record.` | highest CO | B6: "above-average rate" describes pairs |
| 1.173 | Summary line — PickExplainerModal.tsx:44 | `${combo}'s signal stays consistent across multiple time horizons (week / month / year) — it's not a one-window fluke.` | highest DGC | B2-other: "not a one-window fluke" judges the number |
| 1.174 | Section label — PickExplainerModal.tsx:163 | `SIGNAL BREAKDOWN` | fixed | |
| 1.175 | Reading name — PickExplainerModal.tsx:108 | `Energy` | fixed; this is the BOX reading | B1: "Energy" |
| 1.176 | Reading note — PickExplainerModal.tsx:108 | `how often this box-set hits` | fixed | B3: "hits" (verb form) |
| 1.177 | Reading name — PickExplainerModal.tsx:109 | `Pair Momentum` | fixed; PBURST | |
| 1.178 | Reading note — PickExplainerModal.tsx:109 | `recent drawing of these pairs` | fixed | |
| 1.179 | Reading name — PickExplainerModal.tsx:110 | `Co-occurrence` | fixed; CO | |
| 1.180 | Reading note — PickExplainerModal.tsx:110 | `digits drawing together` | fixed | |
| 1.181 | Reading name — PickExplainerModal.tsx:111 | `Consistency` | fixed; DGC | |
| 1.182 | Reading note — PickExplainerModal.tsx:111 | `signal stability across time` | fixed | |
| 1.183 | Reading value — PickExplainerModal.tsx:169 | `{n}%` | built from data: reading × 100, rounded | |
| 1.184 | Section label — PickExplainerModal.tsx:181 | `RECENT HISTORY` | shown when either line below exists | |
| 1.185 | History line — PickExplainerModal.tsx:50 | `⚡ Drew today — the engine flags this for residual pressure.` | built from data: draws-since is 0 → this line; 1 → `⏱ Last drew yesterday`; 2–6 → `⏱ Last drew ${n} draws ago`; 7–29 → `⏱ Last drew about ${n} week(s) ago`; 30–364 → `⏱ Last drew about ${n} month(s) ago`; 365 or more → the "over a year" line | B3: "pressure"; B6: "residual pressure" |
| 1.186 | History line — PickExplainerModal.tsx:51 | `⏱ Last drew yesterday` | see row above. (The value is a count of draws, not days) | |
| 1.187 | History line — PickExplainerModal.tsx:52 | `⏱ Last drew ${pick.drawsSince} draws ago` | see above | |
| 1.188 | History line — PickExplainerModal.tsx:53 | `⏱ Last drew about ${n} week${s} ago` | see above; `week` when n is 1, else `weeks` | |
| 1.189 | History line — PickExplainerModal.tsx:54 | `⏱ Last drew about ${n} month${s} ago` | see above; `month` when n is 1, else `months` | |
| 1.190 | History line — PickExplainerModal.tsx:55 | `⏱ Hasn't drawn in over a year — strong overdue pressure` | see above | B3: "strong", "overdue", "pressure"; B6: "strong overdue pressure" |
| 1.191 | History line — PickExplainerModal.tsx:60 | `📊 Hit 1× across the historical record` | built from data: times drawn is 1 | B3-near: "Hit" |
| 1.192 | History line — PickExplainerModal.tsx:61 | `📊 Hit ${pick.timesDrawn}× across the historical record` | times drawn above 1 | B3-near: "Hit" |
| 1.193 | History sub-line — PickExplainerModal.tsx:186 | `~Expected every {n} draws based on rate` | built from data: n = 365 ÷ times drawn, rounded | B6: "Expected every … draws" |
| 1.194 | Section label — PickExplainerModal.tsx:192 | `WHY IT MADE THE SLATE` | fixed | |
| 1.195 | Rail text — PickExplainerModal.tsx:194 | `The engine scored every 3-digit combo, ranked by weighted signal sum, and ran rail filters:` | fixed | |
| 1.196 | Rail bullet — PickExplainerModal.tsx:195 | `•  Removed combos that already matched today` | fixed | |
| 1.197 | Rail bullet — PickExplainerModal.tsx:196 | `•  Removed combos that drew yesterday (cooldown)` | fixed | |
| 1.198 | Rail bullet — PickExplainerModal.tsx:197 | `•  Capped how many singles / doubles / triples can stack on the slate` | fixed | |
| 1.199 | Rail text — PickExplainerModal.tsx:198 | `{pick.combo} survived all six selection passes.` | built from data | |
| 1.200 | Footer — PickExplainerModal.tsx:201 | `ZK6 v2.0 · weighted signals: BOX / PBURST / CO / DGC` | fixed | |

### 1d. Other Home pieces

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 1.201 | Brand image (read aloud) — components/BrandMark.tsx:39 | `HitMaster` | fixed | |
| 1.202 | Header sub-line — components/FreshnessLine.tsx:60, 64 | `ZK6 ${ZK6_ENGINE_VERSION}` | built from data: no snapshot, or no build time → version only | |
| 1.203 | Header sub-line — FreshnessLine.tsx:70 | `🟡 Engine inputs last refreshed ${ago}` | built from data: snapshot date is before today; `ago` is `${hours}h ago` under 24 h, `${days}d ago` after, or `earlier` | |
| 1.204 | Header sub-line — FreshnessLine.tsx:74 | `${versionLabel} · slate generated ${t}` | built from data: today's snapshot; time like `11:43 AM ET`. The same text is read aloud (FreshnessLine.tsx:80) | |
| 1.205 | Scope switch — components/ScopeSegment.tsx:28 | `☀️ Midday` | fixed set of three | |
| 1.206 | Scope switch — ScopeSegment.tsx:29 | `🌙 Evening` | fixed | |
| 1.207 | Scope switch — ScopeSegment.tsx:30 | `◈ All Day` | fixed | |
| 1.208 | Scope switch (read aloud) — ScopeSegment.tsx:63 | `${SCOPE_LABELS[sc]} scope, selected` | built from data: `, selected` only on the active one | |
| 1.209 | Last-match pill label — components/LastHitPill.tsx:113 | `LAST MATCH` | fixed. Pill shows only when there was a match in the last 7 days | |
| 1.210 | Last-match pill detail — LastHitPill.tsx:115 | `· {hit.hit_state} · {when}` | built from data: state code or `??`; when = `today`, `yesterday` or `${daysAgo}d ago` | |
| 1.211 | Last-match pill tag — LastHitPill.tsx:102 | `STRAIGHT` | built from data: straight → `STRAIGHT`; otherwise `BOX` | |
| 1.212 | Last-match pill tag — LastHitPill.tsx:102 | `BOX` | see row above | |
| 1.213 | Last-match pill (read aloud) — LastHitPill.tsx:109 | `Last match: ${hit.combo} in ${hit.hit_state} ${when}. Tap to open verified track record.` | built from data | |
| 1.214 | Evening card, no-match day, label — components/DailyRecapCard.tsx:91 | `🌙 DAY'S DONE` | built from data: card shows only after 8 PM ET; this branch when today has 0 matches | |
| 1.215 | Evening card, no-match day, line — DailyRecapCard.tsx:95 | `0 verified hits today` | fixed | B3: "hits" |
| 1.216 | Evening card, last line (both branches) — DailyRecapCard.tsx:97, 134 | `Tomorrow's slate is fresh after the evening import lands.` | fixed | |
| 1.217 | Evening card, no-match day (read aloud) — DailyRecapCard.tsx:87 | `Day's done. Tap to see recent track record.` | fixed | |
| 1.218 | Evening card, match day, label — DailyRecapCard.tsx:123 | `📊 TODAY'S RECAP` | shown after 8 PM ET when today has a match | |
| 1.219 | Evening card, match day, line 1 — DailyRecapCard.tsx:127-129 | `{n} verified matches today · ⭐ {straightCount} straight · 🎯 {boxCount} box` | built from data: `match` when n is 1; each `·` part shown only when its count is above 0 | |
| 1.220 | Evening card, match day, line 2 — DailyRecapCard.tsx:132 | `Top: {top.combo} STRAIGHT in {top.hit_state} {top.hit_session}` | built from data: a straight is preferred, then the latest session; `STRAIGHT` or `BOX`; state or `??` | B3: "Top" |
| 1.221 | Evening card, match day (read aloud) — DailyRecapCard.tsx:119 | `Today's recap: ${hits.length} matches. Tap for full track record.` | built from data | |
| 1.222 | 30-day chart label — components/EnergySparkline.tsx:61 | `30-DAY ENERGY · ${scopeLabel}` | built from data: scope label as in the hero; chart shows with 2 or more days of data | B1: "ENERGY" |
| 1.223 | 30-day chart figures — EnergySparkline.tsx:63-65 | `today {stats.today} · avg {stats.avg}` | built from data | |
| 1.224 | 30-day chart, empty — EnergySparkline.tsx:34 | `Not enough history yet to plot energy trend.` | fixed; cannot show from Home because Home hides the chart under 2 days | B1: "energy"; B3: "trend" |
| 1.225 | Match row badge — components/HitBadge.tsx:47 | `⭐ STRAIGHT` | built from data: straight → `⭐ STRAIGHT`; box → `🎯 BOX` | |
| 1.226 | Match row badge — HitBadge.tsx:47 | `🎯 BOX` | see row above | |
| 1.227 | Match row badge (read aloud) — HitBadge.tsx:44 | `${type} match` | built from data: `straight match` or `box match` | |
| 1.228 | Match row (read aloud) — components/HitCard.tsx:51 | `${combo} ${hitType} match in ${hitState} ${hitSession}` | built from data: state and session parts are optional | |
| 1.229 | Match row detail — HitCard.tsx:57-58 | `{hitState} · ☀️` | built from data: state code, then `☀️` for midday or `🌙` for evening | |
| 1.230 | Free-tier match banner title — components/TrialOfferBanner.tsx:33 | `🎯 Your free signal #{pickRank} just matched` | built from data: shown to a free user when a visible number matched today | B4: "signal #{rank}" |
| 1.231 | Free-tier match banner close (read aloud) — TrialOfferBanner.tsx:34 | `Dismiss trial offer` | fixed | |
| 1.232 | Free-tier match banner body — TrialOfferBanner.tsx:39 | `{pickCombo} {typeLabel} match verified today. The full K6 slate has 4 more signals just like it.` | built from data: typeLabel is `straight` or `box` | B2-other: "4 more signals just like it" implies the hidden numbers are as good |
| 1.233 | Free-tier match banner button — TrialOfferBanner.tsx:42 | `Try Oracle+ 5 days free →` | fixed | B3: "Oracle+" |
| 1.234 | Hidden-numbers box title — components/LockedPicksSummary.tsx:29 | `{lockedPicks.length} HIDDEN PICKS` | built from data: 4 for a free user | |
| 1.235 | Hidden-numbers box sub-title — LockedPicksSummary.tsx:30 | `Top-ranked · Oracle+ only` | fixed | B3: "Oracle+"; B3-near: "Top-ranked"; B4: "Top-ranked" |
| 1.236 | Hidden-numbers box row rank — LockedPicksSummary.tsx:34 | `#{p.rank}` | built from data: 1–4 for a free user | B4: "#{rank}" |
| 1.237 | Hidden-numbers box row button — LockedPicksSummary.tsx:42 | `👁 Watch ad` | fixed | |
| 1.238 | Hidden-numbers box row button (read aloud) — LockedPicksSummary.tsx:40 | `Watch ad to unlock signal ${p.rank}` | built from data | B3-near: "unlock"; B4: "signal {rank}" |
| 1.239 | Hidden-numbers box link — LockedPicksSummary.tsx:47 | `♛ Or upgrade for full access →` | fixed | |
| 1.240 | Match pop-up title — components/HitCelebrationOverlay.tsx:106 | `MATCH!` | fixed. Pop-up shows once a day on the first open after a match | |
| 1.241 | Match pop-up detail — HitCelebrationOverlay.tsx:108 | `Pick #{rank} · {jurisdiction} {sessIcon} · {typeText}` | built from data: icon `☀️`, `🌙` or `◈`; typeText `Straight ✓` or `Box ✓` | B4: "Pick #{rank}" |
| 1.242 | Match pop-up button — HitCelebrationOverlay.tsx:110 | `Tell your friends ✨` | fixed | |
| 1.243 | Match pop-up button — HitCelebrationOverlay.tsx:113 | `Awesome` | fixed | |
| 1.244 | Match pop-up share text — HitCelebrationOverlay.tsx:79 | `🎯 Pattern verified on HitMaster — signal #${rank} was ${digits}, matched today in ${jurisdiction} ${sessLabel} (${typeLabel}). Try the app: https://hitmaster.app` | built from data: sessLabel `Midday` or `Evening`; typeLabel `STRAIGHT MATCH` or `MATCH` | B4: "signal #{rank}" |
| 1.245 | Round button, bottom right — components/HeatCheckFAB.tsx:24 | `Check` | fixed (with a 🔥 icon) | |
| 1.246 | Round button (read aloud) — HeatCheckFAB.tsx:19 | `Signal check any number` | fixed | |
| 1.247 | Round button hint (read aloud) — HeatCheckFAB.tsx:20 | `Opens a panel to check the energy and match history of any 3-digit combo.` | fixed | B1: "energy" |
| 1.248 | Draw clock label — components/DrawTicker.tsx:152 | `NEXT DRAW` | fixed. Shown in the "More" sheet on Home and on the Slates "Matches" tab | |
| 1.249 | Draw clock name — DrawTicker.tsx:17-88, 153 | `{next.label}` | built from data: a fixed table of 71 names, each a state code plus `Morning`, `Midday`, `Day`, `Evening` or `Night` (e.g. `TN Morning`, `TX Day`, `NY Evening`, `TX Night`); `—` when none | |
| 1.250 | Draw clock time — DrawTicker.tsx:154 | `{next.time} ET` | built from data: time from the same table | |
| 1.251 | Draw clock countdown — DrawTicker.tsx:118-123, 157 | `00:00:00` | built from data: `HH:MM:SS` | |
| 1.252 | Draw clock second row label — DrawTicker.tsx:162 | `UP NEXT ` | fixed | |
| 1.253 | Draw clock second row item — DrawTicker.tsx:165 | `☀️ {d.label} {d.time}` | built from data: `🌙` for evening draws | |
| 1.254 | Generate confirm box title — components/RegenConfirmationModal.tsx:34 | `↻ Regenerate Slate` | built from data: no match recorded yet → this; a match recorded → `⚠️ SLATE LOCKED` | |
| 1.255 | Generate confirm box title — RegenConfirmationModal.tsx:34 | `⚠️ SLATE LOCKED` | see row above | B3-near: "LOCKED" |
| 1.256 | Generate confirm box body — RegenConfirmationModal.tsx:40 | `This will recalculate all picks for the ${SCOPE} scope based on the latest available data.` | not locked | |
| 1.257 | Generate confirm box body — RegenConfirmationModal.tsx:39 | `A hit has already been recorded for ${SCOPE} today. Overwriting this slate will invalidate historical statistics and ROI tracking.` | locked | B3-near: "hit" (singular); note "ROI tracking" (a return term) |
| 1.258 | Generate confirm box field label — RegenConfirmationModal.tsx:46 | `Type FORCE to overwrite:` | locked | |
| 1.259 | Generate confirm box field hint — RegenConfirmationModal.tsx:49 | `FORCE` | locked | |
| 1.260 | Generate confirm box button — RegenConfirmationModal.tsx:60 | `Cancel` | fixed | |
| 1.261 | Generate confirm box button — RegenConfirmationModal.tsx:71 | `Confirm` | built from data: not locked → `Confirm`; locked → `Force Regen` | |
| 1.262 | Generate confirm box button — RegenConfirmationModal.tsx:71 | `Force Regen` | see row above | |

---

## 2. Number detail (INTEL / PAIRS / ACTION)

Files: `components/PickDetailModal.tsx`, `components/pickVisuals.tsx`, `components/HitReplay.tsx`, `lib/hitToPickItem.ts`, `lib/theme/heat.ts`. `heatTier` and `heatLabelDetailed` live in `lib/theme/heat.ts` (not `lib/heat.ts`). `components/ReelPromoPanel.tsx` draws an image only and returns nothing outside reel capture; it has no text.

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 2.1 | Header rank badge — PickDetailModal.tsx:588 | `#{pick.rank ?? 1}` | built from data | B4: "#{rank}" |
| 2.2 | Header title — PickDetailModal.tsx:590 | `PICK #{pick.rank ?? 1}  ·  ZK6` | built from data | B4: "PICK #{rank}" |
| 2.3 | Match stamp over the digits — PickDetailModal.tsx:625 | `STRAIGHT MATCH` | built from data: straight → `STRAIGHT MATCH`; box → `MATCH`; shown only for a matched number | |
| 2.4 | Match stamp — PickDetailModal.tsx:625 | `MATCH` | see row above | |
| 2.5 | Match stamp third line — lib/hitToPickItem.ts:56-72 | `${M}/${D} ${state} ${session}` | built from data: e.g. `6/3 NC Midday`; session word is `Morning`, `Midday`, `Evening`, `Night` or `All Day` (hitToPickItem.ts:43-49) | |
| 2.6 | Score ring centre label — components/pickVisuals.tsx:98 | `ENERGY` | fixed; the number above it is the score | B1: "ENERGY" |
| 2.7 | Word under the score ring — PickDetailModal.tsx:645, lib/theme/heat.ts:27-31, 45 | `ON FIRE` | built from data, same five score words: score ≥ 90 → `ON FIRE`; ≥ 80 → `BLAZING`; ≥ 65 → `HOT`; ≥ 45 → `WARM`; below 45 → `COOL` | B2-other: judges the number |
| 2.8 | Word under the score ring — heat.ts:28 | `BLAZING` | see row above | B2-other: judges the number |
| 2.9 | Word under the score ring — heat.ts:29 | `HOT` | see row above | B3: "HOT" |
| 2.10 | Word under the score ring — heat.ts:30 | `WARM` | see row above | B2-other: judges the number |
| 2.11 | Word under the score ring — heat.ts:31 | `COOL` | see row above | B2-other: judges the number; B3-near: "COOL" |
| 2.12 | Label over the digits — PickDetailModal.tsx:650 | `⚡ BEST STRAIGHT` | fixed | B3: "BEST" |
| 2.13 | Digit position labels — PickDetailModal.tsx:663 | `P{i + 1}` | built from data: `P1`, `P2`, `P3` | |
| 2.14 | Right badge label — PickDetailModal.tsx:672 | `BOX SET` | fixed | |
| 2.15 | Right badge scope — PickDetailModal.tsx:675 | `{scope.toUpperCase()}` | built from data: `MIDDAY`, `EVENING` or `ALLDAY` | |
| 2.16 | Time strip label — PickDetailModal.tsx:686 | `Generated` | fixed; followed by the date and time, or `—` | |
| 2.17 | Tab label — PickDetailModal.tsx:132 | `INTEL` | fixed | |
| 2.18 | Tab label — PickDetailModal.tsx:133 | `PAIRS` | fixed | |
| 2.19 | Tab label — PickDetailModal.tsx:134 | `ACTION` | fixed | |
| 2.20 | INTEL: band label — PickDetailModal.tsx:330 | `ENERGY PERCENTILE` | fixed; value shown as `{score}%` | B1: "ENERGY" |
| 2.21 | INTEL: section title — PickDetailModal.tsx:340 | `SIGNAL BREAKDOWN` | fixed | |
| 2.22 | INTEL: reading tile — PickDetailModal.tsx:342 | `ENERGY` | fixed; this is the BOX reading, value `{n}%` | B1: "ENERGY" |
| 2.23 | INTEL: reading tile — PickDetailModal.tsx:343 | `MOMO` | fixed; PBURST | |
| 2.24 | INTEL: reading tile — PickDetailModal.tsx:344 | `PATTERN` | fixed; CO | |
| 2.25 | INTEL: reading tile — PickDetailModal.tsx:345 | `CONSIST` | fixed; DGC | |
| 2.26 | INTEL: section title — PickDetailModal.tsx:351 | `WHY THIS ORDER` | fixed | |
| 2.27 | INTEL: pair row label — PickDetailModal.tsx:354, 361 | `Front pair  ${pair}` | built from data: three rows, `Front pair`, `Back pair`, `Split pair`, each followed by two digits and a `{score}%` | |
| 2.28 | INTEL: pair row label — PickDetailModal.tsx:355 | `Back pair  ${pair}` | see row above | |
| 2.29 | INTEL: pair row label — PickDetailModal.tsx:356 | `Split pair  ${pair}` | see row above | |
| 2.30 | INTEL: pair row text — PickDetailModal.tsx:363 | `${pair} leads this pick's ${pos}-position pairs in the 1-year dataset` | built from data: pair score ≥ 70 → this; 40–69 → the "supporting weight" line; below 40 → the "quiet" line. `pos` is `front`, `back` or `split`. For a free user the pair scores are not fetched, so every row reads as the "quiet" line at 0% | |
| 2.31 | INTEL: pair row text — PickDetailModal.tsx:364 | `${pair} carries supporting weight in the ${pos} position` | see row above | |
| 2.32 | INTEL: pair row text — PickDetailModal.tsx:365 | `${pair} is quiet in the ${pos} position — the order leans on the other pairs` | see row above | |
| 2.33 | INTEL: section title — PickDetailModal.tsx:373 | `RESOLVED IN  ·  LAST 30 DAYS` | fixed | |
| 2.34 | INTEL: empty line — PickDetailModal.tsx:377 | `New signal — no prior resolutions in this window.` | shown when the set had no recorded match in 30 days | |
| 2.35 | INTEL: state chip — PickDetailModal.tsx:390-392 | `{rs.state} {rs.count}× ✓` | built from data: up to 6 states; ` ✓` when any of them was a straight | |
| 2.36 | INTEL: totals line — PickDetailModal.tsx:398-400 | `{total} matches across {states} jurisdictions · {exact} straight · top 6 shown` | built from data: `match` / `jurisdiction` in the singular at 1; the straight part only above 0; `top 6 shown` only when more than 6 states | B3: "top" (in "top 6 shown", about states) |
| 2.37 | PAIRS: section title — PickDetailModal.tsx:420 | `POSITION PAIR STRENGTH` | fixed | B3-near: "STRENGTH" |
| 2.38 | PAIRS: sub-title — PickDetailModal.tsx:422 | `Measured share of this pick's strongest position pair · {SCOPE} dataset · 1-year window` | built from data: scope in upper case | B3-near: "strongest" |
| 2.39 | PAIRS: row role — PickDetailModal.tsx:426 | `front` | fixed; row also shows two digits and `{score}%` | |
| 2.40 | PAIRS: row role — PickDetailModal.tsx:427 | `back` | fixed | |
| 2.41 | PAIRS: row role — PickDetailModal.tsx:428 | `split` | fixed | |
| 2.42 | PAIRS: legend — PickDetailModal.tsx:434 | `≥ 70%  Leading` | fixed | |
| 2.43 | PAIRS: legend — PickDetailModal.tsx:435 | `≥ 40%  Supporting` | fixed | |
| 2.44 | PAIRS: legend — PickDetailModal.tsx:436 | `< 40%  Quiet` | fixed | |
| 2.45 | PAIRS: count label — PickDetailModal.tsx:447 | `Times drawn (dataset)` | fixed; value `{pick.timesDrawn}×` or `—×` | |
| 2.46 | PAIRS: count label — PickDetailModal.tsx:449 | `Scope` | fixed; value is the scope in upper case | |
| 2.47 | PAIRS: footnote — PickDetailModal.tsx:454-455 | `The best-straight order maximizes the combined strength of all three position pairs. Whole-pick signal channels live on the INTEL tab.` | fixed | B3-near: "best-straight", "strength" |
| 2.48 | ACTION: match card label — components/HitReplay.tsx:49 | `{HITTYPE} MATCH REPLAY` | built from data: `STRAIGHT MATCH REPLAY` or `BOX MATCH REPLAY`; card shows only for a matched number | |
| 2.49 | ACTION: match card detail — HitReplay.tsx:51 | `{pick.hitState} · {pick.hitDate}` | built from data | |
| 2.50 | ACTION: match card left label — HitReplay.tsx:56 | `WE SIGNALED` | fixed | |
| 2.51 | ACTION: match card right label — HitReplay.tsx:58 | `DRAWN` | fixed | |
| 2.52 | ACTION: left card type — PickDetailModal.tsx:483 | `STRAIGHT` | fixed | |
| 2.53 | ACTION: both cards, cost line — PickDetailModal.tsx:490, 505 | `Entry $0.25` | fixed | |
| 2.54 | ACTION: left card pay line — PickDetailModal.tsx:491 | `Pays $225` | fixed | B5-other: pay figure |
| 2.55 | ACTION: left card note — PickDetailModal.tsx:492 | `Exact order only` | fixed | |
| 2.56 | ACTION: left card badge — PickDetailModal.tsx:494 | `ZK6 BEST ORDER` | fixed | B3: "BEST" |
| 2.57 | ACTION: right card type — PickDetailModal.tsx:498 | `BOX` | fixed | |
| 2.58 | ACTION: right card pay line — PickDetailModal.tsx:506 | `Pays ${boxWin}` | built from data: doubles → `Pays $75`; triples → `Pays $225`; singles → `Pays $37.50` | B5-other: pay figure |
| 2.59 | ACTION: right card note — PickDetailModal.tsx:507 | `Any order · {boxLabel}` | built from data: `SINGLE`, `DOUBLE` or `TRIPLE` | |
| 2.60 | ACTION: right card badge — PickDetailModal.tsx:509 | `ANY ORDER` | fixed | |
| 2.61 | ACTION: button — PickDetailModal.tsx:539 | `Save to Number Book` | fixed | |
| 2.62 | ACTION: button — PickDetailModal.tsx:546 | `Run Signal Check` | fixed | |
| 2.63 | ACTION: button — PickDetailModal.tsx:553 | `Share This Signal` | fixed | |
| 2.64 | ACTION: line after save — PickDetailModal.tsx:532 | `Saved to Number Book ✓` | built from data: save worked → this; failed → `Save failed — try again` | |
| 2.65 | ACTION: line after save — PickDetailModal.tsx:534 | `Save failed — try again` | see row above | |
| 2.66 | Saved-list name made on first save — PickDetailModal.tsx:527 | `My Picks` | fixed; shows later in the Number Book | |
| 2.67 | Share text — PickDetailModal.tsx:278 | `━━━━━ HITMASTER ZK6 ━━━━━` | fixed | |
| 2.68 | Share text — PickDetailModal.tsx:279 | `  ${d0} · ${d1} · ${d2}  ◀ ${energyLabel}` | built from data: ends with the score word (`ON FIRE`, `BLAZING`, `HOT`, `WARM`, `COOL`) | B3: "HOT" (65–79); B2-other: score word judges the number |
| 2.69 | Share text — PickDetailModal.tsx:280 | `  Box: ${pick.comboSet}   Scope: ${SCOPE}` | built from data | |
| 2.70 | Share text — PickDetailModal.tsx:285 | `  Energy Score  ${pick.energy}/100` | built from data | B1: "Energy Score" |
| 2.71 | Share text — PickDetailModal.tsx:286 | `  Energy        ${n}%` | built from data; BOX reading | B1: "Energy" |
| 2.72 | Share text — PickDetailModal.tsx:287 | `  Momentum      ${n}%` | PBURST reading | |
| 2.73 | Share text — PickDetailModal.tsx:288 | `  Pattern       ${n}%` | CO reading | |
| 2.74 | Share text — PickDetailModal.tsx:289 | `  Consistency   ${n}%` | DGC reading | |
| 2.75 | Share text — PickDetailModal.tsx:272 | `  Pressure      ${pick.drawsSince} draws since last hit` | built from data: added when draws-since is known and under 500 | B3: "Pressure"; B3-near: "hit"; B6: "Pressure" |
| 2.76 | Share text — PickDetailModal.tsx:275 | `  All-time      ${pick.timesDrawn}× hits` | added when times drawn is above 0 | B3: "hits" |
| 2.77 | Share text — PickDetailModal.tsx:293 | `⚡ Intelligence is your edge.` | fixed | B3: "edge" |
| 2.78 | Share text — PickDetailModal.tsx:297 | `#HitMasterZK6 #DataIntelligence` | fixed | |
| 2.79 | Alert after share — PickDetailModal.tsx:300 | `Copied to clipboard` | shown when sharing falls back to copy | |
| 2.80 | Alert after share, body — PickDetailModal.tsx:300 | `Sharing is unavailable here — the text is on your clipboard.` | fixed | |

---

## 3. Signal Check

File: `components/HeatCheckModal.tsx`. Opened from Home (round button, "More" sheet, number detail) and from Slates.

How the verdict line is chosen (`verdictText`, HeatCheckModal.tsx:46-56). The score is today's `daily_intelligence.energy_score` for the set when there is a row, capped at 100; otherwise `ds_raw ÷ 500 × 100`, capped at 100 (HeatCheckModal.tsx:183-186). Then, in this order:

1. score missing → `No signal data found for this combo`
2. score ≥ 80 → `🔥 BLAZING SIGNAL — High-confidence signal`
3. score ≥ 65 → `✦ STRONG SIGNAL — Box arrangement recommended`
4. score ≥ 45 → `◈ MODERATE — Box arrangement only`
5. score below 45 and draws since last match > 200 → `⚠️ OVERDUE — Pressure building, conservative arrangement`
6. otherwise → `❄ LOW — Weak signal, not recommended`

In practice line 1 cannot show: the score is always a number by the time the verdict is built.

The two fixed lines the rule allows ("On today's {board} board" / "Not on today's boards.") are **not in the code**. Signal Check today shows a verdict line, a stats row and a share button in addition to the score and the four readings.

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 3.1 | Close button (read aloud) — HeatCheckModal.tsx:331 | `Close signal check` | fixed | |
| 3.2 | Title — HeatCheckModal.tsx:348 | `🔍 Signal Check` | fixed | |
| 3.3 | Sub-title — HeatCheckModal.tsx:349 | `Look up the ZK6 signal for any 3-digit combo` | fixed | |
| 3.4 | Free-tier strip — HeatCheckModal.tsx:353 | `FREE · {FREE_LIMIT} check/day — Upgrade for unlimited` | built from data: FREE_LIMIT is 1; shown to free users | |
| 3.5 | Input hint — HeatCheckModal.tsx:362 | `e.g. 472` | fixed | |
| 3.6 | Button — HeatCheckModal.tsx:377 | `Check` | fixed | |
| 3.7 | Error line — HeatCheckModal.tsx:99 | `Enter a valid 3-digit combo` | shown when fewer than 3 digits | |
| 3.8 | Error line — HeatCheckModal.tsx:142 | `No data found for combo ${cleaned} (key="${sortedKey}") in allday/H01Y. Check that box history is imported.` | shown when the set has no `datasets_box` row | |
| 3.9 | Error line — HeatCheckModal.tsx:211 | `${e.message}` | built from data: raw error text from a failed fetch | |
| 3.10 | Limit box title — HeatCheckModal.tsx:386 | `Daily limit reached` | shown to a free user on a second check the same day | |
| 3.11 | Limit box body — HeatCheckModal.tsx:387 | `Upgrade to Oracle to run unlimited Signal Checks.` | fixed | B3: "Oracle" |
| 3.12 | Result: line under the set — HeatCheckModal.tsx:398 | `key: {result.sortedKey}` | built from data: the three digits sorted | |
| 3.13 | Result: score pill label — HeatCheckModal.tsx:403 | `energy` | fixed; the number above it is the score | B1: "energy" |
| 3.14 | Result: verdict — HeatCheckModal.tsx:47 | `No signal data found for this combo` | see the list above (case 1; not reachable in practice) | |
| 3.15 | Result: verdict — HeatCheckModal.tsx:51 | `🔥 BLAZING SIGNAL — High-confidence signal` | see the list above (score ≥ 80) | B2: judges the number good ("High-confidence") |
| 3.16 | Result: verdict — HeatCheckModal.tsx:52 | `✦ STRONG SIGNAL — Box arrangement recommended` | score 65–79 | B2: "recommended"; B3: "STRONG" |
| 3.17 | Result: verdict — HeatCheckModal.tsx:53 | `◈ MODERATE — Box arrangement only` | score 45–64 | B2: "Box arrangement only" is advice |
| 3.18 | Result: verdict — HeatCheckModal.tsx:54 | `⚠️ OVERDUE — Pressure building, conservative arrangement` | score below 45 and draws-since > 200 | B2: "conservative arrangement" is advice; B3: "OVERDUE", "Pressure"; B6: "OVERDUE — Pressure building" |
| 3.19 | Result: verdict — HeatCheckModal.tsx:55 | `❄ LOW — Weak signal, not recommended` | everything else | B2: "not recommended"; B3: "Weak" |
| 3.20 | Result: stats row, draws-since label — HeatCheckModal.tsx:415 | `matched today` | built from data: draws-since 0 → `matched today`; 1 → `matched yesterday`; 2–7 → `draws ago (this week)` on two lines; ≥ 500 → `no recent data` on two lines; otherwise `draws ago` | |
| 3.21 | Result: stats row — HeatCheckModal.tsx:415 | `matched yesterday` | see row above | |
| 3.22 | Result: stats row — HeatCheckModal.tsx:415 | `draws ago\n(this week)` | see above | |
| 3.23 | Result: stats row — HeatCheckModal.tsx:415 | `no recent\ndata` | see above | |
| 3.24 | Result: stats row — HeatCheckModal.tsx:415 | `draws ago` | see above | |
| 3.25 | Result: stats row, count — HeatCheckModal.tsx:420-421 | `{result.timesDrawn}× all-time matches` | built from data: shown when above 0 | |
| 3.26 | Result: stats row, interval — HeatCheckModal.tsx:426-427 | `~{n} expected every N draws` | built from data: n = 365 ÷ times drawn, rounded | B6: "expected every N draws" |
| 3.27 | Result: stats row, date — HeatCheckModal.tsx:432-433 | `{MM-DD} last seen` | built from data: last five characters of the stored date | |
| 3.28 | Result: BOX block title — HeatCheckModal.tsx:441 | `BOX SIGNAL (allday · H01Y)` | fixed | |
| 3.29 | Result: BOX row label — HeatCheckModal.tsx:445 | `BOX` | fixed; value `{n.n}%`. Shown when today's reading exists | |
| 3.30 | Result: BOX fallback — HeatCheckModal.tsx:455 | `ds_raw: {result.dsRaw}` | shown when today's reading is missing | |
| 3.31 | Result: BOX fallback — HeatCheckModal.tsx:458 | `scope: allday` | fixed | |
| 3.32 | Result: pair block title — HeatCheckModal.tsx:468 | `PAIR SIGNALS` | fixed | |
| 3.33 | Result: pair row label — HeatCheckModal.tsx:474 | `PBURST` | fixed; value `{n.n}%` | |
| 3.34 | Result: pair row label — HeatCheckModal.tsx:485 | `CO` | fixed; value `{n.n}%` | |
| 3.35 | Result: pair fallback row — HeatCheckModal.tsx:497-499 | `{pr.key} class {pr.class_id} ds_raw: {pr.ds_raw}` | built from data: up to 6 rows from `datasets_pair`, shown when today's readings are missing | |
| 3.36 | Result: DGC block title — HeatCheckModal.tsx:509 | `CONSISTENCY SIGNAL` | fixed | |
| 3.37 | Result: DGC row label — HeatCheckModal.tsx:512 | `DGC` | fixed; value `{n.n}%` | |
| 3.38 | Result: share button — HeatCheckModal.tsx:530 | `📤 Share this analysis` | fixed | |
| 3.39 | Result: share button (read aloud) — HeatCheckModal.tsx:527 | `Share signal check analysis for combo ${result.combo}` | built from data | |
| 3.40 | Share text — HeatCheckModal.tsx:281 | `🔍 Signal Check: ${result.combo}` | built from data | |
| 3.41 | Share text — HeatCheckModal.tsx:282 | `${result.comboSet} · key ${result.sortedKey}` | built from data | |
| 3.42 | Share text — HeatCheckModal.tsx:284 | `ENERGY ${result.energy}/100` | built from data | B1: "ENERGY" |
| 3.43 | Share text — HeatCheckModal.tsx:285 | `${result.verdict}` | built from data: one of the verdict lines above | B2: carries the verdict line |
| 3.44 | Share text — HeatCheckModal.tsx:287 | `BOX    ${pct}` | built from data; each reading line only when today's reading exists | |
| 3.45 | Share text — HeatCheckModal.tsx:288 | `PBURST ${pct}` | see row above | |
| 3.46 | Share text — HeatCheckModal.tsx:289 | `CO     ${pct}` | see above | |
| 3.47 | Share text — HeatCheckModal.tsx:290 | `DGC    ${pct}` | see above | |
| 3.48 | Share text — HeatCheckModal.tsx:294 | `draws since:  ${result.drawsSince}` | built from data | |
| 3.49 | Share text — HeatCheckModal.tsx:296 | `all-time:     ${result.timesDrawn}× matches` | times drawn above 0 | |
| 3.50 | Share text — HeatCheckModal.tsx:297 | `expected:     ~every ${n} draws` | times drawn above 0 | B6: "expected: ~every … draws" |
| 3.51 | Share text — HeatCheckModal.tsx:299 | `last seen:    ${result.lastSeen}` | built from data | |
| 3.52 | Share text — HeatCheckModal.tsx:301 | `Powered by HitMaster ZK6™ Intelligence` | fixed | |
| 3.53 | Share text — HeatCheckModal.tsx:302 | `Run your own signal check → https://hitmaster.app` | fixed | |
| 3.54 | Share sheet title — HeatCheckModal.tsx:304 | `Signal Check: ${result.combo}` | built from data | |
| 3.55 | Alert after share — HeatCheckModal.tsx:305 | `Copied to clipboard` | shown when sharing falls back to copy | |
| 3.56 | Alert after share, body — HeatCheckModal.tsx:305 | `Sharing is unavailable here — the text is on your clipboard.` | fixed | |

---

## 4. Pattern Explorer

Files: `app/pattern-explorer.tsx`, `components/analytics/FootprintPanel.tsx`, `components/analytics/PatternStatsPanel.tsx`, `components/analytics/analyticsShared.tsx`, `components/PremiumGate.tsx`, `lib/analytics/drawWindow.ts`, `lib/analytics/patternStats.ts`, `lib/analytics/expectedMath.ts` (no visible strings beyond `singles` / `doubles` / `triples`), `app/_layout.tsx` (screen title).

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 4.1 | Screen title bar — app/_layout.tsx:115 | `Pattern Explorer` | fixed | |
| 4.2 | Locked view title (free user) — app/pattern-explorer.tsx:28, PremiumGate.tsx:64 | `Pattern Explorer` | fixed | |
| 4.3 | Locked view text — pattern-explorer.tsx:29 | `Search any 3-digit pattern's full appearance history, and compare observed frequency against mathematical baselines — across every tracked jurisdiction.` | fixed | |
| 4.4 | Locked view tier line — PremiumGate.tsx:68 | `Requires {requiredTier} tier` | built from data: `Requires PRO tier` on this screen | |
| 4.5 | Locked view button — PremiumGate.tsx:76 | `Upgrade` | fixed | |
| 4.6 | Tab chip — pattern-explorer.tsx:34 | `🔎 Footprint` | fixed | |
| 4.7 | Tab chip — pattern-explorer.tsx:39 | `📊 Frequency` | fixed | |
| 4.8 | Footprint: field label — FootprintPanel.tsx:55 | `3-digit pattern` | fixed | |
| 4.9 | Footprint: input hint — FootprintPanel.tsx:63 | `e.g. 146` | fixed | |
| 4.10 | Footprint: button — FootprintPanel.tsx:98 | `Search` | fixed | |
| 4.11 | Both tabs: window chip — lib/analytics/drawWindow.ts:20 | `30 days` | fixed set of three | |
| 4.12 | Both tabs: window chip — drawWindow.ts:21 | `90 days` | fixed | |
| 4.13 | Both tabs: window chip — drawWindow.ts:22 | `Since ${CLEAN_START}` | built from data: `Since 2026-04-01` (constant at drawWindow.ts:17) | |
| 4.14 | Both tabs: session chip — FootprintPanel.tsx:111, PatternStatsPanel.tsx:77 | `All sessions` | fixed set of three: `All sessions`, `midday`, `evening` | |
| 4.15 | Both tabs: session chip — FootprintPanel.tsx:25, 111 | `midday` | see row above | |
| 4.16 | Both tabs: session chip — FootprintPanel.tsx:25, 111 | `evening` | see row above | |
| 4.17 | Both tabs: loading line — FootprintPanel.tsx:122, PatternStatsPanel.tsx:117 | `Loading drawing history…` | fixed | |
| 4.18 | Both tabs: error line — FootprintPanel.tsx:127, PatternStatsPanel.tsx:122 | `Could not load drawing history. Tap to retry.` | fixed | |
| 4.19 | Footprint: result title — FootprintPanel.tsx:135 | `{result.digits} · {result.mult} · set {result.comboSet}` | built from data: mult is `singles`, `doubles` or `triples` | |
| 4.20 | Footprint: figure label — FootprintPanel.tsx:139 | `Observed` | fixed | |
| 4.21 | Footprint: figure label — FootprintPanel.tsx:143 | `Expected` | fixed; value = draws in window × per-draw chance of the set | B6: "Expected" describes how often the set would be drawn |
| 4.22 | Footprint: figure label — FootprintPanel.tsx:147 | `Ratio` | fixed; value `{n.nn}×` (observed ÷ expected) or `—` | B6: the ratio is observed against "expected" |
| 4.23 | Footprint: summary line — FootprintPanel.tsx:154-156 | `Across {totalDraws} draws in window · last seen {lastSeen} · {drawsSince} draws since` | built from data: `never in window` when the set did not appear | |
| 4.24 | Footprint: card title — FootprintPanel.tsx:162 | `Drawn orderings` | fixed; each chip shows digits and `×{count}` | |
| 4.25 | Footprint: card title — FootprintPanel.tsx:188 | `Jurisdiction footprint` | fixed; each row shows state, `×{count}` and `last {date}` | |
| 4.26 | Footprint: row end — FootprintPanel.tsx:196 | `last {j.lastDate}` | built from data | |
| 4.27 | Footprint: card title — FootprintPanel.tsx:203 | `Appearances` | fixed; rows show date, session, state, digits | |
| 4.28 | Footprint: empty line — FootprintPanel.tsx:205 | `No appearances in this window.` | fixed | |
| 4.29 | Footprint: cap line — FootprintPanel.tsx:219 | `Showing newest {40} of {result.appearances.length}.` | built from data: shown above 40 rows | |
| 4.30 | Footprint: start line — FootprintPanel.tsx:228-229 | `Enter any 3-digit pattern to see its full appearance history across all tracked jurisdictions.` | shown before a search | |
| 4.31 | Both tabs: closing note — analyticsShared.tsx:69-70 | `Descriptive statistics only. Every drawing is an independent event — past frequency does not influence future outcomes.` | fixed | |
| 4.32 | Frequency: mode chip — PatternStatsPanel.tsx:65 | `Sets` | fixed | |
| 4.33 | Frequency: mode chip — PatternStatsPanel.tsx:66 | `Pairs` | fixed | |
| 4.34 | Frequency: type chips (Sets mode) — PatternStatsPanel.tsx:34, 86 | `all` | fixed set: `all`, `singles`, `doubles`, `triples` | |
| 4.35 | Frequency: type chip — PatternStatsPanel.tsx:34 | `singles` | see row above | |
| 4.36 | Frequency: type chip — PatternStatsPanel.tsx:34 | `doubles` | see row above | |
| 4.37 | Frequency: type chip — PatternStatsPanel.tsx:34 | `triples` | see row above | |
| 4.38 | Frequency: pair chip (Pairs mode) — lib/analytics/patternStats.ts:173 | `Any position` | fixed set of four | |
| 4.39 | Frequency: pair chip — patternStats.ts:174 | `Front (1st+2nd)` | fixed | |
| 4.40 | Frequency: pair chip — patternStats.ts:175 | `Split (1st+3rd)` | fixed | |
| 4.41 | Frequency: pair chip — patternStats.ts:176 | `Back (2nd+3rd)` | fixed | |
| 4.42 | Frequency: sort chip — PatternStatsPanel.tsx:37 | `Most observed` | fixed | |
| 4.43 | Frequency: sort chip — PatternStatsPanel.tsx:38 | `Ratio` | fixed | B6: sorts by observed against "expected" |
| 4.44 | Frequency: sort chip — PatternStatsPanel.tsx:39 | `Longest gap` | fixed; sorts by draws since last seen | B6: ranks patterns by how long since drawn (the "due" idea), though the word is not used |
| 4.45 | Frequency: note under chips — PatternStatsPanel.tsx:108-109 | `{totalDraws} draws in window · expected = draws × per-draw probability` | built from data | B6: "expected" |
| 4.46 | Frequency: column head — PatternStatsPanel.tsx:128 | `pattern` | fixed | |
| 4.47 | Frequency: column head — PatternStatsPanel.tsx:129 | `obs` | fixed | |
| 4.48 | Frequency: column head — PatternStatsPanel.tsx:130 | `exp` | fixed | B6: "exp" (expected) |
| 4.49 | Frequency: column head — PatternStatsPanel.tsx:131 | `vs expected` | fixed; cell shows `{n.nn}×` and a bar | B6: "vs expected" |
| 4.50 | Frequency: column head — PatternStatsPanel.tsx:132 | `gap (draws)` | fixed | |
| 4.51 | Frequency: gap cell — PatternStatsPanel.tsx:152 | `never` | built from data: shown when the pattern has not appeared in the window; otherwise the draw count | |
| 4.52 | Frequency: pattern cell — patternStats.ts:221 | `${a}•${b}` | built from data: pairs show as `4•6`; sets show as three digits | |

The other form of the locked view (`PremiumGate` with `variant="modal"`, PremiumGate.tsx:87-95) is not used by this screen: `Unlock {feature}`, `Go {requiredTier}`, `Maybe Later`.

---

## 5. Budget Planner

File: `components/BudgetPlanner.tsx`. Shown at the bottom of Home (list mode) when at least one number is unlocked.

How the plan is built (`planBudget`, BudgetPlanner.tsx:35-57): cost per line = $0.25 × draws picked × states picked. Pass 1 gives one box line to each unlocked number **in board order, first to last**, until the money runs out. Pass 2 then adds a straight line **starting again from the first number**. So the lower-numbered ranks are filled first and get the straight first. This is automatic and the user cannot change which numbers get lines.

The fixed line "Set a limit you can afford. Spending more does not change any combination's chance." is **not in the code**. The 1-800-GAMBLER line is **not in the code** (searched `app/`, `components/`, `lib/`, `constants/`, `hooks/` for "afford", "GAMBLER", and the sentence).

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 5.1 | Card title — BudgetPlanner.tsx:105 | `💰 PLAN MY ARRANGEMENT` | fixed | |
| 5.2 | Card title note — BudgetPlanner.tsx:106 | `Box/Str $0.25 each` | fixed | |
| 5.3 | Money field prefix — BudgetPlanner.tsx:111 | `$` | fixed | |
| 5.4 | Money field hint — BudgetPlanner.tsx:117 | `1.00` | fixed; the field also starts at `1.00` | |
| 5.5 | Money field (read aloud) — BudgetPlanner.tsx:119 | `Budget in dollars` | fixed | |
| 5.6 | Preset buttons — BudgetPlanner.tsx:73, 125 | `$.25` | built from data: five presets shown as `$.25`, `$1`, `$5`, `$10`, `$20` | |
| 5.7 | Row label — BudgetPlanner.tsx:132 | `DRAWS` | fixed | |
| 5.8 | Toggle — BudgetPlanner.tsx:133 | `☀️ Midday` | fixed; starts on for scope midday or allday | |
| 5.9 | Toggle — BudgetPlanner.tsx:134 | `🌙 Evening` | fixed; starts on for scope evening or allday | |
| 5.10 | Row label — BudgetPlanner.tsx:138 | `STATES` | fixed | |
| 5.11 | Toggle — BudgetPlanner.tsx:139 | `1 state` | fixed | |
| 5.12 | Toggle — BudgetPlanner.tsx:140 | `All ${ALL_STATES_COUNT}` | built from data: `All 32` (constant at BudgetPlanner.tsx:24) | |
| 5.13 | Empty line — BudgetPlanner.tsx:144 | `Select at least one draw to plan an arrangement.` | shown when both draw toggles are off | |
| 5.14 | Empty line — BudgetPlanner.tsx:147 | `Budget below ${cost} (one box across {drawLabel}, {stateLabel}).` | built from data: shown when the amount cannot cover one line. drawLabel: both → `Mid+Eve`; midday → `Mid`; evening → `Eve`. stateLabel: `1st` or `32st` | |
| 5.15 | Plan row, rank — BudgetPlanner.tsx:158 | `#{row.pick.rank}` | built from data | B4: "#{rank}"; B5: rows are filled in rank order by the planner |
| 5.16 | Plan row, type chip — BudgetPlanner.tsx:154 | `BOX+STR` | built from data: number has both lines → `BOX+STR`; box only → `BOX`; (`STR` alone is in the code but cannot occur) | B5: which numbers get `BOX+STR` is set automatically by rank |
| 5.17 | Plan row, type chip — BudgetPlanner.tsx:154 | `BOX` | see row above | |
| 5.18 | Plan row, type chip — BudgetPlanner.tsx:154 | `STR` | see two rows above (not reachable) | |
| 5.19 | Plan row, multiplier — BudgetPlanner.tsx:155 | `× ${drawLabel} × ${stateLabel}` | built from data: e.g. `× Mid+Eve × 1st`; `1st` here is short for "1 state" (and `32st` for 32 states), not an ordinal | |
| 5.20 | Plan row, cost — BudgetPlanner.tsx:165 | `${row.totalCost}` | built from data: dollars with two decimals | |
| 5.21 | Plan row, pay figure — BudgetPlanner.tsx:166 | `→ ${winPerHit} / match` | built from data: row with a straight → `→ $225.00 / match`; box only → `→ $37.50 / match` (singles), `→ $75.00 / match` (doubles), `→ $225.00 / match` (triples) | B5: pay figure per match |
| 5.22 | Footer — BudgetPlanner.tsx:173 | `Total: ${plan.totalSpent}` | built from data | |
| 5.23 | Footer, second part — BudgetPlanner.tsx:175 | `  ·  ${plan.leftover} unplayed` | built from data: shown when 1 cent or more is left | B3-near: "unplayed" |
| 5.24 | Footer, third part — BudgetPlanner.tsx:178 | `  ·  {visibleCount} of {totalVisible} signals fit` | built from data: shown when not every unlocked number got a line | |
| 5.25 | Footer note — BudgetPlanner.tsx:182 | `Each arrangement scores independently per state — multi-state increases your chance of catching a match.` | shown when "All 32" is on | B5: says spending on more states "increases your chance"; B6: "increases your chance of catching a match" |

---

## 6. Slates

Files: `app/(tabs)/explore.tsx`, `components/SlatePosterCard.tsx`, `components/InfoTooltip.tsx`, plus the shared pieces already listed: number card and "Why this signal?" sheet (1b, 1c), hidden-numbers box, last-match pill, scope switch, header sub-line, draw clock, match row, round "Check" button, generate confirm box (1d), number detail (2), Signal Check (3).

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 6.1 | Tab bar label and tab title — app/(tabs)/_layout.tsx:162-163 | `Slates` | fixed | |
| 6.2 | Header title — explore.tsx:335 | `ZK6 Signals` | fixed | |
| 6.3 | Header button — explore.tsx:346 | `Generate` | built from data: shown to premium and admin roles; `…` while running | |
| 6.4 | Header button — explore.tsx:346 | `…` | see row above | |
| 6.5 | Header gear (read aloud) — explore.tsx:350 | `Slate display controls` | fixed | |
| 6.6 | View switch — explore.tsx:371 | `List` | fixed | |
| 6.7 | View switch — explore.tsx:371 | `Grid` | fixed | |
| 6.8 | Tab — explore.tsx:395 | `Signals` | fixed | |
| 6.9 | Tab — explore.tsx:395 | `Matches` | fixed | |
| 6.10 | Tab — explore.tsx:395 | `More` | fixed | |
| 6.11 | Load error — explore.tsx:419 | `Unable to load the current slate. Check your connection.` | shown when the board fails to load | |
| 6.12 | Load error button — explore.tsx:426 | `Retry` | fixed | |
| 6.13 | Toast when "Watch ad" is tapped — explore.tsx:462 | `👁 Watch-to-unlock launches soon — upgrade for instant access` | fixed | B3-near: "unlock" |
| 6.14 | Grid tile, rank chip — SlatePosterCard.tsx:96 | `#{pick.rank}` | built from data | B4: "#{rank}" |
| 6.15 | Grid tile, score word — SlatePosterCard.tsx:102, lib/theme/heat.ts:51-55 | `ON FIRE` | built from data, same five score words: score ≥ 90 → `ON FIRE`; ≥ 80 → `BLAZING`; ≥ 65 → `HOT`; ≥ 45 → `WARM`; below 45 → `COOL` | B2-other: judges the number |
| 6.16 | Grid tile, score word — heat.ts:52 | `BLAZING` | see row above | B2-other: judges the number |
| 6.17 | Grid tile, score word — heat.ts:53 | `HOT` | see row above | B3: "HOT" |
| 6.18 | Grid tile, score word — heat.ts:54 | `WARM` | see row above | B2-other: judges the number |
| 6.19 | Grid tile, score word — heat.ts:55 | `COOL` | see row above | B2-other: judges the number; B3-near: "COOL" |
| 6.20 | Grid tile, score — SlatePosterCard.tsx:103 | `{pick.energy}°` | built from data: score with a degree sign | |
| 6.21 | Grid tile, set line — SlatePosterCard.tsx:60-62 | `{•,•,•}` | built from data: locked tile shows `{•,•,•}`; otherwise the set. (`{ ? , ? , ? }` is the admin image-export form only) | |
| 6.22 | Grid tile, type — SlatePosterCard.tsx:131 | `DBL` | built from data: doubles → `DBL`; anything else → `SGL` | |
| 6.23 | Grid tile, type — SlatePosterCard.tsx:131 | `SGL` | see row above | |
| 6.24 | Grid tile, reading letter — SlatePosterCard.tsx:65 | `B` | fixed; BOX reading, with value 0–100 | |
| 6.25 | Grid tile, reading letter — SlatePosterCard.tsx:66 | `P` | fixed; PBURST | |
| 6.26 | Grid tile, reading letter — SlatePosterCard.tsx:67 | `C` | fixed; CO | |
| 6.27 | Grid tile, reading letter — SlatePosterCard.tsx:68 | `D` | fixed; DGC | |
| 6.28 | Grid tile, locked line — SlatePosterCard.tsx:158 | `🔒 Pro` | shown on a locked tile | |
| 6.29 | Grid tile, match stamp — SlatePosterCard.tsx:55 | `STRAIGHT MATCH` | built from data: straight → `STRAIGHT MATCH`; box → `MATCH`; with the drawn digits and a line like `6/3 NC Midday` under it | |
| 6.30 | Grid tile, match stamp — SlatePosterCard.tsx:55 | `MATCH` | see row above | |
| 6.31 | Matches tab: section title — explore.tsx:495 | `Live draw ticker` | fixed | |
| 6.32 | Matches tab: section title — explore.tsx:498 | `Today's matches` | fixed | |
| 6.33 | Matches tab: empty title — explore.tsx:502 | `No matches yet today` | fixed | |
| 6.34 | Matches tab: empty text — explore.tsx:503 | `Check back after the next draw.` | fixed | |
| 6.35 | Matches tab: section title — explore.tsx:519 | `Match feed · all scopes today` | fixed | |
| 6.36 | Matches tab: empty title — explore.tsx:523 | `No matches across the engine yet` | fixed | |
| 6.37 | Matches tab: empty text — explore.tsx:524 | `Confirmed matches from any scope and jurisdiction will appear here.` | fixed | |
| 6.38 | Matches tab: feed row detail — explore.tsx:540-544 | `{h.scope} · {h.matched_state} · {h.matched_session}` | built from data: raw values from `adaptive_tracking`, e.g. `allday · NC · midday` | |
| 6.39 | Matches tab: feed row tag — explore.tsx:549 | `⭐ STRAIGHT MATCH` | built from data: straight → this; otherwise `🎯 MATCH` | |
| 6.40 | Matches tab: feed row tag — explore.tsx:549 | `🎯 MATCH` | see row above | |
| 6.41 | Matches tab: section title — explore.tsx:558 | `Signal check` | fixed | |
| 6.42 | Matches tab: action title — explore.tsx:562 | `Signal Check any combo` | fixed | |
| 6.43 | Matches tab: action text — explore.tsx:563 | `See the energy and match history for any 3-digit combo` | fixed | B1: "energy" |
| 6.44 | More tab: group title — explore.tsx:577 | `THIS SLATE` | fixed | |
| 6.45 | More tab: save action — explore.tsx:581 | `Save current slate` | built from data: just saved → `✓ Saved`; saving → `Saving…`; free user → `Save (Pro only)`; otherwise `Save current slate` | |
| 6.46 | More tab: save action — explore.tsx:581 | `✓ Saved` | see row above | |
| 6.47 | More tab: save action — explore.tsx:581 | `Saving…` | see row above | |
| 6.48 | More tab: save action — explore.tsx:581 | `Save (Pro only)` | see row above | |
| 6.49 | More tab: save action text — explore.tsx:582 | `Bookmark today's signals for later review` | fixed | |
| 6.50 | Saved-board name made on save — explore.tsx:313 | `ZK6 Signals · ${SCOPE_LABELS[scope]} · ${todayEt}` | built from data: e.g. `ZK6 Signals · ☀️ Midday · 2026-12-14`; shows later in the Number Book | |
| 6.51 | More tab: replay action (read aloud) — explore.tsx:589 | `Open replay — review past slates vs actual draws` | fixed | |
| 6.52 | More tab: replay action title — explore.tsx:593 | `Replay past slates` | fixed | |
| 6.53 | More tab: replay action text — explore.tsx:594 | `Yesterday's K6 signals vs actual draws · last 7 days` | fixed | |
| 6.54 | More tab: explorer action (read aloud) — explore.tsx:602 | `Open Pattern Explorer — search pattern history and frequency baselines` | fixed | |
| 6.55 | More tab: explorer action title — explore.tsx:606 | `Pattern Explorer` | fixed | |
| 6.56 | More tab: explorer action text — explore.tsx:607 | `Any pattern's appearance history · observed vs expected` | fixed | B6: "observed vs expected" |
| 6.57 | More tab: group title — explore.tsx:613 | `ACCOUNT` | fixed | |
| 6.58 | More tab: credits label (premium role) — explore.tsx:616 | `Daily regenerations` | fixed | |
| 6.59 | More tab: credits value — explore.tsx:618 | `${creditsRemaining}/${3}` | built from data: e.g. `3/3`; `Credits unavailable` when the lookup fails | |
| 6.60 | More tab: credits value — explore.tsx:618 | `Credits unavailable` | see row above | |
| 6.61 | More tab: help button (read aloud) — components/InfoTooltip.tsx:23 | `What is ${term}?` | built from data: `What is Daily Regenerations?` | |
| 6.62 | More tab: help button hint (read aloud) — InfoTooltip.tsx:25 | `Tap to see a definition` | fixed | |
| 6.63 | More tab: help box title — explore.tsx:620 | `Daily Regenerations` | fixed | |
| 6.64 | More tab: help box text — explore.tsx:620 | `Oracle+ gets ${PRO_DAILY_CREDITS} regens/day. Resets at midnight ET.` | built from data: `Oracle+ gets 3 regens/day. …` | B3: "Oracle+" |
| 6.65 | More tab: help box button — InfoTooltip.tsx:43 | `Got it` | fixed | |
| 6.66 | More tab: free-tier card title — explore.tsx:625 | `♛ Unlock your full K6 Slate` | shown to free users | B3-near: "Unlock" |
| 6.67 | More tab: free-tier card text — explore.tsx:626 | `Pro unlocks all 6 signals, optimal straights, pattern analysis.` | fixed | B3: "optimal"; B3-near: "unlocks" |
| 6.68 | More tab: free-tier card button — explore.tsx:628 | `♛ Begin Pro Trial · $4.99` | fixed. (Home's upgrade button says `$9.99/mo`) | |
| 6.69 | More tab: disclaimer — explore.tsx:634 | `HitMaster signals are for analytical research only. Use responsibly.` | fixed | |
| 6.70 | Message box title — explore.tsx:643 | `Regenerate Slate` | fixed | |
| 6.71 | Message box body — explore.tsx:200 | `No credits remaining today. Resets at midnight ET.` | shown to the premium role at 0 credits | |
| 6.72 | Message box body — hooks/useDataIngestion.tsx:708 | `Admin access required` | shown to the premium role after confirming Generate (the regenerate call is admin-only) | |
| 6.73 | Message box button — explore.tsx:645 | `Close` | fixed | |
| 6.74 | Toast — explore.tsx:218 | `Failed to regenerate` | shown on a thrown error | |
| 6.75 | Toast — explore.tsx:214 | `✓ Slate regenerated` | may be admin-only (success needs the admin role) | |
| 6.76 | Display sheet title — explore.tsx:656 | `Slate display` | fixed | |
| 6.77 | Display sheet group — explore.tsx:662 | `Show` | fixed | |
| 6.78 | Display sheet chip — explore.tsx:667 | `All` | fixed | |
| 6.79 | Display sheet chip — explore.tsx:667 | `Singles` | fixed | |
| 6.80 | Display sheet chip — explore.tsx:667 | `Doubles` | fixed | |
| 6.81 | Display sheet group — explore.tsx:673 | `Sort by` | fixed | |
| 6.82 | Display sheet sort chip — explore.tsx:678 | `Rank` | fixed; sorts by board position | B4: "Rank" |
| 6.83 | Display sheet sort chip — explore.tsx:678 | `Energy Score` | fixed; sorts by the score | B1: "Energy Score" |
| 6.84 | Display sheet sort chip — explore.tsx:678 | `Energy` | fixed; sorts by the BOX reading | B1: "Energy" |

---

## 7. Track record

File: `app/track-record.tsx`. Tapping a row opens the number detail sheet (section 2).

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 7.1 | Back button (read aloud) — track-record.tsx:277 | `Back` | fixed | |
| 7.2 | Title — track-record.tsx:281 (also the screen title, app/_layout.tsx:111) | `Verified Track Record` | fixed | |
| 7.3 | Sub-title — track-record.tsx:282 | `{windowLabel} · verified signal matches, draw-by-draw` | built from data: windowLabel is `last ${windowDays} days` (7, 30 or 90), or `since Jun 11` while the window would reach before 2026-06-11 (track-record.tsx:127-129) | |
| 7.4 | Window buttons — track-record.tsx:299 | `{w}D` | built from data: `7D`, `30D`, `90D` | |
| 7.5 | Window buttons (read aloud) — track-record.tsx:297 | `Show last ${w} days` | built from data | |
| 7.6 | Scope buttons — track-record.tsx:313 | `All` | fixed set: `All`, `☀️ Midday`, `🌙 Evening`, `◈ All Day` | |
| 7.7 | Scope buttons — track-record.tsx:45-46, 313 | `☀️ Midday` | see row above | |
| 7.8 | Scope buttons — track-record.tsx:45-46, 313 | `🌙 Evening` | see row above | |
| 7.9 | Scope buttons — track-record.tsx:45-46, 313 | `◈ All Day` | see row above | |
| 7.10 | Scope buttons (read aloud) — track-record.tsx:310 | `All scopes` | built from data: `All scopes`, or `Midday` / `Evening` / `All Day` | |
| 7.11 | Loading line — track-record.tsx:326 | `🧾 Pulling verified matches…` | rotating set of three | |
| 7.12 | Loading line — track-record.tsx:327 | `🧾 Cross-checking against draws…` | rotating | |
| 7.13 | Loading line — track-record.tsx:328 | `🧾 Sorting your receipts…` | rotating | |
| 7.14 | Empty title — track-record.tsx:335 | `No verified matches {windowLabel} for ${SCOPE_LABEL[scopeFilter]}` | built from data: the ` for …` part only when a scope is chosen | |
| 7.15 | Empty text — track-record.tsx:337 | `Matches will appear here as your slate matches real draws.` | fixed | |
| 7.16 | Summary label — track-record.tsx:345 | `MATCHES` | fixed; number above it | |
| 7.17 | Summary label — track-record.tsx:347 | `STRAIGHT` | fixed | |
| 7.18 | Summary label — track-record.tsx:349 | `BOX` | fixed | |
| 7.19 | Summary label — track-record.tsx:353 | `DAYS` | fixed; value shown as `{days with a match}/{days in window}` | |
| 7.20 | Summary line — track-record.tsx:356-357 | `Across {n} jurisdictions · {windowLabel} · showing the most recent ${1000} matches` | built from data: the last part only when 1,000 rows came back | |
| 7.21 | Day header — track-record.tsx:94-97, 365 | `Today` | built from data: `Today`, `Yesterday`, or a date like `Mon, Aug 19`; followed by the date as `YYYY-MM-DD` | |
| 7.22 | Day header — track-record.tsx:95 | `Yesterday` | see row above | |
| 7.23 | Day header count — track-record.tsx:367 | `{n} matches` | built from data: `match` when n is 1 | |
| 7.24 | Row (read aloud) — track-record.tsx:384 | `${Straight or Box} match on ${shownCombo} in ${h.hit_state}, tap for details` | built from data | |
| 7.25 | Row type — track-record.tsx:391 | `⭐ STRAIGHT` | built from data: straight → `⭐ STRAIGHT`; otherwise `🎯 BOX` | |
| 7.26 | Row type — track-record.tsx:391 | `🎯 BOX` | see row above | |
| 7.27 | Row scope — track-record.tsx:394-396 | `{SCOPE_LABEL[h.scope]} {SCOPE_ICON[h.scope]}` | built from data: `Midday ☀️`, `Evening 🌙`, `All Day ◈` | |
| 7.28 | Row detail — track-record.tsx:399 | `Drew {h.hit_result} in {h.hit_state} {h.hit_session}` | built from data: `???` and `??` stand in for missing digits and state | |
| 7.29 | Row rank chip — track-record.tsx:407 | `#{h.rank}` | built from data: shown for rank 1–6 | B4: "#{rank}" |
| 7.30 | Row rank chip (read aloud) — track-record.tsx:406 | `Slate position ${h.rank}` | built from data | B4: "Slate position {rank}" |
| 7.31 | Footer brand — track-record.tsx:419 | `HITMASTER ZK6` | fixed | |
| 7.32 | Footer line — track-record.tsx:420 | `verified daily · {today}` | built from data: today's date | |

---

## 8. Replay

File: `app/replay.tsx`.

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 8.1 | Title — replay.tsx:209 (also the screen title, app/_layout.tsx:107) | `Replay` | fixed | |
| 8.2 | Sub-title — replay.tsx:210 | `Last 7 days · ZK6 signals vs actual draws` | fixed | |
| 8.3 | Loading line — replay.tsx:220 | `⏪ Rewinding the tape…` | rotating set of four | |
| 8.4 | Loading line — replay.tsx:221 | `⏪ Pulling slate snapshots…` | rotating | |
| 8.5 | Loading line — replay.tsx:222 | `⏪ Cross-checking draws…` | rotating | |
| 8.6 | Loading line — replay.tsx:223 | `⏪ Stitching matches to signals…` | rotating | |
| 8.7 | Empty title — replay.tsx:230 | `No slates in the last 7 days` | fixed | |
| 8.8 | Empty text — replay.tsx:232 | `Generate a slate to start building your replay history.` | fixed | |
| 8.9 | Day header — replay.tsx:31-35, 246 | `Today` | built from data: `Today`, `Yesterday`, or a date like `Mon, Aug 19`; followed by the date as `YYYY-MM-DD` | |
| 8.10 | Day header — replay.tsx:33 | `Yesterday` | see row above | |
| 8.11 | Day header count — replay.tsx:250 | `🎯 {totalHits} matches` | built from data: shown above 0; `match` at 1 | |
| 8.12 | Board header — replay.tsx:12-13, 260 | `☀️ Midday` | built from data: `☀️ Midday`, `🌙 Evening`, `◈ All Day` | |
| 8.13 | Board header — replay.tsx:12-13 | `🌙 Evening` | see row above | |
| 8.14 | Board header — replay.tsx:12-13 | `◈ All Day` | see row above | |
| 8.15 | Board header count — replay.tsx:263 | `{hits} match{es}` | built from data: above 0 → `1 match` / `{n} matches`; 0 → `0 matches` | |
| 8.16 | Board header count — replay.tsx:265 | `0 matches` | see row above | |
| 8.17 | Number pill, rank — replay.tsx:271 | `#{p.rank}` | built from data | B4: "#{rank}" |
| 8.18 | Number pill, mark — replay.tsx:275-277 | `⭐×{n} 🎯×{n}` | built from data: `⭐` for straight matches and `🎯` for box-only matches; `×{n}` only above 1 | |
| 8.19 | Draws line — replay.tsx:285 | `Drew: ${d.jurisdiction} ${d.result_digits} · … · +${n} more` | built from data: up to 6 draws; the `+n more` part only above 6 | |
| 8.20 | Draws line, empty — replay.tsx:288 | `No draws recorded for this scope.` | fixed | |

---

## 9. Learn

File: `app/(tabs)/learn.tsx`. All content is in this file (the `LEARN_MODULES` list, lines 34-82); it imports no content constants. The tab is hidden from the tab bar (`href: null`, app/(tabs)/_layout.tsx:196) but the screen can still be opened by link.

| # | Where it shows | Exact text | Fixed or built from data | Rule breaks |
|---|---|---|---|---|
| 9.1 | Header title — learn.tsx:98 | `Learn Center` | fixed | |
| 9.2 | Header sub-title — learn.tsx:98 | `3-digit draws from zero to expert` | fixed | |
| 9.3 | Intro — learn.tsx:101 | `Most members only know how to engage at their local retailer in their home state. We'll teach you everything — from placing your first number to understanding ZK6 signals — in plain English.` | fixed | |
| 9.4 | Tip label — learn.tsx:121 | `Quick Tip` | fixed | |
| 9.5 | Tip text — learn.tsx:123 | `Always start with BOX on new signals. Once you're comfortable, layer in straight arrangements for the primary tier.` | fixed | B2-other: tells the user how to place numbers |
| 9.6 | Bottom card title — learn.tsx:127 | `Ready to see your signals?` | fixed | |
| 9.7 | Bottom card text — learn.tsx:128 | `Once you understand the basics, your daily K6 Slate is waiting.` | fixed | |
| 9.8 | Bottom card button — learn.tsx:131 | `Start with ZK6` | fixed | |
| 9.9 | Back link, top and bottom — learn.tsx:145, 195 | `All Topics` | fixed | |
| 9.10 | Back link (read aloud) — learn.tsx:143, 193 | `Back to all topics` | fixed | |
| 9.11 | Topic 1 title — learn.tsx:36 | `What is a 3-digit draw?` | fixed | |
| 9.12 | Topic 1 summary — learn.tsx:37 | `The most popular daily state-run draw in America.` | fixed | |
| 9.13 | Topic 1, part 1 title — learn.tsx:39 | `The Basics` | fixed | |
| 9.14 | Topic 1, part 1 text — learn.tsx:39 | `A 3-digit draw is a state-run game where you choose 3 digits (000–999). Each state runs it 1–2 times per day — a Midday draw and an Evening draw. You select 3 numbers and try to match the drawn combination from your state's official draw.` | fixed | |
| 9.15 | Topic 1, part 2 title — learn.tsx:40 | `How the Tiers Work` | fixed | |
| 9.16 | Topic 1, part 2 text — learn.tsx:40 | `Straight: match all 3 digits in exact order → primary tier (highest secondary return).\nBox: match all 3 digits in any order → secondary tier (lower per-arrangement return, better odds).\nStraight/Box combo: place both on one ticket — match the primary tier on exact order, or the secondary tier on any order.` | fixed | B3: "odds"; B5-other: "return" wording about what a match pays |
| 9.17 | Topic 1, part 3 title — learn.tsx:41 | `Where Do You Place a Number?` | fixed | |
| 9.18 | Topic 1, part 3 text — learn.tsx:41 | `Walk into any gas station, convenience store, grocery store, or state-authorized retailer. Ask for the 3-digit draw or look for the state's draw terminal. Most states also allow online entry through their official site.` | fixed | |
| 9.19 | Topic 2 title — learn.tsx:45 | `Box vs Straight` | fixed | |
| 9.20 | Topic 2 summary — learn.tsx:46 | `The two arrangements — and why Box is the smarter approach.` | fixed | B2-other: "Box is the smarter approach" |
| 9.21 | Topic 2, part 1 title — learn.tsx:48 | `Straight Arrangement` | fixed | |
| 9.22 | Topic 2, part 1 text — learn.tsx:48 | `You must match ALL 3 digits in the EXACT order they are drawn. Example: 4-2-7 is placed. If 4-2-7 is drawn, the arrangement matches. If 7-2-4 is drawn — it does not match. Primary tier: higher per-arrangement return, but a tighter match requirement.` | fixed | B5-other: "higher per-arrangement return" |
| 9.23 | Topic 2, part 2 title — learn.tsx:49 | `Box Arrangement` | fixed | |
| 9.24 | Topic 2, part 2 text — learn.tsx:49 | `You match all 3 digits in ANY ORDER. Example: the box set {2,4,7} matches if 4-2-7, 7-4-2, 2-7-4, or any arrangement of those three digits is drawn. Secondary tier: lower per-arrangement return, but significantly better match odds.` | fixed | B3: "odds"; B5-other: "lower per-arrangement return" |
| 9.25 | Topic 2, part 3 title — learn.tsx:50 | `HitMaster focuses on Box` | fixed | |
| 9.26 | Topic 2, part 3 text — learn.tsx:50 | `The ZK6 Engine analyzes the universe of all possible 3-digit number sets (000–999). We score each SET regardless of order, then identify the optimal straight arrangement. This gives you the analytical edge of box analysis with the straight-arrangement return on top when both align.` | fixed | B3: "optimal", "edge", "top" (in "on top"); B5-other: "straight-arrangement return" |
| 9.27 | Topic 2, part 4 title — learn.tsx:51 | `Singles vs Doubles vs Triples` | fixed | |
| 9.28 | Topic 2, part 4 text — learn.tsx:51 | `Singles: 3 different digits (123, 456) — 6 possible straight arrangements. Most common.\nDoubles: one repeated digit (112, 344) — 3 arrangements. Less frequent.\nTriples: all same digit (111, 777) — only 1 arrangement. Rare.` | fixed | |
| 9.29 | Topic 3 title — learn.tsx:55 | `Daily Drawing Times` | fixed | |
| 9.30 | Topic 3 summary — learn.tsx:56 | `76 draws happen every day — HitMaster tracks all of them.` | fixed | |
| 9.31 | Topic 3, part 1 title — learn.tsx:58 | `Two Sessions Per Day` | fixed | |
| 9.32 | Topic 3, part 1 text — learn.tsx:58 | `Most states run their 3-digit draw twice daily:\n☀️ Midday: draws happen between 9:53 AM – 3:45 PM ET\n🌙 Evening: draws happen between 6:25 PM – 11:15 PM ET\n\nYou place your number BEFORE the draw. Most states stop accepting entries 15–30 minutes before draw time.` | fixed | |
| 9.33 | Topic 3, part 2 title — learn.tsx:59 | `Your State's Times` | fixed | |
| 9.34 | Topic 3, part 2 text — learn.tsx:59 | `Every state has its specific draw time. For example:\n• New York Midday: 2:00 PM ET\n• Florida Evening: 9:15 PM ET\n• Ohio Midday: 12:14 PM ET\n• California Evening: 9:15 PM ET\n\nHitMaster shows you all 76 daily draw times and the next upcoming draw at the top of every screen.` | fixed | B3: "top" (in "at the top of every screen") |
| 9.35 | Topic 3, part 3 title — learn.tsx:60 | `All Day Scope` | fixed | |
| 9.36 | Topic 3, part 3 text — learn.tsx:60 | `HitMaster's 'All Day' analysis combines data from BOTH Midday and Evening sessions. This gives ZK6 the largest possible historical dataset to work with — ideal when you want the strongest overall signals regardless of session.` | fixed | B3-near: "strongest"; B2-other: "ideal when you want the strongest overall signals" |
| 9.37 | Topic 4 title — learn.tsx:64 | `States & Regions` | fixed | |
| 9.38 | Topic 4 summary — learn.tsx:65 | `3-digit draws run across the US and Canada — each state is its own game.` | fixed | |
| 9.39 | Topic 4, part 1 title — learn.tsx:67 | `Each State is Independent` | fixed | |
| 9.40 | Topic 4, part 1 text — learn.tsx:67 | `Every state runs its own 3-digit draw with its own drawing equipment, its own history, and its own drawn combinations. A number matching in New York does NOT affect New York's next draw — each draw is independent.` | fixed | |
| 9.41 | Topic 4, part 2 title — learn.tsx:68 | `Drawing Method Matters` | fixed | |
| 9.42 | Topic 4, part 2 text — learn.tsx:68 | `States using physical ball machines (like TX, SC, NY, FL) produce draws with real physical randomness — slight mechanical patterns can emerge over time. States using computerized RNG are designed to be purely random. ZK6 adjusts its signal confidence accordingly.` | fixed | B6: "slight mechanical patterns can emerge over time" says some draws are not evenly likely |
| 9.43 | Topic 4, part 3 title — learn.tsx:69 | `HitMaster Covers 40+ Jurisdictions` | fixed | |
| 9.44 | Topic 4, part 3 text — learn.tsx:69 | `We track 3-digit draws in: AZ, AR, CA, CO, CT, DC, DE, FL, GA, IA, ID, IL, IN, KS, KY, LA, MI, MN, MO, NC, NE, NJ, NM, NY, OH, OK, PA, SC, TN, TX, VA, WA, WI, WV — plus Ontario, Quebec, and Western Canada.` | fixed | |
| 9.45 | Topic 4, extra card title — learn.tsx:184 | `Pro Secret: Engage All States Nationwide` | fixed; shown only on topic 4 | B3: "Secret" |
| 9.46 | Topic 4, extra card text — learn.tsx:185 | `Did you know you can legally place 3-digit numbers in multiple states from your home? Pro members unlock our curated guide showing exactly how.` | fixed | B3-near: "unlock" |
| 9.47 | Topic 4, extra card button — learn.tsx:188 | `Unlock with Pro ♛` | fixed | B3-near: "Unlock" |
| 9.48 | Topic 5 title — learn.tsx:73 | `How ZK6 Works For You` | fixed | |
| 9.49 | Topic 5 summary — learn.tsx:74 | `You don't need to understand the math — just follow the slate.` | fixed | B2-other: "just follow the slate" |
| 9.50 | Topic 5, part 1 title — learn.tsx:76 | `Your Daily K6 Slate` | fixed | |
| 9.51 | Topic 5, part 1 text — learn.tsx:76 | `Every day, ZK6 analyzes the entire 3-digit draw universe — all 1,000 possible combinations — and selects the 6 signals with the strongest signal convergence. These are your K6 Slate signals. Pro members see all 6; Free members see the top 2 as a preview.` | fixed. (In code a free user sees positions 5 and 6, not 1 and 2: `locked: isFree && idx < 4`) | B3: "top"; B3-near: "strongest"; B4: "the top 2" |
| 9.52 | Topic 5, part 2 title — learn.tsx:77 | `Reading a Signal Card` | fixed | |
| 9.53 | Topic 5, part 2 text — learn.tsx:77 | `Each signal shows:\n• The 3-digit number set and its box combination\n• Energy, Momentum, Pattern signal bars (higher = stronger signal)\n• Energy Score (0–100): how strongly the signal stands out vs. the full universe\n• Optimal Straight: the best ordering for straight arrangement\n\nSignals with Energy 65+ are STRONG. 80+ is BLAZING.` | fixed | B1: "Energy", "Energy Score"; B3: "Optimal", "best", "STRONG"; B3-near: "stronger", "strongly"; B2-other: "65+ are STRONG. 80+ is BLAZING." |
| 9.54 | Topic 5, part 3 title — learn.tsx:78 | `How to Use It` | fixed | |
| 9.55 | Topic 5, part 3 text — learn.tsx:78 | `1. Open HitMaster before your state's draw time\n2. Check the K6 Slate for your session (Midday or Evening)\n3. Find your state's signals — or use All Day for the combined slate\n4. Place the top signals as Box arrangements at your state-authorized retailer\n5. After the draw, check Results to see if your signals matched` | fixed | B3: "top"; B4: "the top signals"; B2-other: "Place the top signals as Box arrangements" |
| 9.56 | Topic 5, part 4 title — learn.tsx:79 | `Managing Expectations` | fixed | |
| 9.57 | Topic 5, part 4 text — learn.tsx:79 | `HitMaster provides data-driven analysis to help you make smarter signal choices — it is NOT a guarantee of outcomes. Every draw is independent. ZK6 identifies statistical patterns and signal convergence, but no engine eliminates randomness. Use responsibly, within your means.` | fixed | B3-near: "guarantee"; B2-other: "help you make smarter signal choices" |

---

## The four readings

The score itself (`energy`, 0–100) is the percentile rank of a number's weighted sum of these four readings across all 1,000 combinations (engines/zk6.ts:10; PickDetailModal.tsx:326-328).

### BOX
- What it measures: how often the unordered three-digit set has been drawn in the history, blended with how long since it was last drawn (60% frequency + 40% "recency pressure"), scaled against the highest value (lib/engineCore.ts:356-359; CLAUDE.md "ZK6 Engine": "historical frequency + over-due pressure. Normalized via max-norm").
- Visible names:
  - `BOX` — number card chip and bar (PickCard.tsx:262, 430); Signal Check row and share text (HeatCheckModal.tsx:445, 287); "Why this signal?" footer (PickExplainerModal.tsx:201)
  - `BOX SIGNAL (allday · H01Y)` — Signal Check block title (HeatCheckModal.tsx:441)
  - `BOX signal` (read aloud) — SignalBar.tsx:33
  - `ENERGY` — number detail INTEL tile (PickDetailModal.tsx:342)
  - `Energy` — "Why this signal?" sheet (PickExplainerModal.tsx:108); number detail share text (PickDetailModal.tsx:286); Slates sort chip (explore.tsx:678); Learn topic 5 (learn.tsx:77); first-run screen 2 (index.tsx:144)
  - `high energy` — number card "why" text when ≥ 0.65 (PickCard.tsx:73)
  - `B` — Slates grid tile (SlatePosterCard.tsx:65)
  - note text: `how often this box-set hits` (PickExplainerModal.tsx:108)
- Flag: named **"Energy" / "ENERGY"** — the B1 word, and the same word the app uses for the overall score ("Energy Score", "ENERGY {n}"). The note text contains "hits".

### PBURST
- What it measures: a pair reading for the three position pairs of the number (front, split, back — pair classes 2/3/4): 70% how often the pair has been drawn + 30% how long since (lib/engineCore.ts:474-478; CLAUDE.md: "position pair signal").
- Visible names:
  - `PBURST` — number card bar (PickCard.tsx:431); Signal Check row and share text (HeatCheckModal.tsx:474, 288); "Why this signal?" footer (PickExplainerModal.tsx:201)
  - `MB` — number card chip (PickCard.tsx:263)
  - `MOMO` — number detail INTEL tile (PickDetailModal.tsx:343)
  - `Momentum` — number detail share text (PickDetailModal.tsx:287); Learn topic 5 (learn.tsx:77); first-run screen 2 (index.tsx:144)
  - `Pair Momentum` — "Why this signal?" sheet (PickExplainerModal.tsx:109)
  - `pair momentum surging` — number card "why" text when ≥ 0.65 (PickCard.tsx:74)
  - `PAIR SIGNALS` — Signal Check block title shared with CO (HeatCheckModal.tsx:468)
  - `P` — Slates grid tile (SlatePosterCard.tsx:66)
- Flag: no banned word in the names. "Momentum" / "surging" describe movement over time (marked B6 where they appear as a sentence).

### CO
- What it measures: a co-occurrence pair reading — the same pair formula as PBURST, taken over pair classes 5–11, i.e. digits appearing together regardless of position (lib/engineCore.ts:474-478; engines/zk6.ts:7; CLAUDE.md: "co-occurrence pair signal").
- Visible names:
  - `CO` — number card chip and bar (PickCard.tsx:264, 432); Signal Check row and share text (HeatCheckModal.tsx:485, 289); "Why this signal?" footer (PickExplainerModal.tsx:201)
  - `PATTERN` — number detail INTEL tile (PickDetailModal.tsx:344)
  - `Pattern` — number detail share text (PickDetailModal.tsx:288); Learn topic 5 (learn.tsx:77); first-run screen 2 (index.tsx:144)
  - `Co-occurrence` — "Why this signal?" sheet (PickExplainerModal.tsx:110)
  - `strong digit pattern` — number card "why" text when ≥ 0.65 (PickCard.tsx:75)
  - `C` — Slates grid tile (SlatePosterCard.tsx:67)
- Flag: the card text **"strong digit pattern"** contains the banned word "strong". The names themselves do not.

### DGC
- What it measures: draw-gap consistency — how regular the gaps between the set's past draws are, from 0 (irregular) to 1 (perfectly regular) (lib/engineCore.ts:127-138).
- Visible names:
  - `DGC` — number card chip and bar (PickCard.tsx:265, 433); Signal Check row and share text (HeatCheckModal.tsx:512, 290); "Why this signal?" footer (PickExplainerModal.tsx:201)
  - `CONSIST` — number detail INTEL tile (PickDetailModal.tsx:345)
  - `Consistency` — "Why this signal?" sheet (PickExplainerModal.tsx:111); number detail share text (PickDetailModal.tsx:289)
  - `CONSISTENCY SIGNAL` — Signal Check block title (HeatCheckModal.tsx:509)
  - `D` — Slates grid tile (SlatePosterCard.tsx:68)
- Flag: no banned word.

### Readings named with a flagged word

| Reading | Visible name or label | Flagged word | Where |
|---|---|---|---|
| BOX | `ENERGY` | B1 "energy" | PickDetailModal.tsx:342 |
| BOX | `Energy` | B1 "energy" | PickExplainerModal.tsx:108; PickDetailModal.tsx:286; explore.tsx:678; learn.tsx:77; index.tsx:144 |
| BOX | `high energy` | B1 "energy" | PickCard.tsx:73 |
| BOX | `how often this box-set hits` | B3 "hits" | PickExplainerModal.tsx:108 |
| CO | `strong digit pattern` | B3 "strong" | PickCard.tsx:75 |

Also note: Learn and the first-run screens say there are "3 signals — Energy, Momentum, and Pattern" (index.tsx:144, learn.tsx:77). The cards show four.

---

## How rank is shown

- **Home:** list card — medal `🥇` / `🥈` / `🥉` for ranks 1–3 and `#4`–`#6` for the rest (PickCard.tsx:126, 314-318); grid mode tile — `#{rank}` (index.tsx:731); locked card — `♛ Signal #{rank} — Oracle+`; hidden-numbers box — `#{rank}` under `Top-ranked · Oracle+ only`; no-match card — `Signal #{rank}`; free-tier match banner — `signal #{rank}`; match pop-up — `Pick #{rank}`; first-run preview — `#{rank}` and "ranked by Energy Score"; read aloud as `Signal {rank}`.
- **Number detail:** `#{rank}` badge and `PICK #{rank}  ·  ZK6` in the header (PickDetailModal.tsx:588-590). Not shown on the tabs.
- **Signal Check:** rank is not shown.
- **Pattern Explorer:** rank is not shown.
- **Budget Planner:** `#{rank}` at the start of each plan row; rows are filled in rank order.
- **Slates:** grid tile `#{rank}` chip (SlatePosterCard.tsx:96); list view uses the Home card (medals and `#n`); sort chip labelled `Rank`.
- **Track record:** `#{rank}` chip on each row, read aloud as `Slate position {rank}` (track-record.tsx:406-407).
- **Replay:** `#{rank}` on each number pill (replay.tsx:271).
- **Learn:** words only — "the top 2", "the top signals".
- Nowhere in these screens is rank written as "Posted 1st … 6th".

---

## Totals

Each row is one string. A row can break more than one rule, so the rule columns do not add up to the "rows with any mark" column.

| Screen | Strings | Rows with any mark | B1 | B2 | B2-other | B3 | B3-near | B4 | B5 | B5-other | B6 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Home cards | 262 | 91 | 16 | 0 | 15 | 38 | 17 | 19 | 0 | 0 | 12 |
| 2. Number detail (INTEL / PAIRS / ACTION) | 80 | 24 | 5 | 0 | 5 | 8 | 5 | 2 | 0 | 2 | 1 |
| 3. Signal Check | 56 | 11 | 2 | 6 | 0 | 4 | 0 | 0 | 0 | 0 | 3 |
| 4. Pattern Explorer | 52 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| 5. Budget Planner | 25 | 5 | 0 | 0 | 0 | 0 | 1 | 1 | 4 | 0 | 1 |
| 6. Slates | 84 | 15 | 3 | 0 | 4 | 3 | 4 | 2 | 0 | 0 | 1 |
| 7. Track record | 32 | 2 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| 8. Replay | 20 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| 9. Learn | 57 | 17 | 1 | 0 | 7 | 8 | 6 | 2 | 0 | 4 | 1 |
| **All screens** | **668** | **173** | **27** | **6** | **31** | **61** | **33** | **29** | **4** | **6** | **26** |

---

## Not covered / unsure

- **Text that comes from the database at run time (not in code):**
  - Board numbers, sets, scores, readings, `multiplicity` (`singles` / `doubles` / `triples`), `topPair`, draws-since, times-drawn and last-seen: `slate_snapshots.top_k_straights_json`.
  - Match rows (state codes, session words such as `midday` / `evening`, drawn digits, scope words): `adaptive_tracking` columns `matched_state`, `matched_session`, `actual_result`, `scope`, `posted_order`, `rank`, `energy_score`. These are shown raw on the Slates match feed, Track record, Home match rows and the evening card.
  - Draw results on Home, Replay and Pattern Explorer: `histories` columns `jurisdiction`, `session`, `result_digits`, `date_et`.
  - Signal Check figures: `datasets_box` (`ds_raw`, `times_drawn`, `draws_since`, `last_seen`), `datasets_pair` (`key`, `class_id`, `ds_raw`), `daily_intelligence` (`signal_box`, `signal_pburst`, `signal_co`, `signal_dgc`, `energy_score`).
  - Past-record footer on the number card: counts from `daily_intelligence` (`energy_score`, `hit_box`, `hit_straight`).
  - Engine version in the header sub-line: constant `ZK6_ENGINE_VERSION` in `constants/zk6.ts` (not read for this file); the "More" sheet reads `_engineVersion` from the snapshot's `horizons_present_json`.
- **Raw error text.** Three places show whatever error the system returns: Home message box (`Error: ${err.message}`, `Regeneration failed: ${raw}`), Signal Check error line. The wording is not in code.
- **Regenerate messages behind the admin check** were left out: `SLATE LOCKED: Hits already recorded for ${scope} on ${today}. Use force to overwrite.`, `Materializer busy with active imports`, `Missing H01Y: …`, `Slate regenerated for ${scope} • hash: …` (hooks/useDataIngestion.tsx:714-915). A non-admin gets `Admin access required` first. The Generate button and its confirm box are still visible to non-admin users (Home: anyone, when there are no numbers; Slates: premium role), so the confirm-box wording is listed.
- **Admin-only pieces left out:** `PostingAlertBanner` and its `Open Admin` label on Home (admin role only); the `{ ? , ? , ? }` redacted set on the grid tile (image export only).
- **`components/PickPosterCard.tsx` is not on any member screen.** It is used only by `app/admin-image-export.tsx` and `components/social/PublishStage.tsx` to make share images. Its strings are not counted above, but the images may be seen by the public, so for reference: `⚡ BEST EXACT`, `BOX SET`, `ZK6 v2.1`, `SIGNAL #{rank}`, `DOUBLE` / `SINGLE`, `ZK6 CONFIDENCE`, `SIGNAL BREAKDOWN`, `ENERGY` / `MOMO` / `PATTERN` / `CONSIST`, `WHY THIS ORDER`, `${pair} surging — highest recent frequency in front position`, `${pair} has strong digit co-occurrence in back position`, `${pair} confirms alignment across all 3 signal channels`, `Pair signal hidden — full content for subscribers`, `HITMASTER ZK6`, `Intelligence is your edge. Use it.`, and the five score words.
- **Strings defined but not shown anywhere** (exported from `components/PickCard.tsx`, no caller found): `signalDesc` — `Strong historical pattern`, `Low energy signal`, `Pair momentum surging`, `Pair momentum quiet`, `Strong digit relationships`, `Pattern signal weak` (PickCard.tsx:95-97); `optimalPlay` — `⭐ STRONG SIGNAL — Consider box + straight combo`, `✦ SOLID SIGNAL — Box arrangement recommended`, `◈ WATCH LIST — Box arrangement only`, `❄ SPECULATIVE — Conservative arrangement only` (PickCard.tsx:102-105). Not counted.
- **Strings in code that cannot be reached today** (counted, and marked in their rows): the `No signal data found for this combo` verdict; the `STR` plan chip; the fallback day-count toast; the 30-day chart's empty line; the `synergy` texts on the number card (`⚡ Signal synergy: …`, `⚡ SUPER SIGNAL`) — neither Home nor Slates sets that flag.
- **Whole-word matching.** B3 was applied to whole words only. Close forms are marked B3-near and counted apart: "strongest", "stronger", "strongly", "strength", "Unlock" / "unlocks" / "locked" / "LOCKED", "Top-ranked", "best-straight", "Hit" / "hit" as a verb or in the singular, "unplayed", "guarantee" / "guarantees", "oracle" in lower case, "COOL". The reviewer should decide whether these fall under B3.
- **Score words.** `ON FIRE`, `BLAZING`, `WARM` and `COOL` are not on the B3 list; only `HOT` is. All five are marked B2-other because each one grades the number.
- **"MATCH" wording.** "match" / "matches" is used throughout as the count of correct results; it is not on the list and was not marked.
- **"Pays" lines on the number detail ACTION tab and "return" wording in Learn** are outside the Budget Planner, so they are marked B5-other, not B5.
- **Price mismatch (not a wording rule):** Home says `Upgrade · $9.99/mo ♛` (index.tsx:956); Slates says `♛ Begin Pro Trial · $4.99` (explore.tsx:628).
- **Tier names are mixed:** "Seeker" / "Oracle+" / "Oracle" / "Mystic" on Home, the number card, Signal Check and Slates; "Pro" / "PRO" / "Free" on the Slates grid tile, Slates "More" tab, Pattern Explorer lock and Learn.
- **Not opened:** the paywall screen (`app/paywall.tsx`), the Number Book, Results and Account screens — they were outside the nine screens asked for, though several buttons here lead to them.
