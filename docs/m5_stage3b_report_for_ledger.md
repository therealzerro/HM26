# M5 stage 3b report for Ledger

Date: 2026-12-14. From: the build session. Status: every screen in the member-home tool list is built in member form and pushed. Nothing is deployed to a public host yet (stage 4).

## 1. What is built

The member web build now contains only member screens. The whole classic app is left out of it, and it reads no table directly: every read goes through a server function that applies the member's window (Free 45 days, Pro the full record back to April 9, 2026), the release clock and the late-board rule.

| Screen | What it does | Commit |
|---|---|---|
| Home | Your final copy (section A), as sent | `52a1ab3` |
| Results | One day at a time, by part of day; opens on the states the member follows, if any | `52a1ab3`, `d3cb782` |
| Boards | Today, then earlier days: the three boards and that day's matches | `52a1ab3` |
| Our record | Every match in the member's window, by date | `52a1ab3`, `3016ae4` |
| Number detail | Each board number links to its own page: posted place, ZK6 score, four readings, that day's matches | `8a21fe1` |
| Check a number | Three digits in; ZK6 score, four readings and the board line out; Free one a day | `f3b22f8`, `b920ba6` |
| My numbers | The member's own list, kept on the device; add a board's six in one tap | `3016ae4` |
| How to read a board | One page of fixed text | `fa40076` |
| Pattern Explorer (Pro) | Counts and past matches for three digits, with the past-draws note | `665e93a` |
| Budget Planner (Pro) | Equal split of the member's own limit, hand-editable, both fixed lines | `bfbe969` |
| Account | The ruled page unchanged, plus the menu, states you follow and a word list | `d3cb782` |

Three server functions were added and one was changed, each on the operator's yes: Check a number, Pattern Explorer, and Check a number reading the board's own row.

## 2. How each wording rule in section B was applied

- **B1 (ZK6 score):** the word "energy" appears on no member screen. The score is labelled "ZK6 score", with your sentence under it everywhere it shows.
- **B2 (no verdict):** Check a number shows the score, the four readings and "On today's {board} board" or "Not on today's boards." Nothing else.
- **B3 (banned words):** a test scans every member string for the list. None is present. The four readings carry draft names (see 3.4); none uses a banned word.
- **B4 (rank):** posted place reads "1st" to "6th" on every board and "Posted 2nd on the All-Day board" on number detail.
- **B5 (Budget Planner):** equal split by default, every amount editable, no automatic weighting, both fixed lines always on the page, and no ticket price, payout, projection or return. A test scans copy and code for those words.
- **B6 (Pattern Explorer and pairs):** counts and past matches only, with the site's past-draws note. No "expected" figure, no ratio, no draws-since figure. No pair reading is built.

## 3. Rulings needed from you

### 3.1 Home

1. **Pro before 8:30 AM.** Your line "Today's boards post at 8:30 AM Eastern." shows only while no board has come back. The server gives Pro a board as soon as it is written, so a board written at 7 AM shows at 7 AM. Confirm or change.
2. **An "Account" link sits in the top bar.** It is not in your list. It is the only way to the account page and sign-out.
3. **"Boards" stands in for both Slates and Replay.** The classic Slates extras (saving a slate, grid view, match feed) are not rebuilt.

### 3.2 Check a number

4. **Covered boards.** The board line speaks only about boards the member may see. A Free member checking a number on a covered Midday or Evening board is told "Not on today's boards." until that board is released. That is untrue in the plain sense for a few hours. Any other wording tells Free the number is on a covered board.
5. **A score exists only for board numbers.** The classic screen showed two different things under one name: a stored score for the day's ranked numbers (73 to 100 that day) and, for every other number, a different figure that always read 0 to 12. So a high score told any user "this number is ranked today" before release. The member screen returns a score only for a number on a board the member may see. Every other number reads "No ZK6 score is stored for this number today."
6. **What the check is now worth to Free.** Number detail already shows the score and readings of every number on a board open to the member, without spending the one-a-day check. For Free, the check therefore adds only the board line. Keep the "1 a day" limit, drop it, or change what the check returns.
7. **A number on more than one board.** One "On today's … board" line per board. Your copy gave the singular only.

### 3.3 "Posted 1st to 6th"

8. How to read a board says: "The labels 1st to 6th are the order the six were posted in. Every combination is equally likely on every draw." The six are stored in the engine's ranked order, so saying the order means nothing would be untrue, and saying what it means would be a claim. Rule the wording.

### 3.4 The four readings (rule B3: "report any reading named with a banned word")

9. The classic names were Energy (also the name of the overall score), Momentum or Pair Momentum, Pattern or Co-occurrence, and Consistency. None is on the banned list as written, but "Energy" breaks B1. The member screens use draft names. Please name them.

| Reading | What it measures | Draft name on member screens |
|---|---|---|
| BOX | How often the three digits were drawn in any order, with time since last drawn | Set history |
| PBURST | How often the digit pairs were drawn in their positions | Position pairs |
| CO | How often the digit pairs were drawn together | Pairs together |
| DGC | How regular the spacing between its past draws is | Draw gaps |

### 3.5 My numbers

10. **Not carried over from the classic Number Book:** several named lists, each with its own states and part of day; saved-slate records with match marks; the 30-day activity chart; the score beside a number; the sample list. Say which, if any, come back.
11. **The list stays on one device.** It does not follow the member to another browser. Keeping it on the server needs a new table and the operator's yes.

### 3.6 Budget Planner

12. The planner divides money only. It does not know what a ticket costs, so it cannot say how many tickets an amount buys. Adding that needs a per-state price table and your ruling that a cost figure is not a "return".

### 3.7 Pattern Explorer

13. **Left out on purpose:** the "Expected" figure, the observed-to-expected ratio and its sort, the "Longest gap" sort, the draws-since figure, and the whole Frequency tab (tables of every set and pair). Confirm, or say what may come back and in what words.
14. The window starts April 9, 2026 (the member record's start), not the classic screen's April 1.

### 3.8 Number detail

15. **Left out on purpose:** the score words (ON FIRE, BLAZING, HOT, WARM, COOL), "BEST STRAIGHT", the PAIRS tab and its "why this order" commentary, "Pays $225" and the other pay lines, "Entry $0.25", and the share text.

### 3.9 Account

16. **Theme is not built.** The member screens use the one fixed light design ruled for the web pages. A light/dark switch needs a ruled dark palette and a contrast check.
17. **The classic glossary was not carried over.** It says "proprietary intelligence engine", names the old tiers and uses the score words. A seven-entry word list replaces it (draft, section 4).

### 3.10 Boards

18. **Release times on covered boards.** A covered board on the Boards screen reads "Opens for Free at 8:45 AM Eastern.", "Opens for Free at 4:30 PM Eastern." or "Opens for Free at 8:30 AM Eastern the next day." The 8:45 and 8:30 times are in your home copy. The 4:30 PM line is the Midday board's release time, not a draw time, but it is new in print. Your home copy says only "open to Free after their draws". Rule whether the times stay.

### 3.11 Still open from earlier reports

19. Free's 45-day Results window is narrower than the public site's date pages.
20. The classic screens' strings: `docs/web_member_strings.md` lists 668 strings on the nine classic screens, 173 marked. None of them ships in the member build.

## 4. Every member-facing string, for review

201 strings. "ruled" means copied word for word from text you or the operator already ruled. "draft" means written by the build session and waiting for you: 147 strings. Text in braces is filled in from data.

### Home

| Text | Status |
|---|---|
| Home | draft |
| Account | draft |
| You're on Free. | ruled |
| You're on Pro. | ruled |
| {State} {Game} | ruled |
| All {State} results | ruled |
| Midday | draft |
| Evening | draft |
| Today's All-Day board | ruled |
| Today's All-Day board posts at 8:45 AM Eastern. | ruled |
| The Midday and Evening boards open to Free after their draws. Pro has all three now. | ruled |
| See Pro | ruled |
| Today's boards | ruled |
| Today's boards post at 8:30 AM Eastern. | ruled |
| Midday | ruled |
| Evening | ruled |
| All-Day | ruled |
| No board was posted today. | ruled |
| 1st | ruled |
| 2nd | ruled |
| 3rd | ruled |
| 4th | ruled |
| 5th | ruled |
| 6th | ruled |
| Yesterday: {number} drew {how} in {State} {Part}. | ruled |
| straight | ruled |
| in any order | ruled |
| Yesterday's board is graded on the record. | ruled |
| Results | ruled |
| Boards | ruled |
| My numbers | ruled |
| Our record | ruled |
| Check a number | ruled |
| How to read a board | ruled |
| Pattern Explorer | ruled |
| Budget Planner | ruled |
| Pro | ruled |
| Every combination is equally likely on every draw. A board is what we post, not a prediction. | ruled |

### Menu

| Text | Status |
|---|---|
| Home | draft |
| Results | draft |
| Boards | draft |
| Our record | draft |
| Account | draft |

### Every screen

| Text | Status |
|---|---|
| We could not load your boards. Try again. | draft |
| Try again | draft |

### Boards

| Text | Status |
|---|---|
| All-Day board | draft |
| Midday board | draft |
| Evening board | draft |
| Opens for Free at 8:45 AM Eastern. | draft |
| Opens for Free at 4:30 PM Eastern. | draft |
| Opens for Free at 8:30 AM Eastern the next day. | draft |
| Open now in Pro. | draft |
| No board was posted this day. | draft |
| Boards | draft |
| Matches that day | draft |
| No match that day. | draft |
| Every combination is equally likely on every draw. Rank and order are how we post a board. | draft |

### Boards and Results

| Text | Status |
|---|---|
| Earlier day | draft |
| Later day | draft |

### Results

| Text | Status |
|---|---|
| Results | draft |
| No result on record for this day yet. | draft |
| Midday draws | draft |
| Evening draws | draft |

### Our record

| Text | Status |
|---|---|
| Our record | ruled |
| exact order | draft |
| any order | draft |
| midday | draft |
| evening | draft |
| Our record | draft |
| Every match on our boards, graded against the draws. A board set after a draw has closed is not counted for that draw. | draft |
| No match in the period shown. | draft |

### Our record and Results

| Text | Status |
|---|---|
| Free shows the last 45 days. Pro has the full record back to April 9, 2026. | draft |
| The full record back to April 9, 2026. | draft |

### Number detail

| Text | Status |
|---|---|
| Posted {place} on the {board}, {date}. | draft |
| That number is not on a board you can see. | draft |
| The four readings | draft |
| Matches that day | draft |
| {State} {Part} drew {digits} ({how}). | draft |
| No match that day. | draft |
| This board is graded after its draws. | draft |
| Add to My numbers | draft |
| Added to My numbers. | draft |
| Already on your list. | draft |
| Look it up in Pattern Explorer | draft |
| See every draw of {number} | draft |
| Back to the board | draft |

### Check a number

| Text | Status |
|---|---|
| 1 a day | ruled |
| Check a number | draft |
| Three digits | draft |
| Check | draft |
| Enter three digits, 0 to 9. | draft |
| ZK6 score | ruled |
| A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn. | ruled |
| On today's {board} board | ruled |
| Not on today's boards. | ruled |
| All-Day | draft |
| Midday | draft |
| Evening | draft |
| Set history | draft |
| Position pairs | draft |
| Pairs together | draft |
| Draw gaps | draft |
| No ZK6 score is stored for this number today. | draft |
| You've used today's check. Free gets one a day. | draft |
| We could not check that. Try again. | draft |

### My numbers

| Text | Status |
|---|---|
| My numbers | draft |
| Keep the numbers you follow. This list is saved on this device. | draft |
| No numbers yet. Add one above. | draft |
| Three digits | draft |
| Note (optional) | draft |
| Add | draft |
| Add today's {board} board | draft |
| Added {n}. | draft |
| Already on your list. | draft |
| Remove | draft |
| Remove {number} | draft |
| Your list is full. Remove one to add another. | draft |
| Drew straight in {State} {Part}, {date}. | draft |
| Drew in any order in {State} {Part}, {date}. | draft |
| Draws shown are from {State} in the last 7 days. | draft |
| We could not save your list on this device. | draft |

### How to read a board

| Text | Status |
|---|---|
| How to read a board | draft |
| What a board is | draft |
| A board is six three-digit numbers we post before the draws. | draft |
| There are three boards a day: All-Day, Midday and Evening. The All-Day board is graded against every draw that day. The Midday and Evening boards are graded against the draws in their part of the day. | draft |
| Posted 1st to 6th | draft |
| The labels 1st to 6th are the order the six were posted in. Every combination is equally likely on every draw. | draft |
| When each board opens | draft |
| Free: the All-Day board at 8:45 AM Eastern. The Midday and Evening boards open to Free after their draws. | draft |
| Pro: all three boards at 8:30 AM Eastern. | draft |
| How a board is graded | draft |
| Straight match: our number came up in the exact order drawn. | ruled |
| Box match: the same three digits came up in any order. | ruled |
| Midday and evening are the two parts of the day a state draws in. Some states draw more than once in each. | ruled |
| A board set after a draw has closed is not counted for that draw. | draft |
| Matches and misses are both kept and both shown. | ruled |
| The ZK6 score | draft |
| A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn. | ruled |
| What a board is not | draft |
| We do not sell tickets. We are not part of any state or provincial lottery. We do not promise an outcome, and nothing here is financial advice. | ruled |
| Counts show what was drawn. They do not show what will be drawn. | ruled |

### Pattern Explorer

| Text | Status |
|---|---|
| Pattern Explorer | draft |
| Look up any three digits in the draws on record. | draft |
| Look up | draft |
| Last 30 days | draft |
| Last 90 days | draft |
| Full record | draft |
| {from} to {to} | draft |
| Drawn {n} of {total} draws on record, in any order. | draft |
| Each order drawn | draft |
| Where it was drawn | draft |
| latest {date} | draft |
| Latest draws | draft |
| Showing the newest {shown} of {n}. | draft |
| Not drawn in this period. | draft |
| On our boards | draft |
| {date}: {posted} on the {board}, {State} {Part} drew {digits} ({how}). | draft |
| No match on our boards in this period. | draft |
| {n} times | draft |
| 1 time | draft |
| Counts show what was drawn. They do not show what will be drawn. | ruled |
| We could not look that up. Try again. | draft |

### Budget Planner

| Text | Status |
|---|---|
| Budget Planner | draft |
| Set what you want to spend and split it across the numbers on your board. | ruled |
| Your limit for today | draft |
| Enter an amount, like 20 or 12.50. | draft |
| Board | draft |
| No board is posted yet today. | draft |
| Amount for {number} | draft |
| Split equally | draft |
| Planned: {planned} of {limit}. | draft |
| {left} not planned. | draft |
| Over your limit by {over}. | draft |
| Each number starts with the same amount. Change any amount by hand. | draft |
| Set a limit you can afford. Spending more does not change any combination's chance. | ruled |
| If gambling is a problem for you or someone you know, call 1-800-GAMBLER. | ruled |

### Account page additions (member build only)

| Text | Status |
|---|---|
| States you follow | draft |
| Results opens on these states. This list is saved on this device. | draft |
| You follow no states. Results lists every state. | draft |
| Following {n}. | draft |
| Choose states | draft |
| Done | draft |
| Clear all | draft |
| Your states | draft |
| All states | draft |
| No result on record for your states this day yet. | draft |
| Words we use | draft |
| Board | draft |
| Six three-digit numbers we post before the draws. | draft |
| All-Day, Midday, Evening | draft |
| The three boards we post each day. Midday and evening are the two parts of the day a state draws in. | draft |
| Posted 1st to 6th | draft |
| The order the six numbers were posted in. | draft |
| Straight match | draft |
| Our number came up in the exact order drawn. | ruled |
| Box match | draft |
| The same three digits came up in any order. | ruled |
| ZK6 score | draft |
| A ZK6 score describes how a combination sits in past draws. It does not measure how likely it is to be drawn. | ruled |
| Our record | draft |
| Every match on our boards, graded against the draws. Matches and misses are both kept and both shown. | draft |

## 5. What the operator must do by hand

1. **SES sender.** Still owed. Sign-in emails cannot be sent without it, and AWS approval can take up to 96 hours.
2. **The four deploys at the command-line sitting**, then his yes to stage 2b (closing the tables to the public key).
3. **Stage 4 host:** the Pages project for the app host, the DNS record and the sign-in return addresses.

## 6. What could not be tested

- **A real member, end to end.** No sign-in email can be sent until the SES sender exists. Every screen was tested in a browser on the exported member build with a stand-in session and sample rows.
- **An allowed Check a number.** The one-a-day counter is tied to a real account.
- **The Pro answer of Pattern Explorer through the function itself.** Its query was run read-only on live rows (2-4-8: 140 draws of 18,243, the same 140 the site's number page shows).
- **Any phone other than a 390 px browser window.**

## 7. What was checked

- No member screen reads a table directly (0 direct reads on every screen, Free and Pro).
- No operator screen text, operator call or old tier name is in the member bundle.
- No sideways scroll at 390 px on any screen.
- Signed out, every address goes to sign-in with no data request.
- The ordinary build is unchanged: it still has Admin and its own account page, and none of the member screens.
- 528 tests pass; lint has no errors.
