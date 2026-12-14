# MKT-107 — Home first screen (Ledger spec, 12/13/2026)

Save as `docs/mkt107_first_screen.md`. Replaces the home hero in Design + Copy v2.
Everything else in v2 stands unless a line here says otherwise.

## Why
Operator review of the live page: "bland, no call to action." A visitor from a
search for "cash 3 midday" saw a slogan, six unexplained numbers and no button.
The first screen must say what the numbers are, that they are free, and what to
tap, all before any scrolling.

## Vocabulary (operator ruling R-4, supersedes MKT-107 R5 on this host)
Allowed on hitmasterzk.com: Pick 3, Cash 3, lottery, numbers, play, results,
each state's game name, "[State] Lottery" as an agency name, draw, midday, evening.
Still banned: any claim or hint that our numbers draw more often. That covers
win/winner promises, guaranteed, system, secret, formula, prediction(s), all R-B
words, most drawn, least drawn, overdue, top numbers, best numbers, lucky, sure.
"official" stays banned for our results.

## Layout, in this order
Items 1 to 5 must all be visible without scrolling on a 390 x 844 phone, with
the browser bars showing.

1. **H1**
   `Today's 6 Pick 3 numbers. Free, before the draw.`
   Smaller than the current H1: it must fit in two lines at 390px.

2. **Sub**
   `Posted every morning at 8:45 Eastern. Checked the same day against Pick 3 and Cash 3 draws in 42 states and provinces. Every match and every miss stays on the record.`

3. **The board**
   Two rows of three numbers (not three rows of two). Cells smaller than today
   so the board takes no more than about a quarter of the screen height.
   Grading animation and match styling from v2 unchanged.

4. **Stamp** (already built)
   `Board set {slate_time} Eastern, before the day's draws.`

5. **Gold button, directly under the stamp**
   Label: `Get tomorrow's numbers free`
   Goes to the free group on Facebook, with the existing utm tags.
   Note under it: `Free. The board is posted there every morning.`

6. **Proof line**
   Source: `site_public_matches`, the most recent fully graded day. One specific
   match only. Prefer a straight match; if none, any-order.
   `Yesterday: {number} drew {straight|in any order} in {State} {Midday|Evening}.`
   - Use the real date word: "Yesterday" only when it was yesterday in Eastern
     time; otherwise `On {Mon D}:`.
   - No counts, no totals, no rates, no "x of y".
   - If that day has no match: `Yesterday's board is graded on the record.`
     linking to /record/.
   - The whole line links to /record/.

7. **Find your state**
   Heading: `Find your state`
   A picker of all 39 streams linking to the stream pages. Until the stream
   pages exist, keep this block out of the page entirely (no "coming soon").
   Tri-State and Western Canada appear once each, named as in v2.

8. **Pro block**
   Line: `Pro gets all three boards before the draws: Midday, Evening and All-Day. {pro_price_display}.`
   Button: `Go Pro on Facebook` -> `social_pro_url`
   Secondary link: `See what Pro includes` -> /pro/
   Price always from config. Never a member count.

9. **Lower on the page, unchanged from v2**
   The record strip, how it works, the signal definition, and this line:
   `HitMaster does not claim its numbers are more likely to draw than any other combination. Every combination is equally likely on every draw.`

## Buttons
- The pinned bottom bar stays, with the same label as item 5. It must never
  cover the stamp, the gold button or the proof line. Hide the bar while the
  in-page gold button is on screen.
- While accounts are frozen or unbuilt: Facebook doors only on the home page.
  No "Create a free account" button and no email form here until M2 ships.

## States of the first screen
- **Before 8:45 AM Eastern, no board yet today:** H1 unchanged. In place of the
  board: `Today's numbers post at 8:45 AM Eastern.` and yesterday's graded board
  under the heading `Yesterday's board`. Button unchanged.
- **Board out, not graded:** as specified above.
- **Graded:** stamp becomes `Board set {slate_time} Eastern. Graded after the draws.`
- **No board today (missed run):** `No board was posted today.` plus the most
  recent board under its date. Never invent or backfill a board.

## Title and description
- `<title>` Today's 6 Pick 3 numbers, free before the draw | HitMaster ZK6
- `<meta description>` Six Pick 3 numbers posted every morning before the draw,
  then graded the same day against draws in 42 states and provinces. Every match
  and every miss stays on the record.

## Tests to add
- Items 1 to 5 fit in 390 x 664 (844 minus browser bars) with no scrolling.
- Proof line never contains a count, a percent or the words in the banned list.
- Proof line date word matches the Eastern date of the match.
- No element on the home page links to or names a site account until M2.
- Lint: no banned vocabulary; price string comes from config.

## Report back
Screenshots at 390px of each of the four states, and the page weight.
