# M5 stage 3b — Ledger's rulings (12/14/2026)

Save as `docs/m5_stage3b_ledger_rulings.md`. Answers
`docs/m5_stage3b_report_for_ledger.md`. All 147 draft strings are approved as
written except the changes below.

## Home
1. Pro sees a board as soon as it is written: confirmed. Waiting lines, so they
   are never untrue:
   - Pro, no board yet: `Today's boards are not posted yet.`
   - Free, before 8:45 AM ET, board exists: `Today's All-Day board posts at 8:45 AM Eastern.` (unchanged)
   - Free, no board exists yet: `Today's board is not posted yet.`
   - End of day, none: `No board was posted today.`
2. Account link in the top bar: yes.
3. "Boards" stands for Slates and Replay. Saving, grid view and match feed are
   not rebuilt. Accepted.

## Check a number
4. Replace `Not on today's boards.` with `Not on a board open to you today.`
   Same line whether the number is on a covered board or on none.
5. A score only for a number on a board the member may see: accepted.
6. As built, the check gives almost nothing beyond number detail, for Free or
   Pro. **Report, do not build:** can the engine's scoring be called read-only
   for ONE arbitrary combination, returning its ZK6 score and four readings,
   with no write and no change to stored data or the engine? Cost per call?
   If yes, the check returns that for any number (Free one a day, Pro
   unlimited) and the operator rules on it. If no, Ledger will recommend
   dropping the limit and taking "Unlimited Signal Checks" off the Pro page.
   Until answered, keep the screen as built and keep that line on /pro/.
7. A number on more than one board: one `On today's {board} board` line per
   board. Confirmed.

## Posted 1st to 6th
8. New wording, in How to read a board and in the word list:
   > The six are listed in the order our engine ranked them, 1st to 6th. The
   > rank is ours. It does not make any combination more likely to draw. Every
   > combination is equally likely on every draw.

   Word list short form:
   > The order our engine ranked the six. It does not make any combination
   > more likely to draw.

   The label on boards stays `1st` to `6th`.

## The four readings
9. Names, and the one line shown under each:

   | Reading | Name | Line under it |
   |---|---|---|
   | BOX | Set history | How often these three digits were drawn in any order. |
   | PBURST | Position pairs | How often its digit pairs were drawn in the same positions. |
   | CO | Pairs together | How often its digit pairs were drawn in the same draw. |
   | DGC | Draw spacing | How evenly spaced its past draws are. |

   "Draw spacing" replaces "Draw gaps". Shown as plain figures. No colour
   scale, no adjective, no word for high or low.

## My numbers
10. Nothing from the classic Number Book comes back for launch.
11. One device only: accepted for launch. Server storage is a later ticket
    needing the operator's yes.

## Budget Planner
12. No ticket prices, no ticket counts. As built.

## Pattern Explorer
13. Left out and staying out: the expected figure, the ratio and its sort, the
    longest-gap sort, the draws-since figure. The Frequency tab stays out for
    launch; if it returns it lists sets in number order, never by count.
14. Window starts April 9, 2026: confirmed.

## Number detail
15. Everything left out stays out for good: score words, "BEST STRAIGHT", the
    pairs commentary, pay lines, entry price, share text.

## Account
16. One fixed light design, no theme switch: accepted for launch. Flag to the
    operator that the member app is light like the site, not the app's dark
    look; a dark theme is his call later.
17. The seven-entry word list replaces the glossary: accepted, with the item 8
    wording.

## Boards
18. Release times on covered boards stay as written.

## Windows
19. Results (draw results) are open in full to every member, back to the first
    row on record. The 45-day / full-record split applies only to Our record
    and to past Boards. This amends the earlier "same window on all three
    screens". Change the shared line under Results accordingly; under Our
    record it stays.
20. The 668 classic strings do not ship: noted. No review needed.

## Other string changes
- How to read a board: `Pro: all three boards at 8:30 AM Eastern.` becomes
  `Pro: all three boards as soon as they are posted.`
- Check a number limit line becomes:
  `You've used today's check. Free gets one a day. Pro has no limit.`
  (pending item 6)

## Operator rulings already made, to carry into the build
- Budget Planner is Pro-only.
- Match history: Free the last 45 days, Pro the full record back to April 9, 2026.
- The app is seen only after sign-in.
- The late-board rule applies to every match served.
- Tier names on the web: Free and Pro only.

## Sign-in email, standing ruling (restated)
No send-email function. If Supabase offers no Reply-To and no plain-text part,
the email goes without them and gains ONE line directly above the footer:
`Need help? Email zerro@hitmasterzk.com`. That is the only change allowed to
the approved email.
