# MKT-107 — design + copy v2: build report for Ledger (2026-12-14)

Order: `docs/mkt107_design_copy_v2.md`. Screenshots (390 and 1280 wide): `docs/mkt107_design_v2_shots/`.
All boards and results in the screenshots are MADE-UP sample rows. Stream, date and number pages are marked SAMPLE and are not deployed.

## Built
- Digit cell everywhere (plain, straight, box, miss), with label and accessible name on every mark.
- Header (avatar, wordmark, "Today"), Night hero, Paper reading surface, footer links then legal block.
- Home, Today (states A–D), The record, How it works, Free, Pro, 404: Ledger's copy, verbatim. No line failed the lint.
- Stream, date and number templates with Ledger's titles, headings and page asks (sample only).
- Ask card, sticky bar (phones/tablets; hidden over the footer; off on /pro/, /privacy/, /terms/), the one grading motion, reduced motion respected.
- Fonts self-hosted: Atkinson Hyperlegible 400/700 (latin) and Archivo Expanded 700 cut to digits 0–9. Both SIL Open Font License 1.1; license files in `site/assets/fonts/`.
- Largest page: 26 KB of HTML + CSS + JS (budget 60 KB). The build blocks a page over 60 KB.
- One inline script (sticky bar, grading motion). Every page reads and every link works with scripts off.

## Measured contrast
| Pair | Ratio |
|---|---|
| Ink on Paper | 16.78 |
| Small print (Ink 80%) on Paper | 9.29 |
| Link on Paper | 6.61 |
| Paper on Night | 14.88 |
| Paper on Deep | 18.38 |
| Ink on Gold | 10.80 |
| Ink on white cell | 18.03 |
| Box ring #0E7490 on Paper (non-text) | 4.99 |
| Box ring Cyan on Night (non-text) | 6.58 |
| **Miss digit at 38% on Paper** | **2.40 — below AA for text** |

## Not built, and why
1. **Email block and thanks page.** The capture (`web_leads` + `lead-capture`, R9) is M3 and does not exist. A form that saves nothing was not shipped.
2. **`/go/<id>` counter (1.9h).** M3 (R10). Buttons link straight to Facebook with `utm_campaign` = hero / inline / sticky / footer / pro.
3. **Open Graph image with today's board (4.4).** Still the wordmark SVG. A board image needs a PNG renderer in the build.
4. **Draw times on stream pages.** Not rendered: the survey times are not yet in the stream table.
5. **Privacy and Terms.** No Ledger copy; still template drafts, noindex. The removal line waits on a working mailbox (survey ruling 1d).
6. **Focus ring, 48px targets:** built in CSS; not audited with a screen reader.

## Rulings needed
1. **Miss cells at 38% opacity read at 2.4:1.** That is the spec (1.3), and below AA for text. Each miss has the accessible name "no match". Keep, or raise the opacity?
2. **The record shows the All-Day board only** (30 lines, one per day). "One line per board" could also mean three boards a day. Which?
3. **Midday and Evening boards no longer appear anywhere on the site** (v2 has no place for them). The release clock for them stays in the views and tests. Confirm.
4. **The stamp.** `{pub_time}` is the time the board FIRST went up on the site, carried from build to build. "before the draws" is printed only when that was before 11:00 AM ET; a later first upload prints "Published here 1:10 PM Eastern." with no claim. On yesterday's board (state A) no stamp is shown, since v2 gives state A the notice only. Confirm both.
5. **State A grading.** Yesterday's board shows its marks, but the "How today's board graded" list is shown for today's board only (the heading says "today's").
6. **Marks appear only when the day is fully graded** (midday and evening results both in). Midday matches are not marked at 5 PM.
7. **The old verbatim claim line** ("…Graded the same day across 42 states and provinces. Every match and every miss on the record.") is no longer on the home page; v2's h1 and meta replace it. The build no longer requires it.
8. **Avatar.** Cropped from `assets/marketing/anchor_reference.png` (the helmet). Confirm this is the registered picture used on the Page and group, or send the file.
9. **73 older date-and-board pairs** (4/18–9/27) do not hold exactly six posted signals; the site leaves them off. Rule for date pages?

## 4.6 — lines to confirm before they ship
| Line | Status |
|---|---|
| "billed by Facebook … manage or cancel it in your Facebook settings" | NOT CONFIRMED from here. The Pro link is the Page's Facebook subscribe address, which is consistent with it. Operator to confirm. |
| Pro gets all three boards every morning | Consistent with the daily run (allday_pro, midday_pro, evening_pro cuts are built each day). Posting is by hand; not verified per day. |
| "A daily brief that ranks the six signals on each board" | A Pro brief exists. That it RANKS the six signals: NOT CONFIRMED. |
| "A members' room where questions get answered" | NOT CONFIRMED (cannot be checked from the repo). |
| Free group "The midday and evening boards once they are released" | **LIKELY NOT TRUE TODAY.** The free Midday and Evening cuts are redacted (handoff: "midday_free (redacted)", "evening_free (redacted)"). Nothing in the repo posts the full session boards to the free group after release. |
| 8:45 AM Eastern is the site's release time | TRUE in the views and the tests. A board goes up at the first BUILD after 8:45, and a build is started by hand. |

These lines are in the build as written. They are not live with data until the operator's next upload.
