# Plan: a $6.99 monthly test (CTA-2 item 8). PLAN ONLY, nothing built.

**When:** after the new order of the offer (the member's own log, tracked numbers and search first) has run for 400 Pro weeks, so the two tests do not mix. The 14-day Pro week test comes first; never both at once.

**Question:** does $6.99 a month bring in more per 100 Pro weeks than $4.99, after the first renewal?

**Where:** only a checkout we run (crypto when live, cards later). The Facebook subscription stays at its one price, so the test waits for that checkout.

**How:**
1. A new account is put in one arm once, by its account id, and keeps that price. Existing Pro members keep $4.99.
2. Every screen reads the price from one place (`constants/proOffer.ts` and the `app_config` rows), so the arm is passed to it. No page names two prices.
3. Count per arm, in the console: Pro weeks ended, paid within 7 days, paid again at the first renewal, refunds.

**Size:** if about 5 of 100 pay, telling 5% from 3.5% needs roughly 2,800 Pro weeks an arm (80% power, 5% two-sided). The 5% is an assumption; redo the sum with the real rate. With fewer, the result is a hint, not an answer.

**Stop:** if refunds or complaints in the $6.99 arm pass twice the other arm's, or on the operator's word.

**Needs the operator's word:** the test itself, the prices, the start day. The yearly plan ($44.99) stays the same in both arms.
