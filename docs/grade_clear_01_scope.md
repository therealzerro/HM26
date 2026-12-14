# GRADE-CLEAR-01 — clearing a stored match after a corrected result

Scope only. Nothing here is built. Filed 2026-12-14 on Ledger's ruling:
"A match that a corrected result no longer supports must not stay on the
app's record. It runs only as an explicit Admin action with the operator's
approval each time. No regen at any point."

## 1. The gap

"Correct a result" changes the digits of a stored result. Grading
(`run-hit-detection`) only adds: it marks an unmarked row, adds a row for a
further state, or does nothing. No path sets a match back to none. So after a
correction:

| Surface | What it shows |
|---|---|
| Site (hitmasterzk) | Right at the next build. Its match view is worked out from the results each time. |
| App, reels, Pro Brief, track record | The old match, until something clears it. |

The same gap covers a downgrade: a correction that keeps the same three
digits in a different order turns a straight match into a box match, and the
stored straight stays.

## 2. What a clear writes

Grading stores one match in three places. A clear has to bring all three back
in line with the corrected results for that one board number on that one day.

| Where | What grading wrote | What a clear writes |
|---|---|---|
| `adaptive_tracking`, the number's main row | `hit_box`, `hit_straight`, `actual_result`, `actual_set`, `matched_state`, `matched_session`, `dominant_signal`, `result_at` | The best match the corrected results still support (straight before box), or no match: both flags false and the matched fields empty. `result_at` stays, because the row is still graded. |
| `adaptive_tracking`, extra rows | One added row for each further state the number matched | Rows whose state and session no longer match are deleted. Rows that still match stay. |
| `daily_intelligence`, the number's row | `hit_box`, `hit_straight`, `hit_state`, `hit_session`, `hit_result` | The same best remaining match, or all cleared. |
| `slate_snapshots.top_k_straights_json`, the number's entry | `hitType`, `hitState`, `hitSession`, `hitDate`, `hitResult` | Replaced with the best remaining match, or removed. Nothing else in the entry changes: same six numbers, same order. |

Never touched: `adaptive_tracking.combo` (part of the row's identity),
`posted_order`, `rank`, the signal columns, the board itself, and
`histories` (the correction already wrote that).

Method: work the grade out again from the day's stored results for that one
number, then write the difference. Do not edit flags by hand from the Check
screen's guess. One number on one date and board per action.

## 3. How it is logged

One `audit_logs` row per clear, action `grade_cleared`:

- date, board (midday, evening or all-day), rank, the number as posted
- old grade → new grade (straight, box or none), with the old and new state,
  session and result
- the reason typed by the operator, and the id of the result correction that
  caused it
- who: "admin app" (the app carries no user identity yet)
- a copy of every row as it stood before the change, so one clear can be
  undone by hand

The Admin screen shows the old → new line and asks for a yes before writing.
It runs only from that button, one press per clear.

## 4. What reads the stored grade

Everything below reads the stored grade and changes when a match is cleared.

**Public and member surfaces**

| Reader | Effect of a clear |
|---|---|
| Record reel strip (`scripts/reel-record-stats.ts`) | That day's tile goes from bright to dim on the next render. Reels already posted do not change. |
| Verify reels and same-day cut (`scripts/render-verify-slate.ts`, `scripts/reel-sameday.ts`) | A day can drop below the three-of-six floor (MKT-91) and stop qualifying for the public cut. Past reels stand. |
| Reel captions (`scripts/reel-captions.ts`) | Captions written after the clear no longer name the match. |
| Track record screen (`app/track-record.tsx`) | The match leaves the list and the day's grade changes. |
| Home, Slates, Results tabs and their cards (`HitHeroBand`, `HitCard`, `LastHitPill`, `DailyRecapCard`, `PickCard`, `SlatePosterCard`, replay) | The match mark and any "last match" line go. |
| Pro Brief and social images (`lib/social/publishImages.ts`, the brief exporter) | The next brief shows the corrected grade for that day. |

**Operator surfaces**

- Admin Dashboard, Match tracking, Adaptive learning, Proposal review.
- Views `v_rank_hit_rates` and `v_signal_hit_rates`.
- `compute-daily-report`, `generate-weight-proposal`, and the calibration
  and backtest scripts that read stored flags.

**The engine (read this before approving a build)**

- The engine blocks a set from the board for three days after it draws. It
  reads that from two places: the results table, and the stored match flags
  in `daily_intelligence`.
- "Correct a result" already changes the first one. A correction to a result
  from the last three days changes which sets the next board may use. That is
  true today, without this ticket.
- A clear changes the second one: a set blocked only by a stale match becomes
  usable again on the next board.
- Neither is an engine code or config change, and neither regenerates a
  board. Both change engine inputs for future boards, so both belong in the
  Check screen's wording.

## 5. What a clear cannot fix

- Reels, briefs and captions already posted.
- Push messages already sent.
- A member's screenshot.
- Reports already computed from the old grade (`engine_daily_report`,
  `signal_auc_per_day`), until they are computed again.

## 6. Open questions for a ruling

1. **The upgrade case.** A correction that turns a box match into a straight
   match for the same state and session: from the code, re-running grading
   upgrades `daily_intelligence` and the snapshot entry, but skips the
   `adaptive_tracking` row because that state and session is already
   recorded, so that row stays a box match. Not run. Should this ticket cover
   upgrades too, so one action always leaves the stored grade equal to the
   corrected results?
2. **Age limit.** Should a clear be allowed on any past date, or only inside
   the 30 days the record shows?
3. **Posted reels.** When a clear takes a posted day below the public floor,
   is anything done about the reel already out, or is it left to stand?
4. **Engine note.** Should the Check screen for "Correct a result" say, for a
   result from the last three days, that the correction changes which sets
   the next board may use?

## 7. Size of the build

One library function (work out the corrected grade for one number, produce
the row changes), one Admin action with a confirm step, and tests. Writes go
through the existing Admin write path; all three tables are already on its
list. No migration, no edge-function deploy, no engine file touched.
