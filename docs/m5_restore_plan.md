# M5 restore plan — the member web build as the classic app (for Ledger)

2026-12-14. Answers Ledger's direction change of 1:09 PM ET. Nothing here is built.
Nothing ships to the member host until the operator has seen the first restored
screen on his phone.

## 1. Strings

`docs/web_member_strings.md` is in the repo: 668 strings on nine classic screens, 173 marked.
It does NOT cover four screens the restore brings back: Number Book, Results, Account
(notification settings included) and the tab bar. Their strings will be listed in the same
form before those screens are built. The paywall screen is not restored (rule 2).

## 2. How the classic screens run on the member functions

Today every classic screen reads tables directly with the public key (no server functions).
The approach: keep the classic LOOK (theme, tab bar, number card, grid tile, detail sheet,
layouts) and put a member data layer under it. The classic route files stay out of the
bundle; each screen is rebuilt in `app/(member)/` from the classic components, fed only by
`member_*` functions. The build check that scans the bundle for table reads stays.

| Classic screen | Runs today on existing functions? | New server function needed |
|---|---|---|
| Look, tab bar (Home, Slates, Results, Number Book, Profile), dark theme, light/dark switch | Yes | None |
| Home: board cards, matches today, last-match pill, evening recap, 30-day chart, onboarding | Mostly: boards, matches, results | **A** for the card's draws-since / times-drawn / last-seen and top pair |
| Slates: list, grid, saved slates, match feed | Yes (saved slates stay on the device, as in the app) | **A** for the same card fields |
| Number detail: INTEL / PAIRS / ACTION | INTEL and the 30-day trail: yes | **A**, and **B** for PAIRS (Pro) |
| Number Book: named lists, saved-slate records, activity card | Yes (device storage; activity from results) | None |
| Results | Yes | None |
| Track record | Yes | None |
| Replay | Yes, posted boards only (see 5c) | None |
| Check a number | Board, score, readings, 30-day draws: yes | **D** for all-time times drawn, draws since, last seen, pair rows |
| Pattern Explorer: one number | Yes (`member_pattern`) | None |
| Pattern Explorer: Frequency tab, gap and expected figures | No | **C** |
| Learn | Yes (static) | None |
| Budget Planner | See 5d | None |
| Notification settings | See 5e | None on the web |
| Share | Yes (the app's own text share works in a browser) | None |
| Account: counts of draws and states tracked | No | **E** (small) |

New server functions. Each is read-only, additive, and needs the operator's yes:

- **A. Board card fields.** For boards the member may already see: draws since, times drawn,
  last seen, top pair, as stored with the board. Same Free / Pro, release and late-board rules.
- **B. Pair readings (Pro).** The three digit pairs of one number: times drawn, from the
  national one-year pair table.
- **C. Pattern frequency (Pro).** For a window (30 days, 90 days, full record): all 220 sets
  and 55 pairs with observed count, expected count and draws since the latest draw. Today the
  app downloads up to 60,000 result rows and counts in the browser; the server would count.
- **D. Check a number, long history.** All-time times drawn, draws since, last seen for any
  three digits, plus its pair rows. Adds to the existing function.
- **E. Account counts.** Number of draws and of states on record.

## 3. Order

1. **Look and navigation**: dark theme, the app's tab bar and header, on the member screens
   that exist. This is the first screen the operator sees on his phone.
2. **Home** as the app has it, less rule 2 items.
3. **Slates** (list, grid, saved slates, match feed).
4. **Number detail**, three tabs (function A, then B on the operator's yes).
5. **Results, Track record, Replay.**
6. **Number Book.**
7. **Check a number** in the app's form (function D), keeping "always returns something real".
8. **Pattern Explorer** with the Frequency tab (function C).
9. **Learn, Budget Planner, Account, notification settings, share.**

Each step: strings from Ledger first, build, member tests, bundle scan, local phone-size
screenshots, then the operator's eyes. No upload before step 1 is seen.

## 4. The simplified screens already built

Kept: every server function (`member_access`, `member_boards`, `member_matches`,
`member_results`, `member_signal_check`, `member_pattern`), `lib/memberData.ts`,
`lib/memberAuth.ts`, the sign-in pages, the gate, the bot check, the tests of the Free / Pro
rules. Replaced: the presentation in `components/member/` (light pages, plain tool buttons,
text nav) and `constants/memberHomeCopy.ts` where the classic string returns. The light
sign-in page stays unless ruled otherwise (it is the web-only page, not an app screen).

## 5. Things found that need a ruling

a. **The "streak" block (held).** It shows `🔥 {n}d` and `· next {milestone}` (milestones 3, 7,
   14, 30, 60, 90). It counts consecutive Eastern days the app was OPENED on this device.
   Nothing in it depends on boards or matches. One missed day is forgiven once a calendar
   month ("freeze"). Stored on the device only. Its pop-ups: "❄️ Streak freeze used — your
   N-day streak is safe!", "🔥 3-day streak! Keep it going.", "🔥 1 week streak!",
   "🔥 2 week streak!", "🔥 1 month streak — legend.", "🔥 60-day streak!", "🔥 90-day streak!".
b. **Pay and entry-price lines.** Every figure is typed into the code, one scale for all
   states: entry $0.25; straight pays $225; box pays $37.50 (three different digits), $75
   (a pair), $225 (three the same). No per-state table, no config row. Files:
   `components/PickDetailModal.tsx:478–506`, `components/BudgetPlanner.tsx:8–17` (which also
   assumes 32 states). They are NOT checked per state, so by Ledger's condition ("only if
   correct for every state shown") they cannot ship as they are.
c. **Replay** in the app shows superseded boards too. The late-board rule is unchanged, so
   the member Replay shows posted boards only.
d. **Budget Planner** in the app is built on those pay figures ("→ $X / match"). The member
   planner already built has none. Which one ships depends on (b).
e. **Notification settings.** In a browser the app's push code reports "unsupported" and
   registers nothing. The settings screen can be shown as in the app, but its switches would
   do nothing on the web. Show it, or leave it for the phone app?
f. **Home onboarding** carries a typed-in claim: "Join 2,400+ Members… 18 states". Not read
   from data.
g. **Classic Free lock.** The app covers posted 1st–4th for Free in the browser. The ruled
   split (rule 5) replaces it: Free sees the whole All-Day board, nothing of the other two
   before release. The "locked numbers" summary and its "watch to unlock" go (rule 2).
h. **Removed under rule 2, confirmed present in the app:** trial banner, "watch ad" (a toast
   only, no ad code), regeneration and its credits (Pro "3 a day" display), the paywall page
   with $4.99 / $9.99 / $89.99 typed in, Subscribe / Restore (both do nothing real),
   triple-tap, the role switcher.
i. **Two existing defects in the app**, not to be copied: "Add from slate" in the Number Book
   adds all six numbers including covered ones, in the wrong digit order; "Save to Number
   Book" on number detail writes a different list shape from the Number Book itself.

## 6. Loading speed

Measured today (one script file each):

| Build | Size | Compressed (gzip) |
|---|---|---|
| Member build now | 2.2 MB | 545 KB |
| Classic web build, everything (operator screens included) | 5.8 MB | 1.18 MB |

The member build now already misses 3 seconds on slow 4G (sign-in readable at 7.9 s; fast 4G
3.3 s). The restored build adds about 15,400 lines of screens and shared pieces, with charts
and animation. Estimate, not measured: 3.0–3.5 MB, 750–900 KB compressed, if it stays one file.

What will be done: split the build by screen, so the sign-in page loads only the shell and
each screen loads when opened; keep operator code and the engine out as now; measure after
step 1 and after every step, and report the figures. Whether 3 seconds on slow 4G is reachable
for the sign-in page will be known after the split is measured, not before.
