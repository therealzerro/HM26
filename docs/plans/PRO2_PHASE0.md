# PRO2 version 2 — Phase 0 plan (read-only; nothing built)

Order: LEDGER — ORDER PRO2, VERSION 2, 12/15 8:04 PM ET. Queue item 8, "plans and files only, no new migrations" (Ledger 12/16 10:12 PM).
Written 2026-12-17. Every number below was read from live rows or measured read-only on 12/17; nothing was written.

## 0. What PRO-WEEK-1 already settled (12/16 10:18 PM, built `48b347f`, migration applied 12/17)

PRO-WEEK-1 is the later order, so where it and PRO2 section 2 differ, PRO-WEEK-1 stands until Ledger says otherwise.

| | PRO2 section 2 (12/15) | PRO-WEEK-1 (12/16, live server) | Plan |
|---|---|---|---|
| When | every first sign-in, always | only while the operator's window is open | **Q1.** Keep the window, or make it permanent (a window with no end)? Same code either way. |
| Length | 7 calendar days ET, counting day one | 7 × 24 h from first sign-in | **Q2.** Calendar days end at 11:59 PM ET on day 7; one line in `member_trial_grant`. |
| Status | "Pro week: day {n} of 7"; day 7 "ends tonight" | "Pro week: ends {weekday}, {Mon d}." "Never a countdown." | Keep PRO-WEEK-1 wording. "day {n} of 7" reads as a countdown. |
| After | Home card until dismissed + paused counts | one line on the Pro sheet | Keep the sheet line; add the card only with tracking (4A), because "paused" means nothing until then. |
| Once per account | yes | yes (unique index, any status) | done |

## a. Where tier is read today, and the one check

**Server (19 functions, all security definer)** reach `is_pro(uuid)`. It is already the one answer: an operator account is Pro only through `operator_preview`; anyone else through any active, unexpired non-preview row. Gated data:
- boards and matches through `member_board_visible` (date ≥ `member_history_from()`, then Pro or released);
- history floor `member_history_from()`: Pro from 2026-04-09, Free from today−45 (the screen says 30);
- direct calls in `member_pattern*`, `member_signal_check*`, `member_play*`, `member_triple`, `member_access`, `member_pro_week`, console readers.

**Gap:** `member_results(p_from, p_to, p_stream)` has no tier floor. A Free member can read every state's results up to 400 days back through the API; only the screen stops them. This is the "screen-only 30-day limit" Ledger folded into PRO2.

**Client:** 21 reads of `access.pro` in `components/member` and `lib`, all from the one `member_access` answer. The old phone tabs (`app/(tabs)/*`, `user.role === 'premium'`) read a device role. They are not the member app and are out of scope.

**One-check design:** `member_tier()` returns json `{tier: 'free'|'pro', source: 'paid'|'trial'|'provisional'|'operator_preview'|null, until}` from the same rows `is_pro` reads. Paid = facebook, crypto, iap, pass, admin.
- `is_pro(uuid)` stays as is, so the 19 callers do not change. It already counts trial and would count provisional.
- `member_access` returns `tier` beside `pro` (`pro` kept for old builds).
- New: `member_results` gets the same floor as `member_history_from()`, and Free's floor moves from 45 to 30 days to match the screen. One migration.

## b. Data changes, as one migration each, with cost on Home (line 4.5 s; last measured 4.1 s)

| # | Migration | Home first screen |
|---|---|---|
| M1 | `member_tier()` + `tier` key in `member_access`; `member_results` floor; Free floor 30 days | 0: same call, one more key |
| M2 | `member_tracked` (user, sorted set, digits, created; Free 3 / Pro 100 enforced in the save function); `member_tracked_drawn(p_since)` on read | 0 on first paint: "Since your last visit" loads after the board, in its own call |
| M3 | `member_followed` (user, stream; Free 1 / Pro 6), moving "States you follow" off the device (`lib/myStates.ts`, today AsyncStorage) | 0: read with Results, not Home |
| M4 | `pro_claims` gains `provisional_until`, `declined_at`; `member_trial_grant` sibling `member_provisional_grant` | 0 |
| M5 | checklist: none. Steps 1–2 come from facts held already; 3–5 from M2, M3 and a `board_open` count (P4 events) | 0 |

The P4 measure migration (`2026_12_16_p4_member_events.sql`) is needed first for section 9 and for step 5.

## c. Tracking and search on read: measured on live, 12/17, read-only (EXPLAIN ANALYZE)

`histories` = 18,594 rows (2026-01-01 to 12-16), 6.2 MB, 39 states since April 9.
- **50 saved numbers × every state since April 9:** 4.2 ms, sequential scan, **4,700 rows matched.** The database cost is nothing. The answer size is the cost, so return only draws since the member's last visit (a handful) plus counts per number, never the 4,700 rows.
- **One number, every state, full history:** 3.1 ms, 110 rows. Fine as it is.
- No index on `comboset_sorted`. Not needed at this size; add one if the table passes ~200k rows.

## d. Three worksheets (4F): proposed, none built until Ledger rules each

Shared label: "Worksheet: arithmetic on {State}'s last draw. Not a HitMaster signal. It does not show what will be drawn."
Our own record: mirrors, rundowns and followers were tested at universe level and are flat (ENG-REVIEW-02, 10/3). That is the honest footnote for all three.

| Worksheet | Arithmetic | Example (last draw 4-7-1) | STAT-01 risk |
|---|---|---|---|
| **Mirror** | each digit + 5, mod 10 | 9-2-6 | high: sold in the niche as "the mirror is due". Needs the label and the footnote; no "due" word anywhere |
| **Plus-one / minus-one** | each digit ± 1, mod 10, the 2 lines | 5-8-2 and 3-6-0 | medium: reads as a pattern rule; same label |
| **Sum and root sum** | digit sum; root = sum of its digits until one digit | sum 12, root 3 | low: a descriptive fact about a past draw; no list of numbers produced |

Ledger may prefer only the third. It produces no numbers, so it cannot read as a pick.

## e. Abuse

- **Repeat sign-ups for new Pro weeks:** one per account is enforced. One per person is not: a new email gives a new week. **Would guard:** a hash of the sign-in email with plus-tags and dots removed (Gmail) on a deny list for trials, kept after account deletion as the hash only. **Would not guard:** devices, IPs, fingerprints (privacy cost, weak signal). At 300 mails a day, sign-in itself is the throttle.
- **Repeat provisional claims:** one provisional per 30 days (server-enforced, M4); the console lists provisional claims first; decline ends it at once.
- **Free limits bypassed through the API:** closed by M1 (results floor) and by the save-function limits in M2 and M3, never by the screen.

## f. Members already beyond the new Free limits (live, 12/17)

5 accounts in all (operator and test accounts included). Saved numbers: none exist server-side (`member_plays` = 0 rows). Check: 1 use by 1 account. Followed states are on devices, so the count is unknown. **Plan:** on M3's first read, a device's list is uploaded once; beyond 1 for Free, the extra states are kept and marked paused, never dropped.

## g. Needs the operator's yes, in order

1. M1 migration (tier answer + results floor).
2. The P4 measure migration, if section 9 is wanted.
3. M2, M3, M4 migrations, each with its build piece.
4. `pro-claim` and `pro-admin` deploys (provisional, M4).
5. member-deploy and console-deploy after each piece.
6. Q1 and Q2 above, and the worksheets: Ledger's ruling, not the operator's.

## h. Build order, each piece small enough to review

1. M1 + client `tier` read + results floor tests (Free 30 days, server and screen agree).
2. Tracking (M2): save and delete, the 3/unlimited limit, "Since your last visit", the drawn line with exact or any order labeled, under-tool line "This shows what was drawn. It does not show what will be drawn."
3. My states (M3) + combined view (4C, 4D).
4. Search reach (4B): own state 30 days Free; every state, full history, filters for Pro.
5. History tools (4E): print view, CSV of a month.
6. First-session list (section 3).
7. Pro sheet copy (section 7) and limit-tap openings (section 6), each tool's line on top.
8. Instant unlock (section 5, M4).
9. Site line (section 8): already covered by PRO-WEEK-1's door while the window is open.
10. Worksheets, one at a time, after each ruling.
