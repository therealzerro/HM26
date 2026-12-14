# What a Pro member gets today — inventory

Filed 2026-12-14 for Ledger (MKT-108). Report only: nothing was built and no page copy is written here.
Status words: **REAL** = delivered today. **PARTIAL** = exists, but not Pro-gated or not reliably delivered. **NOT BUILT** = named somewhere, does not exist.
Nothing in this file says or implies that any number is more likely to be drawn than another. No member counts.

---

## A. Facebook Pro — the paid product today

### A1. First look: when Pro sees each board, against Free and public

| Board | Pro room | Free group | Public (site, Page) | Evidence |
|---|---|---|---|---|
| All-Day | 8:30 AM ET, full six numbers | 8:45 AM ET, full six | site 8:45 AM; Page cut only on a day after a 3-of-6 day | `constants/postingSchedule.ts:32-40`; `site_board_released` |
| Midday | 8:30 AM ET, full six | 8:45 AM ET, **numbers masked** | 4:30 PM ET | `postingSchedule.ts`; `scripts/reel-scopes.ts:118`; `bufferPlan.ts:82-93` |
| Evening | 8:30 AM ET, full six | 5:30 PM ET, **numbers masked** | 8:30 AM ET the next day | same |

**REAL.** The Pro room is posted by hand, "always first". The plain difference: Pro has all 18 numbers at 8:30 AM. Free has six of them 15 minutes later and never sees the Midday and Evening numbers before their draws. The public sees Midday after its draws and Evening the next morning.

### A2. Pro reels

| Kind | What the member sees | What Free / public cuts lack | Status |
|---|---|---|---|
| `allday_pro` | The All-Day board, six numbers, then each number's detail card | Same picture as the Free cut. Pro differences are the "ALL-DAY · FIRST LOOK" opener, the Pro end card, the Pro caption with the numbers typed out, and on a triple day the line naming the digits that sit on all three boards. Not sealed, on purpose. | REAL |
| `midday_pro` | The Midday board, six numbers | Free cut is masked. Pro cut carries the violet Pro Room seal: "HITMASTER ZK6 PRO · MEMBERS' BOARD", "PRO ROOM · MIDDAY", stamp "PRO ROOM ONLY · EVERY MORNING" | REAL |
| `evening_pro` | The Evening board, six numbers | Same as Midday | REAL |
| `verify` | Yesterday's board, then each row graded against the draws | One video for both rooms. The Pro room gets its own caption (`caption_pro`): which states, which were straight | REAL, shared with Free |
| `verify_midday` | Same-day Midday grade | Free room only. **Nothing for Pro.** | not a Pro item |
| `verify_public`, `allday_public`, `record_public` | Public cuts | Not Pro items | — |

Evidence: `scripts/run-daily-reels.sh:25,95-176`; `scripts/pro-room-config.ts:13-49`; `scripts/stinger-config.ts:89-128`; `scripts/reel-captions.ts:509-535,648-713`; `scripts/reel-triple-core.ts:47-63`. There is no `verify_pro` reel; that name is a caption only.

### A3. The Pro Brief (one image a day)

| Variant | What is on it | When made | Status |
|---|---|---|---|
| **Morning Pro Brief** (`pro_framed`, captured before any of the day's draws are stored) | "PRO BRIEF", yesterday's match lines per board with STRAIGHT / BOX chips, and today's Midday, Evening and All-Day boards, six numbers each (18). Triple band on a triple day. No sales footer. | By hand from Admin → Reels each morning; also "held" at the end of the daily reel run | REAL in the Pro room. Not stored anywhere durable until the new store step runs. |
| Later-state Pro Brief (same template, after draws are stored) | A board whose draws are in shows "RESOLVED" and its matches in place of its six numbers; All-Day shows "LIVE" until both parts of the day are in | Whenever the brief is rendered later in the day; the minimum-day run uploads this one | Exists. **This is the one that was on /pro/ until tonight.** |
| Free brief (`free_framed`) | All-Day six numbers; Midday and Evening shown as "releases in Pro first" | Same run | Free item |
| Public brief | Counts only, no numbers | Same run | Public item |
| Classic variants, `--frame=point|present` | Older layout; two frame styles | Optional | exist, not part of the daily habit |
| Weekly receipts (`wk_pro` …) | Sunday recap image | By hand | PARTIAL (manual, not every week) |

The state of a brief is decided by whether the day's draws are stored, not by the clock (`lib/briefResolve.ts:108-112`). The file the operator shared, `hm-brief-pro-framed-point-{date}.png`, is the Admin download name (`components/admin/ReelsView.tsx:924`); the command-line run names the same picture `hm-brief-pro_framed-{date}.png`.

**Which one the /pro/ block uses:** the morning Pro Brief, and only that one.

### A4. Captions, pins and the rest of the Pro room

| Item | Status | Evidence |
|---|---|---|
| Pro captions with the numbers typed out, on all three Pro reels | REAL | `reel-captions.ts:692-713` |
| "Members' board. It's posted in the Pro room every morning, and only there." on the Midday and Evening Pro captions | REAL | `pro-room-config.ts:49` |
| Triple Board Signal line (All-Day Pro caption, triple days) | REAL, on the days it happens | `reel-triple-core.ts` |
| Brief caption for the Pro group; daily anchor question as first comment; "today's Pro question" | REAL when the operator posts from the sheet | `scripts/render-captions-pdf.ts:119-198` |
| Day 1 / 3 / 21 welcome comments | PARTIAL (by hand, per member) | same |
| Pinned guide "HOW TO READ YOUR BOARD" | PARTIAL (the sheet stopped printing it 2026-10-17; whether the pin is still up is the operator's to confirm) | `:60-66` |
| "Minimum Pro day": brief only, when the full run cannot be made | REAL as the fallback | `REEL_COMMANDS.txt:35-41` |
| Anything in the Pro room that is a tool (search, alerts, history) | NOT BUILT | — |

### A5. Last 30 days, what the runs made for Pro (dates only)

From `marketing_reels`, Nov 14 to Dec 13. "Made" means a Pro reel row exists for that day; "marked posted" is the operator's own mark and is incomplete.

- **All three Pro reels made:** Nov 16, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30, Dec 1, 2, 3, 4, 6, 7, 10, 11, 12, 13.
- **Two of three (no Evening Pro):** Nov 17, Dec 5.
- **No Pro reel made:** Nov 14, 15, 18, 23, Dec 8, 9.
- Whether the Pro Brief went out on the six missed days is not recorded anywhere the code can read. Operator to confirm.

---

## B. The app, screen by screen

**One fact governs this whole section.** Today the app decides Free or Pro from a value stored on the device. The paywall's Subscribe and Restore buttons set it to Pro without payment (`app/paywall.tsx:76,101`), and every table behind these screens can be read with the public key. So **no Free/Pro difference in the app is enforced today; each one is hidden in the interface only.** The server-side Pro check (`is_pro()`, M3) exists and is not yet used by any screen. M5 is where this changes.

| Screen | What it shows | Free today | Pro today | Enforced? | Status as a Pro item |
|---|---|---|---|---|---|
| Home (`app/(tabs)/index.tsx`) | Today's board for the chosen part of the day; per number: rank, the posted order, an energy score and four signal bars; today's matches; streak and recap | Ranks 5 and 6 only; "4 hidden" | All six | No (`index.tsx:529`) | PARTIAL |
| Slates (`app/(tabs)/explore.tsx`) | The six as list or grid, a match feed, saved slates | Ranks 5–6; "Save" disabled | All six; Save | No (`explore.tsx:265`) | PARTIAL |
| Number detail (`components/PickDetailModal.tsx`): INTEL / PAIRS / ACTION | Energy percentile, four signals, the states where the set last matched, pair readings, the posted order | Opens for visible numbers; pair readings blank | Pair readings filled | No (`:215`) | PARTIAL |
| Signal Check (`components/HeatCheckModal.tsx`) | Type any three digits, get its energy, four signals and a plain verdict | 1 a day (counted on the device) | Unlimited | No (`:86-91`) | PARTIAL |
| Pattern Explorer (`app/pattern-explorer.tsx`) | Footprint and frequency panels across every tracked state | Lock card | Full | No (interface lock only) | PARTIAL |
| Number Book (`app/(tabs)/book.tsx`) | The member's own lists and saved slates | Full. **"Add from slate" hands a Free user all six of today's numbers** (`:395-411`) | Same | No | open to all |
| Results (`app/(tabs)/results.tsx`) | The draw ledger by date and state, with which signals matched | Full | Full | — | open to all |
| Track record (`app/track-record.tsx`) | Every match: date, rank, posted order, state, signals | Full | Full | — | open to all |
| Replay (`app/replay.tsx`) | Past boards, all six, against what was drawn | Full | Full | — | open to all |
| Learn (`app/(tabs)/learn.tsx`) | Reading guide; a locked "Pro Secret" tile with nothing behind it | Same | Same (lock shows for Pro too) | — | NOT BUILT (the locked tile) |
| Budget Planner (`components/BudgetPlanner.tsx`) | Splits a stake across the numbers the member can see | Works, on ranks 5–6 | Works, on all six | No | open to all |
| Coverage, Intelligence, ZK30 | Operator tools | Redirected | Redirected | admin only | not member items |
| Notifications | Push by channel choice | Same | Same | — | open to all |
| Share | Share a visible number or a Signal Check | Same | Same | — | open to all |
| Followed states | Filters matches to the member's states | Same | Same | — | open to all |
| Per-state / cross-state views | State filter on matches and Track record; "matched in" state trail on a number; Pattern Explorer across states | Same except Pattern Explorer | — | — | PARTIAL |

**Rank and order.** Every board is shown in rank order 1 to 6, each number in the exact order it was posted. Free's "ranks 5 and 6" is the app's old rule; the M5 ruling replaces it (Free: the whole All-Day board at 8:45; Midday and Evening after public release; Pro: all three when written).

### B2. Things the app's own copy calls Pro that are not gated, or do not exist — for the operator to rule

| The app says | What is true | File |
|---|---|---|
| "Optimal straight per signal" / "Best Straight ✗" for Free | Free sees the posted order on every number it can see | `account.tsx:40,330`; `PickCard.tsx:342` |
| "Budget Planner — Free: No" | Free has it | `paywall.tsx:60`; `index.tsx:963` |
| "Match History ✗" / "Previous Matches: Summary vs Complete history" | Track record, Results and Replay are fully open | `account.tsx:332`; `paywall.tsx:63` |
| "Signal Checks ✗" for Free | Free gets one a day | `account.tsx:329` |
| "Full pattern depth analytics" | Only Pattern Explorer is locked; number detail is full except pair readings | `account.tsx:41` |
| "Detailed Reasons: Summary only" | Free gets the full INTEL tab | `paywall.tsx:62` |
| "Live Updates: 15-min delay vs Real-time" | No delay exists | `paywall.tsx:61` |
| "Daily regenerations 3/day" for Pro | Regeneration is operator-only; the button fails for Pro | `explore.tsx:614-621` |
| "Watch ad to unlock" | Not built; routes to the paywall | `LockedPicksSummary.tsx:9-17` |
| "Oracle+ unlocks Slate by State and 4-digit analytics" | Not built | `book.tsx:489` |
| "Try Oracle+ 5 days free" | The paywall sells a 5-day pass instead; neither is real | `TrialOfferBanner.tsx:42` |
| Learn "Pro Secret" | Nothing behind it | `learn.tsx:183-188` |
| "Subscription renews automatically. Manage or cancel in your App Store…" | False today: no store subscription exists. Now listed under BRAND-11. Never ships in the web build. | `account.tsx:368` |

**Tier names a member can see:** "Seeker" (Free), "Oracle+" (Pro), "Mystic" (the admin role, shown as a crowned tier) at `account.tsx:249` and `index.tsx:795`. "Mystic" is only reachable through the triple-tap, which is out of the web build under the M5 ruling. So on the web a member would see "Seeker" and "Oracle+" unless Ledger renames them.

---

## C. What the operator says Pro is

The plan card (`app/(tabs)/account.tsx:38-45`), with the operator's correction on item 1.

### 1. All 18 signals (six on each of the Midday, Evening and All-Day boards)
- **Screen:** Home and Slates, with the part-of-day switch. The member sees six numbers per board in rank and posted order.
- **Free today:** ranks 5 and 6 of each board in the app. In the Free Facebook group: All-Day in full, Midday and Evening masked.
- **Enforced:** no.
- **To enforce for the web build:** close `slate_snapshots`, `daily_intelligence` and `adaptive_tracking` to the public key; serve boards through one function that checks `is_pro()` and the release clock (Free: All-Day at 8:45, Midday and Evening after public release; Pro: all three as soon as written). One migration, plus the Home / Slates / Book reads switched to it. The Number Book "Add from slate" leak closes with it.
- **Status: REAL on Facebook, PARTIAL in the app.** The card's "All 6 K6 Slate signals" undersells it; 18 is the true count.

### 2. Optimal straight per signal
- **What it is in the code:** `bestOrderFor` (`lib/engineCore.ts:571`). For a three-digit set there are six possible orders. The engine scores each by adding its position-pair readings (first two digits, last two, outer two) across the history windows, and posts the highest. That order is the "posted order": it is what every board, reel and brief shows, and what a straight match is graded against.
- **Screen:** the digits on every number card (Home, Slates), and the ACTION tab of number detail.
- **Free today:** sees the posted order on every number it can see. On the public site the All-Day board is also shown in posted order.
- **Enforced:** no, and it cannot be separated from item 1: whoever sees a number sees its order.
- **To enforce:** nothing beyond item 1. If the operator wanted Free to see a set without its order, the board function would return the digits sorted for Free, and the public site and Free reels would have to change too. Not recommended; say so if wanted.
- **Status: REAL, but not a separate thing from item 1.** Ledger's wording, "the exact order we post for every signal", is accurate. It is true of 18 numbers for Pro and 6 for Free.

### 3. Unlimited Signal Checks
- **Screen:** Signal Check. Type three digits; see energy, four signals, a verdict line.
- **Free today:** one a day, counted on the device (clearing storage resets it).
- **Enforced:** no.
- **To enforce:** a server function `signal_check(digits)` that counts per member per Eastern day and skips the count for `is_pro()`; close `datasets_pair` and `daily_intelligence` to the public key. One migration, one screen change.
- **Status: PARTIAL.**

### 4. Full pattern depth analytics
- **Screen:** Pattern Explorer (footprint and frequency across states) and the pair readings on number detail.
- **Free today:** lock card on Pattern Explorer; blank pair readings.
- **Enforced:** no.
- **To enforce:** read policies on the pattern and pair tables that require `is_pro()`. Per-state pair tables and a state filter are new builds (accepted for M5).
- **Status: PARTIAL.**

### 5. Budget Planner tool
- **Screen:** a panel on Home. It splits a stake the member types across the numbers on screen.
- **Free today:** has it, on the numbers Free can see.
- **Enforced:** no.
- **What a Pro-only gate would touch:** only whether the panel is drawn (`index.tsx:963`). It is arithmetic on the device, so there is nothing for the server to refuse; the real limit is which numbers the member was served (item 1). M5 ruling keeps it reachable from the member home.
- **Status: open to all.** Would be PARTIAL if made Pro.

### 6. Match history & stats
- **Screens:** Track record, Results, Replay.
- **Free today:** all three in full.
- **Enforced:** no.
- **What a Pro-only gate would touch:** the read on `adaptive_tracking` (a policy by `is_pro()`, or a function that gives Free a shorter window); Track record is also the picture the verify reel films, which the rig reaches with the admin key, so the reels are unaffected. **Conflict to rule:** the public site already shows 45 days of record to anyone, and the Free group gets the verify reel daily. A gate here would make the signed-in app show less than the public site.
- **Status: open to all.**

### Operator's own words (blank, for him)

> What do you consider the Pro features, in your own words?
>
> 1.
> 2.
> 3.
> 4.
> 5.
> 6.

Compared with A and B: items 1 and 2 are the product members receive every morning today. Items 3 and 4 exist in the app but are not enforced. Items 5 and 6 are open to everyone. Nothing on the card mentions the two things Pro most clearly has that Free does not: the 8:30 first look, and the Midday and Evening boards before their draws.

---

## D. Notes for the Pro page (operator asked: what will move a reader)

These are observations from the REAL column, not copy. Each one is a fact the page can state as it is.

1. **Lead with the difference a reader can count: 18 against 6.** Free shows six numbers a day. Pro shows eighteen. A number is easier to want than a feature list.
2. **Show the thing itself.** The morning Pro Brief is the product on one screen. Yesterday's, shown whole, lets a reader see exactly what they would have had. It is proof by showing, and it claims nothing. (This is why the block must be the morning variant.)
3. **Make the Free reader notice what is masked.** They already see Midday and Evening with the numbers covered, every day. The page only has to name it: "the two boards you see covered are open in Pro."
4. **Time is concrete.** "8:30 AM, before the Free release and before every draw of the day" is checkable against the reader's own morning.
5. **Routine over features.** What members actually receive is a daily habit: brief at 8:30, three boards, yesterday graded in the open. A reader pictures a morning more easily than a toolset.
6. **The graded record is the trust line, and it must stay honest.** Matches and misses both shown; late boards not counted. Say that plainly; it is the strongest reason to believe the rest. No match counts as a selling line, no likelihood words.
7. **Price as a small daily number is true** ($4.99 a month) and can sit beside the door. Both doors, same Pro.
8. **Leave out everything in B2.** Each of those lines is a promise the product does not keep today.

What the page cannot use yet: Signal Check limits, Pattern Explorer, pair tables, Budget Planner, match history. They are PARTIAL or open to all until M5 enforces them.
