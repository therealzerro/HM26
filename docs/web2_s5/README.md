# WEB-2 section 5 — every tab and sheet, 390 wide, Free and Pro (2026-12-16)

The member web app at commit `b0ec4f8` and later, at 390 px (shown at 1x), dark theme, taken at 11:00 AM Eastern on the sample day.

**Sample rows, not live rows.** Every number here is made up (`scripts/member-sample.ts`):
- The repo is public, and a live Pro board must not appear in it before it opens to Free.
- Member screens need a signed-in member, and only the operator can open that session.

The live set is owed, to `docs/private/web2_s5_live/`, once the operator signs in Free and Pro accounts on the test address.

Retake:
`SAMPLE_TRIPLE=1 SHOT_AT=11:00 SHOT_WIDTHS="390x844x2" SHOT_THEMES=dark SHOT_OPEN_ONLY=1 npx tsx scripts/member-review-shots.ts <built-dir> <out>`

Names: `NN_screen__tier.png`. Sign-in shows its four states (open, sent, bad address, error). Every other screen shows its open state. A view that one tier does not have is left out (Pro sheet: Free only; Frequency: Pro only; yesterday's Evening switch: Free only).
