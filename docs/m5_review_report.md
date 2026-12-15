# Web app review — A1, A2, A3 (Ledger work order 2026-12-15 3:40 PM)

**Sample rows only. Nothing here was deployed. No fix has been made yet except where marked RULED.**

## Fixed since the first pass (pictures of these screens were retaken)

| Fix | State |
|---|---|
| Pattern Explorer and Budget Planner: covered state inside the app for Free (Ledger 3:59 PM); no screen sends a member out of the app | built, tested, pictured (`11_patterns__*__free__*`, `13_budget__*__free__*`) |
| Home loading line: member phrases in place of the classic app's eight | built, tested, pictured |
| Home load-failed line: padded | built, pictured |

None of this is on the preview address until the operator's `member-deploy` run.

## After P1 and P2 (Ledger 4:26 PM) — built, not deployed; every picture retaken

| Measure | Before (A1) | Now |
|---|---|---|
| Views pictured | 640 pictures | 560 views, 772 pictures (content-height ones included) |
| Page errors | 0 | 0 |
| Sideways overflow | 0 | 0 |
| Controls taking a tap on under 44 px | on 9 of 13 screens | 0 |
| Raw dates on screen (2026-12-15, 12-15) | Record, Replay, Patterns, Check | 0 |
| "See Pro" buttons and links to the Pro page | Home, Slates, number sheet | 0 |
| Home, slow 4G, 4x: first board number readable | 11.5 s | 4.3 s (line: 4.5 s) |

New views: `24_home-midday`, `25_home-evening`, `26_slates-midday`, `27_slates-allday`, `28_pro-sheet`. Pictures are taken with the clock fixed at 10:00 AM Eastern on the sample day.

## P0 — speed and the stray file (Ledger 4:26 PM), built, not deployed

Slow 4G (1.6 Mbps, 150 ms), processor slowed 4x, median of 3 runs, Home, first board number readable.

| Step | Readable at | Downloaded before it | Script (brotli) |
|---|---|---|---|
| Before | 11.5 s | 2,208 KB | 476 KB |
| P0.1 fonts as subset WOFF2, small logo and background | 5.6 s | 752 KB | 476 KB |
| P0.4 operator file and direct table read out | 5.3 s | 750 KB | 474 KB |
| **Target** | **under 4.0 s — missed by 1.3 s** | | |
| P0.3 trial only: no animation or gesture packages | 4.4 s | 590 KB | 328 KB |

What is left is the single script file. P0.3 is a proposal: it is not in any build.

## A1. Pictures

`docs/m5_review_shots/` — 640 pictures, 23 MB, made by `scripts/member-review-shots.ts` from a local build.

File names read in order: `NN_screen__state__tier__width__theme.png`; `_full` is the whole screen on a tall window.
- **States:** `open` (rows present; for Free this is also the covered state of Pro content), `loading` (the calls never answer), `error` (the calls fail), `empty` (the calls answer with no rows). Sign-in has `open`, `sent`, `bad-address`, `error`.
- **Tiers:** `free`, `pro` (`visitor` for sign-in). **Widths:** 390, 1280. **Themes:** dark, light.
- Screens 16–23 are inner views reached by a tap (number tabs, the check answer, slates list / matches / more, frequency), open state only.
- `_measured.json` holds, per picture: sideways overflow, controls under 44 px, page errors.

**What I looked at, and what I did not.** I read contact sheets of every screen at 390 in dark and in light, and four screens at 1280. I did not open all 640 one by one. The measured columns below (overflow, tap targets, page errors, the word check) cover every picture.

**Across all pictures:** page errors 0; sideways overflow 0; a word check of all 984 distinct on-screen lines against the barred lists found 1 barred word (Home loading line).

## A2. One table per screen

### 01 Sign-in

| | |
|---|---|
| Matches the classic app | New for the web (no classic screen). Create-account face, "Check your email", bad-address and send-failure lines all render. |
| Differs, and under which ruling | Web-only page (ruled). |
| Unruled strings | None found by the word check. |
| Defects seen | 1. Always light: it ignores the dark setting the rest of the app opens in (a visitor goes light → dark on entry).<br>2. At 1280 the form is a phone column on an empty page (acceptable; no fault). |
| Controls under 44 px (measured, width × height) | none measured |

### 02 Home

| | |
|---|---|
| Matches the classic app | Header, three board tabs, score strip, 30-day line, match banner, today's matches, six number cards, Check button, tab bar. |
| Differs, and under which ruling | Free sees All-Day only with the Pro block under the cards (rule 2: no in-app purchase table). |
| Unruled strings | **Loading line uses the classic app's eight phrases**, never ruled for members: "Consulting the data oracle…", "Filtering for box-set conviction…", "Cross-checking yesterday's hits…" (barred word), "Picking from 1,000 candidates…", and four more (`components/LoadingPhrase.tsx`). |
| Defects seen | 1. Error state: "We could not load your boards. Try again." sits flush against the left edge (no padding).<br>2. Before the rows arrive the Evening tab is selected; Free then jumps to All-Day (tab flicker).<br>3. 1280: the phone column is stretched to the full 1280 px; the three boards are not side by side; text stays phone-size.<br>4. The header logo is the 5.1 MB app icon file (see A3). |
| Controls under 44 px (measured, width × height) | More 36x36; ☀️ Midday 413x34; 🌙 Evening 413x34; ◈ All Day 413x34; 🔥 Check 95x41; ☀️ Midday 117x34; 🌙 Evening 117x34; ◈ All Day 117x34 |

### 03 Slates

| | |
|---|---|
| Matches the classic app | Board tabs, List / Grid switch, Signals / Matches / More, six tiles with stamps, readings bar. Grid is the default (operator, 12/15). |
| Differs, and under which ruling | No saved-slate sharing to Facebook; Free sees the covered Midday / Evening note. |
| Unruled strings | None found by the word check. |
| Defects seen | 1. **Light mode: grid tiles are a muddy dark grey on the light page**; digits and stamps lose contrast (dark-only colours left in the tile).<br>2. List / Grid switch is 46×23 px; the gear is 32×32.<br>3. 1280: two columns of tiles stretched 620 px wide each. |
| Controls under 44 px (measured, width × height) | Slate display controls 32x32; List 46x23; Grid 48x23; Signals 412x37; Matches 412x37; More 412x37; Signals 115x37; Matches 115x37 |

### 04 Number detail

| | |
|---|---|
| Matches the classic app | INTEL / PAIRS / ACTION tabs, score ring, four readings, drawn-in-30-days block. |
| Differs, and under which ruling | Function A and B figures come from the server functions. |
| Unruled strings | ACTION tab "pays" lines were marked B5-other in the strings file and are still unruled. |
| Defects seen | 1. **The STRAIGHT MATCH stamp overlaps the title and the set** at the top of the sheet (390, both themes).<br>2. A number that is not on a visible board shows one line and "Back to the board" on an otherwise empty screen; in loading and error states the same empty screen shows (no loading or error line of its own). |
| Controls under 44 px (measured, width × height) | INTEL 427x39; PAIRS 427x39; ACTION 427x39; INTEL 130x39; PAIRS 130x39; ACTION 130x39 |

### 05 Signal Check

| | |
|---|---|
| Matches the classic app | Sheet form, three-digit field, Check button, definition line. |
| Differs, and under which ruling | Always answers (function D); no daily limit line. |
| Unruled strings | None found by the word check. |
| Defects seen | 1. A link that carries a number (`/check?n=580`) fills the field but does not run the check; the member must tap Check.<br>2. Loading and error states look the same as the empty form until Check is tapped (expected). |
| Controls under 44 px (measured, width × height) | See every draw of 5-8-0 490x40; 📤 Share this analysis 490x39; See every draw of 5-8-0 320x40; 📤 Share this analysis 320x39; Look it up in Pattern Ex 490x40; Look it up in Pattern Ex 320x40 |

### 06 Results

| | |
|---|---|
| Matches the classic app | Day chips, All / Mid / Eve filter, matches-today card, state cards with replay. |
| Differs, and under which ruling | Results are open to Free (ruled 12/14, m5f). |
| Unruled strings | "Results Ledger" title and "Clusters" control: in the classic app, not in the member strings file (that file did not open Results). |
| Defects seen | 1. Day chips are 33 px tall; "More" is 36×36.<br>2. 1280: single stretched column; a table would fit. |
| Controls under 44 px (measured, width × height) | More 36x36; Today 69x33; Yesterday 97x33; Dec 13 76x33; Dec 12 76x33; Dec 11 76x33; Dec 10 76x33; Dec 9 69x33 |

### 07 Number Book

| | |
|---|---|
| Matches the classic app | Empty-book card, "Create Your First List", sample list link, Learn row. |
| Differs, and under which ruling | Lists are saved on the device only (said on screen). |
| Unruled strings | Whole screen was outside the strings file ("Not opened"). |
| Defects seen | 1. "Create Your First List" is 39 px tall; "Or try a sample list →" is 30 px.<br>2. Title Case button here, sentence case elsewhere ("Try again", "Create my account"). |
| Controls under 44 px (measured, width × height) | Create Your First List 175x39; Or try a sample list → 155x30 |

### 08 Track record

| | |
|---|---|
| Matches the classic app | Period and board chips, four totals, day list, footer. |
| Differs, and under which ruling | Free: 7 / 30 / 45 days; Pro adds 90 and All. |
| Unruled strings | Title "Verified Track Record". |
| Defects seen | 1. **Period and board chips are 21 px tall** (7D, 30D, All, Midday, Evening, All Day); Back is 30×30.<br>2. Dates print as "2026-12-15" here and on Replay; everywhere else "Dec 15, 2026".<br>3. 1280: stretched list; the order asks for a sortable table (A5.3). |
| Controls under 44 px (measured, width × height) | Back 30x30; 7D 33x21; 30D 38x21; All 33x21; ☀️ Midday 69x21; 🌙 Evening 74x21; ◈ All Day 64x21; ☀️ Midday 69x22 |

### 09 Replay

| | |
|---|---|
| Matches the classic app | Seven days, per-board rows with the six numbers and what drew. |
| Differs, and under which ruling | Free sees the covered Midday / Evening line for today. |
| Unruled strings | None found by the word check. |
| Defects seen | 1. Number chips are 29 px tall; the week buttons 40 px; Back 30×30.<br>2. Raw ISO dates (as Track record). |
| Controls under 44 px (measured, width × height) | Back 30x30; ◀ Earlier 7 days 621x40; Later 7 days ▶ 621x40; ◀ Earlier 7 days 176x40; Later 7 days ▶ 176x40; 1st 681 64x29; 2nd 274 ⭐ 82x29; 3rd 905 64x29 |

### 10 Pattern Explorer

| | |
|---|---|
| Matches the classic app | Footprint and Frequency tabs, window chips, orderings, state footprint, appearances. |
| Differs, and under which ruling | Pro only. |
| Unruled strings | None found by the word check. |
| Defects seen | 1. **A Free member is sent out of the app to the site's Pro page: no covered state.** RULED 3:59 PM: covered state inside the app; to build with the A4 fixes.<br>2. Error state on a looked-up number: "Could not load drawing h…" is a 30 px line, and Back is 32×32. |
| Controls under 44 px (measured, width × height) | Back 32x32; Could not load drawing h 1248x30; Could not load drawing h 358x30 |

### 11 Budget Planner

| | |
|---|---|
| Matches the classic app | Limit field, board chips, six amount rows, split button, problem-gambling line. |
| Differs, and under which ruling | Pro only. |
| Unruled strings | None found by the word check. |
| Defects seen | 1. **Free is sent out of the app** (same ruling as Pattern Explorer).<br>2. Amount fields are 80×21 px. |
| Controls under 44 px (measured, width × height) | Back 32x32; Your limit for today 80x21; Amount for 681 80x21; Amount for 274 80x21; Amount for 905 80x21; Amount for 338 80x21; Amount for 160 80x21; Amount for 729 80x21 |

### 12 Learn

| | |
|---|---|
| Matches the classic app | Six explainer rows and their detail pages. |
| Differs, and under which ruling | Member wording (ruled 12/14–12/15). |
| Unruled strings | None found by the word check. |
| Defects seen | 1. No fault measured. Row text is cut with "…" at 390 on four of six rows. |
| Controls under 44 px (measured, width × height) | none measured |

### 13 Account

| | |
|---|---|
| Matches the classic app | Profile head, plan, state, history rows, followed states, appearance, words, account rows. |
| Differs, and under which ruling | The six listed in `MemberAccount.tsx` (no purchase table, Free / Pro names, no activity block, no notification switches, only working rows, no triple tap). |
| Unruled strings | OPS-12 operator-only strings (quoted in the channel). |
| Defects seen | 1. "Change" (state) is 48×15 px.<br>2. Loading state is a blank screen (no loading line). |
| Controls under 44 px (measured, width × height) | Change 48x15; Board › 1246x43; All-Day, Midday, Evening 1246x43; Posted 1st to 6th › 1246x43; Straight match › 1246x43; Box match › 1246x43; ZK6 score › 1246x43; Our record › 1246x43 |

### Every screen

| Finding | Detail |
|---|---|
| 1280 layout | Every screen is the phone column stretched to the full window (rows measure 1,246 px wide). No screen has a wide layout. |
| Tab bar and header buttons | Back buttons 30–32 px; "More" 36 px. |
| Operator code in the member script | `lib/subscriberAdminClient.ts` (about 3 KB) is in the member bundle. The build's marker scan passes because it looks for four screen titles only. What imports it is not traced yet. |
| Label case | Buttons mix Title Case ("Create Your First List") and sentence case. |
| Dates | Two formats on screen: "2026-12-15" and "Dec 15, 2026". |

## A3. Size and speed (Home, signed in, sample rows; server answers instant, so this is the app's own cost)

| Profile (median of 3) | First paint | First board number readable | Downloaded before that |
|---|---|---|---|
| Slow 4G (1.6 Mbps, 150 ms), processor slowed 4× | 4.2 s | **11.5 s** | 2,208 KB in 16 requests |
| Fast 4G (9 Mbps, 60 ms), processor slowed 4× | 1.9 s | 4.8 s | 2,208 KB |
| No throttle | 0.4 s | 1.0 s | 7,299 KB in 17 requests by the time the page is idle |

**Script:** one file, 2,548 KB raw, 610 KB gzip, 476 KB brotli.

| Where the bytes are | Size | Share |
|---|---|---|
| Fonts loaded before anything is drawn (Inter and JetBrains Mono weights as full .ttf files, about 335 KB each for Inter) | about 1,700 KB | about 77% of what is downloaded before the board can be read |
| Script, compressed | 476 KB | about 22% |
| After the screen is up: the header logo is the 5.1 MB app icon; a 2.6 MB background image | 7.7 MB | idle time, but on a phone plan |

| Inside the script (raw bytes) | Size | Share |
|---|---|---|
| Animation and gesture packages (`react-native-reanimated` 666 KB, `react-native-gesture-handler` 208 KB, worklets 59 KB, hammer 26 KB) | 959 KB | 37% |
| `react-native-web` + `react-dom` | 462 KB | 18% |
| Router and navigation | about 350 KB | 13% |
| All of our own code (every screen, copy, data layer) | 369 KB | 14% |
| Pattern Explorer (two files) | 12.6 KB | 0.5% |
| Chart drawing (`react-native-svg`) | 46 KB | 1.8% |

**What splitting heavy screens would save.** Splitting Pattern Explorer and the charts out of the first load saves about 59 KB raw (about 2%), near 15 KB compressed: roughly 0.1 s on slow 4G. It is not where the time is.

**What would save time, in order (estimates from the sizes above, not yet built or measured):**
1. Fonts: ship the weights in use as subset .woff2 (about 20–30 KB each) and draw before they arrive. About 1.6 MB less before the board is readable: about 8 s on slow 4G.
2. Header logo and background: a small web image in place of the 5.1 MB icon and the 2.6 MB background. No change to the first board time; 7.7 MB less per cold visit.
3. Animation and gesture packages: if the member screens can do without them on the web, up to 37% of the script (about 180 KB compressed, about 1 s download plus parse time on a slow phone). This one needs a look at what uses them before a figure can be promised.
4. Splitting screens: last, small.

Measured with `scripts/member-load-measure.ts` (Pixel 5 profile, brotli-served local build). The Phase 0 figure of 12/13 was for the whole classic web build (5.75 MB script); the two are not comparable.
