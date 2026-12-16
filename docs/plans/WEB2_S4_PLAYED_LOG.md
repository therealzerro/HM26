# WEB-2 section 4: the Played log (Pro). One-page plan, 2026-12-16

Plan only; nothing is built. Ledger's order (1:36 PM): a Pro member writes down a number they played, the record grades it the same way it grades boards, and the member sees their own plays. No money, no "win", nothing that implies a number is likelier.

## 1. Data: one new table (draft migration; applied only on the operator's word)

`member_plays`, one row per play:

| column | what it holds |
|---|---|
| `id` | uuid |
| `user_id` | auth.uid(), never sent back to anyone else |
| `digits` | the number, 3 digits, as played |
| `kind` | `straight` / `any_order` |
| `jurisdiction`, `session` | state and draw (midday / evening), the same codes as `histories` |
| `draw_date` | Eastern date of the draw |
| `source` | `signal` / `number_book` / `typed` (where the button was pressed, for the console) |
| `created_at`, `updated_at` | |
| `deleted_at` | soft delete |

- Unique on (user_id, digits, kind, jurisdiction, session, draw_date, deleted_at is null): the same play cannot be written twice.
- RLS on, no table grants: every read and write goes through the functions below (the M5 pattern).
- Sharing: one column on the member's profile row, `share_plays boolean default false`, plus `share_asked_at`.
- **No grade column.** A play is graded when it is read, by joining `histories` on (date, jurisdiction, session). A late result import or a correction therefore re-grades by itself; there is no second copy to repair (the lesson of BUG-162).

## 2. Functions (SECURITY DEFINER, `is_pro()` checked inside each)

| function | does |
|---|---|
| `member_play_save(p_id, digits, kind, jurisdiction, session, draw_date)` | Insert, or edit when p_id is given. **Cutoff:** refused once a result exists for that draw, or when draw_date is before today (Eastern). The rule is enforced on the server, so a play can never be written after its draw. LEDGER CHECK: the cutoff is "the result is in", not a clock time. Draw times are not known for every stream (`site/drawTimes.ts` leaves some untimed), and a clock rule would be wrong there. |
| `member_play_delete(p_id)` | The same cutoff. |
| `member_plays(p_from, p_to)` | The member's own plays with their grade: `straight` (result = digits, kind straight), `any_order` (sorted result = sorted digits), `none`, or `pending` (no result yet). Same paging as `member_results`. |
| `member_play_share(p_on)` | Sets `share_plays` and stamps `share_asked_at`. |
| `ticker_plays(p_date)` | Ticker line 6 only: shared matched plays for a day. Returns `last2` (last 2 characters of a hash of user_id, never the id), digits, grade and state. No name, no email, no count of plays, no amount. |
| `console_plays_by_day(p_from, p_to)` | Service role or operator only: plays logged and plays matched per day. No member detail. |

## 3. Screens (member app)

- **"I played this" button** on the signal detail (`MemberNumber`) and on each Number Book number. It opens a small sheet:
  - number (prefilled, editable)
  - straight / any order
  - state (defaults to the member's own)
  - draw (the next draw not yet in)
  - date (today; tomorrow allowed)
  - Save
  - Under the cutoff the sheet says "This draw is in. Plays close when the result arrives."
- **Grade marks** are the same size and look as the board stamps: gold STRAIGHT MATCH, green ANY-ORDER MATCH, plain NO MATCH. One line on a match: "Your played number matched." Never win, hit or luck.
- **My plays** (Profile → My plays), with three views:
  1. **List:** newest first, with the grade.
  2. **Calendar:** the month, with a mark on each day that has a play.
  3. **By state:** plays and matches for each state.

  The member's own totals ("12 plays · 1 straight match · 2 any-order") appear only here, on the member's own page, and never as a selling line.
- **Sharing**, asked once, at the member's first match: "Show this match in the ticker as Member ••••{last2}? No name or email is shown." Choices: Yes / Not now. Off by default. It can be changed in Profile, and "Not now" is not asked again.

## 4. What Free sees

- The button is shown. Tapping it opens the Pro sheet, with this top line: "Pro members log their own numbers, and the record grades them." Nothing is saved for Free.
- Ticker line 6 (shared Pro matches) shows to Free, like the other match lines. Its door opens the Pro sheet.

## 5. Console (MEMBERS)

- One row a day: plays logged and plays matched. No member detail, through `console_plays_by_day`.
- Read-only. It rides the next console-deploy.

## 6. Rules kept (tests)

- No money field anywhere; no win/winner/hit/luck word (copy test, the same list as the ticker).
- A play can never be saved or edited after its result is in (SQL test in the migration check, plus a unit test of the client's own refusal).
- Grades are computed on read; there is no stored grade (static test).
- Ticker line 6 carries only last2, digits, grade and state (shape test).
- Free can call none of the write functions (the `is_pro()` check, tested).

## 7. What needs the operator (onto PUBLISH BATCH when built)

1. Apply the migration (table, profile columns, 6 functions).
2. member-deploy (screens).
3. console-deploy (MEMBERS row).

Build order once Ledger accepts this plan:
1. Migration draft and its check.
2. Client data layer and tests.
3. The sheet and the button.
4. My plays.
5. Sharing ask.
6. Ticker line 6.
7. Console row.
8. Pictures at 390 and 1024.
