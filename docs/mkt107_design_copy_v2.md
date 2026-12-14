# MKT-107 — Ledger design + copy v2 (2026-12-13), verbatim

Binding for `/site`. If a line fails the site lint, it is reported to Ledger, not reworded.

```text
=====================================================================
FROM LEDGER TO CLAUDE CODE — MKT-107 DESIGN + COPY, v2
hitmasterzk.com. SUPERSEDES site copy v1 of today.
Date: 2026-12-13
=====================================================================
READ ORDER: Part 1 is the design (why and what it looks like).
Part 2 is the layout of each page. Part 3 is every word. Part 4 is
build rules and what to send back.

If a copy line fails the site lint, do not reword it. Report the
line and the rule to Ledger.

=====================================================================
PART 1 — DESIGN
=====================================================================

1.1 WHO THIS IS FOR, AND THE ONE JOB
- Reader: mostly women 45 and older, on a phone, often arriving from
  a Google search for their state's game. Many read without glasses
  in daylight. Some are 65+.
- The one job of every page: get her into the free group on
  Facebook. Second choice: her email. Pro is never the first ask.
- She arrives wanting ONE thing (a result, a number's history, or
  "what is this"). Give her that first, in the first screen, then
  ask.

1.2 THE IDEA: THE BOARD IS THE PAGE
The most characteristic thing we own is the board: six three-digit
signals, posted before the draw, then marked when they match. So the
hero is the board itself, large, not a slogan. The second
characteristic thing is the record: a wall of small tiles, bright
for a match and dim for a miss. Those two objects carry the design.
Everything else stays quiet.

The one memorable move: every signal is shown as THREE DIGIT CELLS
side by side (like the display on a draw results board), and grading
is a visible mark on those cells. Use this same cell everywhere a
three-digit combination appears: boards, state results, date pages,
number pages. One object, learned once.

1.3 COLOR (brand palette, tuned for reading)
  Night     #1E1B4B   hero band, header, sticky bar
  Deep      #0A0A0F   only inside the Night band's gradient foot
  Paper     #F7F6FC   every reading surface below the hero
  Ink       #15132E   all body text on Paper
  Gold      #FBBF24   the ONE action color (buttons) and STRAIGHT MATCH
  Cyan      #06B6D4   BOX MATCH mark on Night; on Paper use #0E7490
  Violet    #A855F7   brand accent on Night only (bolt, wordmark rule)
  Link      #6D28D9   links on Paper (the brand violet fails contrast
                      for text on Paper; this one passes)
  Cell      #FFFFFF   digit cells; digits in Ink
  Dim       cells at 38% opacity = a miss, on the record only
Rules:
- Gold is spent on two things only: the primary button and a
  straight match. Nothing else on the site is gold.
- Body text is Ink on Paper. No grey body text. Small print is Ink
  at 80%, never lighter.
- Never signal a match by color alone: every mark also has its
  label (STRAIGHT MATCH / BOX MATCH) and a shape (1.5).

1.4 TYPE
Two families, self-hosted, subset, font-display: swap. The page must
read correctly in the system font before either loads.
- TEXT: Atkinson Hyperlegible (Regular 400, Bold 700). Chosen for
  this audience: it was drawn for low-vision readers, and its
  digits and letters are hard to confuse (0/O, 1/l/I, 5/S, 8/B).
  Used for all headings, body, buttons and tables.
- DIGITS: Archivo, Expanded width, weight 700, subset to 0–9 only.
  Used ONLY inside digit cells. Wide, flat-sided numerals that hold
  up at small sizes and look like a results display.
- Fallback stack: system-ui, -apple-system, "Segoe UI", Roboto,
  sans-serif. Tabular numerals on.
Scale (phone → desktop):
  body        18/28  →  19/30
  small       16/24  (never below 16)
  h3          20/26  →  22/28
  h2          26/32  →  32/38
  h1          34/38  →  52/56, weight 700, tight tracking (-1%)
  cell digit  40     →  56   (hero board)
  cell digit  26     →  30   (tables)
Rules:
- Sentence case everywhere. The only capitals are the two match
  labels, which are brand law.
- No label lines above headings. No single colored word inside a
  headline. No arrows on links or buttons.
- Line length 60–72 characters on desktop. Left aligned. Only the
  hero board and its button are centered.

1.5 THE DIGIT CELL (the core component)
A signal = three cells in a line, 6px apart, a 14px gap between
signals.
  Cell: white, radius 10px, 1.5px Ink-at-12% border, digit centered.
  Hero size 64×76 (phone), table size 40×48.
States:
  plain        white cell, Ink digit
  straight     Gold fill, Ink digit, small bolt at top-right of the
               third cell, label STRAIGHT MATCH under the signal
  box          white cell with a 3px Cyan ring around the group of
               three, label BOX MATCH under the signal
  miss         (record page only) cells at 38% opacity, no label
Each cell group has an accessible name, e.g. "Signal 4 8 2, straight
match in Georgia midday".

1.6 THE STAMP (time of posting)
Under the board, one line set like a postmark: a thin Violet rule,
then "Published here 8:45 AM Eastern, before the draws." Plain text,
real time. This line is the proof of the whole promise; give it
room.

1.7 MOTION (one moment only)
On a graded board, when the board scrolls into view, the matched
signals take their mark one after another, 120ms apart, 240ms each
(fill sweeps in, label fades up). Once per page view. Nothing else
on the site animates: no entrance effects, no hover lifts.
prefers-reduced-motion: marks are simply present.

1.8 SHAPE AND SPACE
- Radius: cells 10, buttons 14, cards 16. Tables have no radius and
  no outer border, only row rules at Ink 10%.
- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 72. Sections are 48
  apart on phones, 72 on desktop.
- Page width: content column max 680px for reading pages; tables
  may run to 880px.
- No shadows except one: the sticky bar's top edge.
- No gradient washes as decoration. The Night band may deepen to
  Deep at its foot; that is the only gradient.

1.9 CONVERSION DEVICES (all honest, none intrusive)
a. ONE BUTTON, ONE NAME. The primary button always reads "Join the
   free group on Facebook". Same words in the hero, in-page cards,
   the sticky bar and the footer. Gold, full width on phones, 56px
   tall, Ink text, weight 700.
b. THE NOTE UNDER IT. Always the same two short facts: "Free. The
   board is posted there every morning." It answers "what happens
   if I tap" and "does it cost".
c. STICKY BAR (phones and tablets). Appears once the hero button
   scrolls off screen: Night bar, 64px, the Gold button inside. It
   never covers the footer's legal lines (hide it when the footer
   is in view). Not shown on /pro/, /privacy/, /terms/, the thanks
   page. No close button, no pop-up, no overlay, ever.
d. ANSWER FIRST, THEN ASK. On search pages (state, date, number) the
   first screen is the answer she came for. The ask comes directly
   after it, written for that page (Part 3.8).
e. PROOF BEFORE THE SECOND ASK. On the home page the record strip
   sits right under the hero, before any explaining. The misses in
   it are the most persuasive thing we have; do not hide them.
f. THE SAME FACE. The header carries the Anchor avatar (registered
   asset, 40px circle) beside the wordmark: the same picture as the
   Facebook Page and group, so the tap to Facebook feels like the
   same place.
g. A REASON TO COME BACK. /today/ is a stable address. Say when the
   next board arrives ("Tomorrow's board is published here at 8:45
   AM Eastern").
h. COUNT EVERYTHING. Each ask goes through /go/<id>: hero, inline,
   sticky, footer, email, pro. Per page type.

1.10 WHAT WE DO NOT DO
No countdown timers. No "members only today". No fake scarcity. No
testimonials. No totals in headlines. No lottery balls, cash, or
state lottery artwork. No stock photos. No third-party scripts
except Cloudflare Web Analytics.

=====================================================================
PART 2 — LAYOUTS (phone first; desktop widens, never rearranges)
=====================================================================

2.1 HEADER (all pages): Night, 56px. Left: Anchor avatar + "HitMaster
ZK6". Right: one text link, "Today". Nothing else. No menu button.
Other pages are reached from the footer.

2.2 HOME
┌──────────────────────────────┐
│ (o) HitMaster ZK6      Today │  Night
│                              │
│  Six signals a day.          │  h1, Paper-colored text on Night
│  Posted before the draw.     │
│  Graded in the open.         │
│                              │
│   [4][8][2]    [0][5][8]     │  the board: 2 columns × 3 rows
│   [6][4][7]    [7][0][5]     │  of signals, hero cells
│   [3][8][0]    [2][6][8]     │
│  ─────────                   │
│  Published here 8:45 AM      │  the stamp
│  Eastern, before the draws.  │
│                              │
│ [ Join the free group on   ] │  Gold button
│ [ Facebook                 ] │
│  Free. The board is posted   │  note
│  there every morning.        │
└──────────────────────────────┘
│ Check our record             │  Paper from here down
│ ▪▪▫▪▫▫ ▪▫▫▫▪▫ ▫▫▪▫▫▫ ...     │  7-day strip of small tiles
│ See all 30 days              │
│                              │
│ How it works    1  2  3      │  three short steps (a real sequence)
│ What a signal is             │  the definition, set large and plain
│ Find your state or province  │  wrap of text links (open streams)
│ Get the board every morning  │  button again + email form
│ footer                       │
└──────────────────────────────┘
Before 8:45 AM ET the hero shows yesterday's graded board with the
line from 3.3 State A above it.

2.3 TODAY: same hero band as home but h1 is "Today's six signals" and
the date. Below on Paper: grading help, the ask, the Pro line.

2.4 RECORD: Paper page. h1, one-paragraph lede, legend, then 30 lines:
date at left, six small cell-groups across (scrolls sideways on
narrow phones with a visible edge fade). Then the required note,
then the ask.

2.5 STREAM PAGE (state): Paper. h1 + "Verified through" line. FIRST
SCREEN = latest results as table-size cells. Then the page ask card
(3.8). Then last 30 days table. Then "On the record in {State}".
Then draw times. Footer.

2.6 DATE PAGE: h1 + coverage line, results grouped by session, each
jurisdiction one line with its cells. Ask card after the first
group.

2.7 NUMBER PAGE: h1 with the three hero-size cells of that number
beside it. Coverage line. Required note directly under the h1 block.
Two tables (exact order, any order). Ask card between them.

2.8 FREE, PRO, HOW IT WORKS: reading pages, 680px column. One idea
per section. Button after the first section and at the end.

2.9 ASK CARD (in-page): Paper card with a 2px Ink border, radius 16,
24px padding: one sentence, the Gold button, the note. No icon.

2.10 FOOTER: Paper, small text at Ink 80%. Links first (Today, The
record, How it works, Free group, Pro, Privacy, Terms), then the
legal block.

=====================================================================
PART 3 — COPY
=====================================================================
Tokens: {free_url} {pro_url} {pro_price} {pub_time} {board_date}
{State} {Game} {vdate} {date} {NNN} {N-N-N} {n}. Never hard-code a
price, link, date or time. "HitMaster ZK6" is the brand name (lint
whitelist). The definition is whitelisted by id.

3.1 SHARED
[button.primary]     Join the free group on Facebook
[button.note]        Free. The board is posted there every morning.
[sticky.button]      Join the free group on Facebook
[email.heading]      Not on Facebook?
[email.body]         Leave your email and we will write to you when
                     the email edition opens.
[email.field]        Your email address
[email.button]       Add me to the list
[email.consent]      By adding your email you agree to receive email
                     from HitMaster ZK6. You can leave the list at
                     any time.
[email.error.empty]  Type your email address, then tap Add me to
                     the list.
[email.error.form]   That does not look like an email address. Check
                     it and try again.
[email.error.send]   We could not save that just now. Try again in a
                     minute.
[thanks.h1]          You are on the list.
[thanks.body]        We will write when the email edition opens.
                     Until then the board is here every morning, and
                     in the free group on Facebook.

[def.signal] (verbatim, whitelisted)
A signal is one of the six combinations HitMaster posts each day. It
is a pick on the record, not a prediction. HitMaster does not claim
its signals are more likely to draw than any other combination.

[def.short]
A signal is a combination we post before the draw and grade in the
open. We do not claim it is more likely to draw than any other.

[ref.line]
Results shown for reference. Always confirm with your state lottery.

[note.equal]
Past draws do not change future draws. Every combination is equally
likely on every draw.

[label.straight] STRAIGHT MATCH   [explain] Same three digits, same order.
[label.box]      BOX MATCH        [explain] Same three digits, any order.

[footer.legal]
18+ only. HitMaster ZK6 is not affiliated with or endorsed by any
state or provincial lottery. {ref.line} If gambling is a problem for
you or someone you know, call 1-800-GAMBLER.
{def.short}

[404.h1]    That page is not here.
[404.body]  Today's board is, though.
[404.link]  See today's six signals

3.2 HOME  /
<title>  HitMaster ZK6: six signals a day, graded in the open
<meta>   Six signals posted every morning before the draw, then
         graded the same day across 42 states and provinces. Every
         match and every miss stays on the record.
[h1]     Six signals a day. Posted before the draw. Graded in the open.
[stamp]  Published here {pub_time} Eastern, before the draws.
[button + note]

[h2]     Check our record
[body]   Bright is a match. Dim is a miss. We keep both.
[link]   See all 30 days

[h2]     How it works
[step 1] Every morning we post six three-digit signals.
[step 2] The draws happen in 42 states and provinces.
[step 3] The same day, we mark every match and keep every miss.
[link]   Read the full explanation

[h2]     What a signal is
[body]   {def.signal}

[h2]     Find your state or province
[body]   See the results we have on record where you live.
[empty]  State pages open one at a time as we verify each one.
         Today's board covers all of them.

[h2]     Get the board every morning
[body]   The free group on Facebook gets the six signals each
         morning and the graded board the next day.
[button + note]  [email block]

3.3 TODAY  /today/
<title>  Today's six signals, {board_date} | HitMaster ZK6
<meta>   Today's six signals, posted before the draw. Come back
         after the draws to see each one graded against results in
         42 states and provinces.
[h1]     Today's six signals
[sub]    {board_date}

State A (before 8:45 AM ET)
[notice] Today's board is published here at 8:45 AM Eastern. This is
         yesterday's board.

State B (released, not graded)
[stamp]  Published here {pub_time} Eastern, before the draws.
[body]   These six cover all of today's draws. We grade them after
         the draws and mark the matches on this page.

State C (graded, with matches)
[stamp]  Published here {pub_time} Eastern. Graded after the draws.
[h2]     How today's board graded
[row]    {label} in {State}, {session}

State D (graded, no matches)
[stamp]  Published here {pub_time} Eastern. Graded after the draws.
[h2]     How today's board graded
[body]   No matches on this board. It stays on the record with
         every other day.

All states, below the board
[help]   {label.straight}: {explain}   {label.box}: {explain}
[h2]     Want it every morning?
[button + note]
[next]   Tomorrow's board is published here at 8:45 AM Eastern.
[pro]    Pro members get every board for every session before the
         draw, for {pro_price}.
[link]   See what Pro includes

3.4 THE RECORD  /record/
<title>  The record: every match and every miss | HitMaster ZK6
<meta>   The last 30 days of HitMaster boards, graded against the
         draws in 42 states and provinces. Matches and misses are
         both shown.
[h1]     The record
[lede]   The last 30 days, one line per board. Bright is a match.
         Dim is a miss. Nothing is removed.
[legend] {label.straight}: {explain}   {label.box}: {explain}
[note]   {note.equal}
[ask]    We post the next board tomorrow morning.
[button + note]

3.5 HOW IT WORKS  /how-it-works/
<title>  How HitMaster ZK6 works: post, grade, keep the record
<meta>   What a signal is, when the board is posted, how each signal
         is graded, and what HitMaster does not claim.
[h1]     How it works
[h2]     1. We post six signals every morning
[body]   A signal is a three-digit combination. We post six of them
         each morning, before the day's draws.
[h2]     2. The draws happen
[body]   We follow 39 daily three-digit games across 42 states and
         provinces, midday and evening where a game has both.
[h2]     3. We grade every signal the same day
[body]   After the draws, each signal is checked against the
         results. {label.straight} means the same three digits in
         the same order. {label.box} means the same three digits in
         any order.
[h2]     4. Everything stays on the record
[body]   Matches and misses are both kept and both shown. You can
         check any day on the record page.
[button + note]
[h2]     What a signal is, exactly
[body]   {def.signal}
[h2]     What HitMaster does not do
[body]   We do not sell tickets. We are not part of any state or
         provincial lottery. We do not promise an outcome, and
         nothing here is financial advice. {note.equal}
[h2]     Why people follow it
[body]   One place to see 42 states and provinces. A board that
         arrives every morning. A record you can check yourself. A
         community that follows the draws together.
[button + note]  [email block]

3.6 FREE  /free/
<title>  The free HitMaster board, every morning on Facebook
<meta>   Join the free HitMaster ZK6 group on Facebook. Six signals
         every morning before the draw, and the graded board the
         next day.
[h1]     The free board, every morning
[lede]   Join the free group on Facebook and the day's six signals
         reach you each morning. The graded board follows the next
         day.
[button + note]
[h2]     What you get, free
[list]   The day's six signals, each morning before the draws.
         Yesterday's board, graded, with every match and every miss.
         The midday and evening boards once they are released.
         People who follow the draws in 42 states and provinces.
[h2]     What it costs
[body]   Nothing. You can leave the group whenever you like.
[h2]     What it is not
[body]   {def.signal}
[button + note]  [email block]

3.7 PRO  /pro/
<title>  HitMaster ZK6 Pro: every board, before the draw
<meta>   Pro members get every board for every session, uncovered,
         each morning before the draw. {pro_price}, through
         Facebook.
[h1]     Pro: every board, before the draw
[lede]   Pro is a private group on Facebook. Members get every board
         for every session each morning, with every digit shown,
         before the draws.
[h2]     What Pro includes
[list]   The All-Day, Midday and Evening boards every morning.
         Each board graded the same day.
         A daily brief that ranks the six signals on each board.
         A members' room where questions get answered.
[h2]     What it costs
[body]   {pro_price}, billed by Facebook. You manage or cancel it in
         your Facebook settings.
[h2]     What Pro does not change
[body]   Pro gives you the boards sooner and in full. It does not
         change how likely any combination is to draw.
[button.pro]  See Pro on Facebook
[under]  New here? Start with the free group.

3.8 SEARCH PAGES: TITLES, HEADINGS AND THE PAGE ASK
STREAM  /[state]/
<title>  {State} {Game} results, midday and evening | HitMaster ZK6
         (one-session games: "{State} {Game} results, evening draw")
<meta>   {State} {Game} results on record, verified through {vdate},
         with every date a HitMaster signal matched in {State}.
[h1]     {State} {Game} results
[sub]    Verified through {vdate}
[h2]     Latest results
[ask]    Every morning we post six signals before the {State} draw,
         then grade them here the same day.
[ask.link]  See today's six signals
[button + note]
[h2]     Last 30 days
[h2]     On the record in {State}
[sub2]   Each date one of our six signals matched a {State} draw.
[empty]  No signal has matched a {State} draw in the period shown.
[h2]     Draw times
Tri-State h1/title:  Maine, New Hampshire and Vermont Pick 3 results
                     (Tri-State)
W. Canada h1/title:  Alberta, Saskatchewan and Manitoba Pick 3
                     results (Western Canada)
Oklahoma note:       Evening draw on record. Midday draw not on
                     record here.

DATE  /results/YYYY-MM-DD/
<title>  {date}: three-digit draws by state | HitMaster ZK6
<meta>   Every three-digit draw on record for {date}, by state and
         session. Covers {n} of 39 games, verified results only.
[h1]     Three-digit draws for {date}
[sub]    Covers {n} of 39 games. Verified results only.
[h2]     Midday draws
[ask]    We post six signals every morning and grade them against
         draws like these the same day.
[button + note]
[h2]     Evening draws
[h2]     Drew in more than one place

NUMBER  /number/NNN/
<title>  {NNN}: every draw on record since April 9, 2026
<meta>   Where and when {N-N-N} drew, by state and session, exact
         order and any order. On record since April 9, 2026.
[h1]     {N-N-N}: where and when it drew
[sub]    On record since April 9, 2026. Covers {n} of 39 games.
[note]   {note.equal}
[h2]     Drawn in this exact order
[ask]    Following a number? We post six signals every morning and
         grade them in the open.
[ask.link]  See today's six signals
[button + note]
[h2]     Drawn in any order

=====================================================================
PART 4 — BUILD RULES AND WHAT TO SEND BACK
=====================================================================
4.1 Budget: HTML + CSS + JS under 60 KB per page before fonts.
    Fonts: Atkinson Hyperlegible 400 + 700 (latin subset) and
    Archivo Expanded 700 (digits only), woff2, self-hosted, preloaded
    for the hero only. Check both licenses (both are published as
    open fonts; confirm and record the license files in /site).
4.2 Everything reads and every link works with JavaScript off. JS is
    only: sticky bar show/hide, the one grading motion, form errors.
4.3 Accessibility floor: WCAG AA on every text pair (state the
    measured ratios), 48px tap targets, visible 3px focus ring in
    Ink on Paper and Gold on Night, reduced motion respected, cell
    groups named for screen readers, tables with real headers.
4.4 Open Graph image: drawn in code. Night ground, today's board in
    hero cells, wordmark. No count, no claim.
4.5 The Anchor avatar is the registered asset only. No new
    generated art anywhere on the site.
4.6 Things to confirm before these lines ship, and report if any is
    not true today (do not soften them yourself):
    - "billed by Facebook / manage or cancel in your Facebook
      settings"
    - Pro receives all three boards every morning, a daily brief
      that ranks the six signals, and answered questions
    - the free group receives the midday and evening boards once
      released
    - 8:45 AM Eastern is the site's release time for the board
4.7 SEND LEDGER, at 390px wide and at 1280px wide:
    /, /today/ in states A, B, C and D, /record/, /free/, /pro/,
    /how-it-works/, one stream page, one date page, one number page
    (sample rows are fine for the unopened page types, marked
    SAMPLE), plus the sticky bar in view and the 404.
4.8 Nothing here changes R1 (no Meta or YouTube surface names the
    site), the release-time rules, or the verified-rows rule.
=====================================================================
```
