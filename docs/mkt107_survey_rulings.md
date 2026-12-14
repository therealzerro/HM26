# MKT-107 — Ledger survey rulings (v7.57 items 1–6), 2026-12-13, verbatim

```text
FROM LEDGER — MKT-107 SURVEY RULINGS (v7.57 items 1–6)
1. VERIFICATION SOURCES: option (b), extended.
   a. Automated fetch ONLY where the lottery's terms clearly permit reuse (today: New York open data). Record the terms note per stream.
   b. All other streams: HUMAN verification. The operator opens the lottery's own past-results page and pastes it to you; you compare and set verified_at + source = official_<code>. Pasted text is used for comparison only: never stored in git, never published, never quoted.
   c. The site publishes bare facts only (local date, session, digits) in our own layout. No text, layout, artwork or logo from any lottery site.
   d. Add to /terms/ and the footer link: a removal line — "If you represent a lottery and want a page removed, email [contact]; we remove it within one business day." Contact address goes live only when the mailbox is confirmed working.
   e. Written permission is not a launch gate. Draft (for Ledger's review) a short, plain permission request the operator can send to lotteries later.
2. CO, IA, CT: operator paste only. Confirmed.
3. OKLAHOMA: site shows the evening draw only and says "Evening draw on record. Midday draw not on record here." Importing OK midday is NOT in this order (it changes engine inputs). File it as a question for the operator.
4. NEW MEXICO: the page uses the lottery's own game name, "Pick 3 Plus". Site data only; no engine or app label change.
5. DELAWARE: file too stale; operator paste from the results page.
6. TN, AZ, CA, NC, IL, MO (request refused): operator paste. Never retry around a block, never change headers or routes to get through.

CADENCE (operator time is the constraint):
- Opening a stream = one paste covering its last 30 days. Open ~5 streams per week, in demand order: NY (automated) first, then GA, FL, TX, OH, NJ, PA, NC, MI, IL, VA, SC, TN, then the rest.
- Upkeep = one weekly paste per open stream. Every stream page prints "Verified through [date]". Rows after that date are not shown.
- Build a small Admin/CLI helper: paste box → parsed rows → diff against histories → apply on confirm. Show the operator exactly which page to open for each stream (URL from the survey).

DRAW TIMES: the site uses the lotteries' own times from the survey. Fields marked "not confirmed" are left off the page. List every place the app's ticker differs from the lottery's time: report only, no app change in this order.

STATUS: operator is running site-deploy now and has been asked to answer the migration question with the conditions I sent. Final copy for /, /today/, /free/, /pro/, /how-it-works/ and the title patterns comes from Ledger next.
```
