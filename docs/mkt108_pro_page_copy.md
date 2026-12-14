# MKT-108 — Pro page and Pro teaser, final copy (Ledger, 12/14/2026)

Replaces the current /pro/ page copy and the Pro row of the stream-page teaser. Written only from the REAL column of
`docs/pro_inventory.md`, plus one clearly labelled "opening with the member app"
section. R-4 vocabulary applies. Price always from config.

**Build status (2026-12-14):** built in `site/render.ts` (`PRO`, `proPage`, the home Pro block, the stream teaser), lint in `site/lint.ts`, tests in `__tests__/siteBuild.test.ts`. Section 6 ships with four items (the fourth, by Ledger after the Budget Planner ruling: "Budget Planner. Set what you want to spend and split it across the numbers on your board.").

**Operator rulings 2026-12-14:** Budget Planner is Pro-only. Match history: Free keeps the last 45 days, Pro gets the full record back to April 9, 2026. Both are enforced in the M5 build, not before.

## Rulings that come with this copy

1. **Private brief storage:** Ledger recommends the operator approve the
   migration. On his yes: apply, commit and push the store step, the site build
   change and `docs/pro_inventory.md`. *(Done 2026-12-14, commit 05584df.)*
2. **Minimum-day brief upload:** stop uploading any Pro Brief to the public
   bucket. A later-state brief can show a board's numbers before its draws, and
   that bucket is readable by address. Store it privately or not at all.
3. **Tier names on the web:** "Free" and "Pro" only. "Seeker", "Oracle+" and
   "Mystic" do not appear anywhere on the site or the web app.
4. **Before upload, verify these five facts against the live schedule config,
   not the inventory's citations:** Pro room 8:30 AM ET; Free All-Day 8:45 AM ET;
   Free sees Midday and Evening covered; Midday public at 4:30 PM ET; Evening
   public at 8:30 AM ET the next day. If any differs, stop and report.
5. **No "every morning", "never miss" or "daily without fail" wording.** Six of
   the last 30 days had no Pro reel. The page states the schedule, not a
   guarantee.
6. **App tools are not sold as Pro until the server enforces them (M5).** They
   appear only in the labelled section below.
7. **Flag for M5, not for now:** Signal Check shows a "verdict" line and the
   boards show energy scores. That wording gets a Ledger review before the web
   app ships; nothing on a member screen may read as a likelihood claim.

## Operator decisions still open (Ledger's recommendation in brackets)

- Budget Planner: Pro-only or open to both? [Open to both. It only works on the
  numbers a member can see, so Pro already gets it across 18.]
- Match history: Pro-only or open to both? [Free keeps the last 45 days, the
  same as the public site. Pro gets the full record back to April 9, 2026.
  Gating all of it would show a signed-in member less than a stranger sees.]

---

## /pro/ PAGE

`<title>` HitMaster ZK6 Pro: all 18 numbers before the draws
`<meta description>` Pro members get all three Pick 3 boards at 8:30 AM Eastern:
Midday, Evening and All-Day, six numbers each. Free gets six. {pro_price_display}.

### 1. First screen
**H1:** 18 numbers a day, before the draws. Free gets 6.

**Sub:** Pro members get all three boards at 8:30 AM Eastern: Midday, Evening
and All-Day, six numbers each. {pro_price_display}.

**Doors (side by side):**
- Go Pro on Facebook (pay by card) -> `social_pro_url`
- Go Pro on the site (pay with crypto) — "Opening soon" until M4

**Note under the doors:** Pro is the same on both. Pick the way you like to pay.

### 2. Free and Pro, side by side
Heading: **Free and Pro, side by side**

| | Free | Pro |
|---|---|---|
| Numbers before the draws | 6 | 18 |
| Boards you can read | All-Day | Midday, Evening and All-Day |
| When you get them | 8:45 AM Eastern | 8:30 AM Eastern |
| Midday board | Covered until 4:30 PM Eastern, after its draws | Open at 8:30 AM |
| Evening board | Covered until 8:30 AM the next day | Open at 8:30 AM |
| Morning brief | The All-Day six | All 18 on one screen |
| Yesterday, graded | Yes | Yes, with the states and exact-order matches written out |

On a 390px screen this is a stacked list, one row per line, Free then Pro. No
sideways scroll.

### 3. What members got on {Mon D}
(The brief block, as already ruled: yesterday's morning Pro Brief, all 18
numbers, shown only after all three of that day's boards are public. Hidden
when no eligible brief exists.)

Heading: **What members got on {Mon D}**
Caption: {Yesterday's Pro Brief | The Pro Brief for {Month D, YYYY}}. Members
had these boards before the draws.
Line under the caption: This is the whole product on one screen. Nothing on it
was changed after the draws.

### 4. The two covered boards
Heading: **The two boards you see covered**

If you are in the free group, you see the Midday and Evening boards with the
numbers covered. In Pro they are open at 8:30 AM Eastern, before either one's
draws.

### 5. A Pro morning
Heading: **A Pro morning**

- **8:30 AM Eastern.** The Pro Brief: all 18 numbers on one screen, with
  yesterday's matches under them.
- **The three boards.** Midday, Evening and All-Day, each posted in the Pro
  room with its six numbers typed out, in the exact order we post them.
- **The next morning.** Yesterday's boards graded against the draws, with the
  states and the exact-order matches written out.

### 6. Opening with the member app
Heading: **Opening with the member app**
Sub: These are built and will switch on for Pro when sign-in opens on the site.

- ~~Unlimited Signal Checks.~~ REMOVED 2026-12-14 (Ledger ruling 3c): the check
  has no limit at launch, for Free or Pro. It returns as a Pro line only when
  "check any number" ships (ticket ENG-CHECK-ANY-01).
- Pattern Explorer. Search past draws by pattern across every state we track.
- The full record back to April 9, 2026. *(only if the operator rules match
  history as above)*

No dates. No "soon" promises beyond the heading. Remove an item the day it is
live and move it into section 2.

### 7. What Pro does not change
Heading: **What Pro does not change**

Pro gives you more boards, earlier. It does not change how likely any
combination is to draw. Every combination is equally likely on every draw.

The order and rank on a board are how we post it. No ranking makes any
combination more likely.

### 8. The record
Heading: **Graded in the open**

Every board is graded the same day. Matches and misses both stay on the record.
A board set after a draw has closed is not counted for that draw.

Link: See the record -> /record/

### 9. What it costs
Heading: **What it costs**

{pro_price_display}.

- On Facebook: billed by Facebook. Manage or cancel it in your Facebook
  settings.
- On the site: a prepaid pass, paid once. It does not renew by itself.
  ("Opening soon" until M4; hide this line until then if the door is hidden.)

Doors repeated.

Link under them: New here? Start with the free group. -> /free/

### 10. Footer lines
Unchanged: 18+, non-affiliation, results for reference, helpline, signal
definition.

---

## STREAM PAGE TEASER — Pro row (replaces "All three boards before the draws.")

**Pro**
All 18 numbers at 8:30 AM Eastern, Midday and Evening boards included.
Free gets six. {pro_price_display}.
Doors: Go Pro on Facebook · Go Pro on the site ("Opening soon")

## HOME PAGE — Pro block (replaces the current line)

Pro gets all 18 numbers at 8:30 AM Eastern: Midday, Evening and All-Day.
Free gets six. {pro_price_display}.
Button: Go Pro on Facebook
Link: See what Pro includes -> /pro/

---

## Lint and tests

- No match counts, rates or totals anywhere on /pro/.
- None of: every morning, never miss, guaranteed, optimal, best, win, system,
  secret, prediction, and the R-B list.
- "18" and "6" appear only as numbers of numbers posted, never as matches.
- The brief block never renders a brief whose boards are not all public.
- Section 6 items carry no price and no door of their own.
- Tier names other than Free and Pro fail the build.

## Report back

390px screenshots of /pro/ top to bottom, the stacked comparison, and the
Florida teaser. Page weight.
