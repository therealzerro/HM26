# Operator inventory and proof (OPS-15, Part 3 A)

2026-12-16. Read-only work: code, the live function list, the live read rules, and 24 hours of request logs (device type and result code only). Nothing was changed, deployed or applied.
Key detail that does not belong in a public repo is in `docs/private/operator_inventory_keys.md` (not committed).

**The sitting** = deploy the new `admin-ops` and the eleven functions that get the caller check. **Stage 2b** = close the board, match, result and dataset tables to direct reading.

## The answer

1. **Deploying the sitting with nothing else stops the Daily Workflow.** Board building, grading, both rebuilds, the signal refresh and the daily report would all be refused from Admin. The new app code that keeps them working is built, not committed, and behind a setting that is off.
2. **Stage 2b today would stop the reels, and would blind two safety checks.** A closed table does not give an error. It gives an empty answer, and some screens read "empty" as "nothing there".
3. **The console is not affected by either step.** Nor are the web app, the join page or the site build: they do not read these tables directly.
4. **The Admin in use is the codespace app opened in a browser, not an installed phone app.** In 24 hours every Admin action came from a computer-type browser (an iPad also reports itself that way), none from an installed app. Eleven requests at 9:19 AM have a form that only the codespace's current code sends. So a code change reaches the operator's Admin on the next app restart; no store build is needed.

## Every action

"Works" = no change needed. "Stops" = refused or blank until the numbered change in the next section is done.
"Admin" is the Admin tab of the codespace app. Every Admin screen opens in a phone browser while the codespace app is running; the phone-browser column says whether the action itself needs anything more.

| Action | Where | Signs in with | Phone browser | Console covers it | After the sitting | After 2b |
|---|---|---|---|---|---|---|
| Generate boards (Daily Workflow, all 5 steps) | Admin | Admin unlock | yes | no, and not planned | **Stops** (1) | **At risk**: lock check blind (2) |
| Rebuild one board | Admin, Intelligence | Admin unlock | yes | no, and not planned | **Stops** (1) | **At risk**: lock check blind (2) |
| Import results, midday or evening | Admin | Admin unlock | yes | planned (D) | Import works; its grading step **stops** (1) | **At risk**: reads before it writes (2) |
| Import results by command | Codespace `import:results` | codespace service key | no | no | Works | Works |
| Release or drop a held result | Admin | Admin unlock | yes | planned (D3) | Works | Works with (2) |
| Correct a result | Admin import, then grade again | Admin unlock | yes | planned (D3) | Correction works; grading **stops** (1) | **At risk** (2) |
| Grade a day | Admin | Admin unlock | yes | planned (D) | **Stops** (1) | Works once (1) is done; the hit screens need (2) |
| Change an engine setting | Admin | Admin unlock | yes | no | Works | Works |
| Coverage, health, history, fingerprint and learning screens | Admin | Admin unlock | yes | partly planned (B) | Works | **Blank** (2) |
| Publish the site | Admin button, or `site-deploy` | Admin unlock, or GitHub sign-in | yes | planned, read-only (B) | Works | Works |
| Publish the web app, join page, console | GitHub workflows | GitHub sign-in | yes | planned, read-only (B) | Works | Works |
| Start the reel run on the GitHub runner | Admin button | Admin unlock | yes | no | Works | **Stops** (3) |
| Reel steps by command (`reel:daily`, one kind, minimum day) | Codespace | codespace keys | no | no | Works | **Stops** (3) |
| Reel data check (`reel-preflight`) | Codespace and runner | codespace keys | no | no | Works | **Stops** (3): reports no data |
| Captions sheet, reel publish, Pro brief data | Codespace | codespace service key | no | no | Works | Works |
| Post to the Pro and Free groups | Facebook, by hand | Facebook | yes | no | Works | Works |
| Post to Page, Instagram, YouTube | Buffer, or Admin publish | Buffer, or Admin unlock | yes | no | Works | Works |
| Import the Facebook subscriber list | Admin | Admin unlock | yes | yes, ROSTER (built, not live) | Works | Works |
| Approve or reject a Pro claim, grant or end Pro | Console, PRO | email link and authenticator code | yes | yes | Works | Works |
| The same from Admin | Admin, Pro access | Admin unlock | does not work today: `pro-admin` is not deployed | yes | Works once `pro-admin` is deployed | Works |
| Members, list, log | Console | email link and authenticator code | yes | yes | Works | Works |
| Fault check (`monitor:fault`) | Codespace | codespace keys | no | no | Works | **Stops** (3). **It would see no draws** |
| Catch-up boards and intelligence, backtest, hit check, parity | Codespace | codespace service key | no | no | Works | Works |
| Set keys, return addresses, domains | Supabase, Cloudflare, GitHub | the operator's own sign-ins | yes | no | Works | Works |

Not used by any button today: `send-push`, `generate-weight-proposal`. The ZK30 and Texas import functions follow change (1).

## What must change first

**Before the sitting**

1. **Send the Admin key with board building, grading, rebuilds and the report.** Built, not committed. The setting that turns it on (`EXPO_PUBLIC_EDGE_FN_ADMIN_KEY`) must go on in the same sitting as the deploy, then the codespace app is restarted. Sent early, the live functions refuse it in a browser. Order: commit, deploy `admin-ops`, deploy the functions, turn the setting on, restart, check.

**Before stage 2b**

2. **Admin reads through `admin-ops`.** Built, not committed; it starts working when the new `admin-ops` is deployed. **One fault in it must be fixed first:** if that read fails, it quietly falls back to the direct read, which 2b turns into an empty answer. The "board is locked, matches are already recorded" check then reads as unlocked. After 2b a failed Admin read must stop with an error.
3. **The reel tools read with the service key.** Built for the filmed pages of six tools, not committed, so the GitHub runner does not have it. Not built for the tools' own data reads: `reel-preflight`, `render-verification-reel`, `render-allday-body`, `render-record-body`, `render-public-hook`, `render-verify-slate`, `reel-triple`, `fault-monitor`, and two report scripts (`generate-jurisdiction-report`, `stat01`).
4. **The classic app's member screens read the tables directly.** After 2b any installed copy shows empty boards. No installed copy made a request in the 24 hours checked. This is why the phone release has to move to the web screens first.

## The check after each step

- **After the sitting:** grade yesterday from Admin (counts must not change), then the next morning's normal Daily Workflow. Going back: redeploy the earlier functions and turn the setting off.
- **After 2b:** open Admin coverage, run `reel-preflight`, film one board, open the web app as Free and as Pro. Going back: put the dropped read rules back.

## What the operator checks on the phone

One thing, because 24 hours of logs cannot prove a negative: **is there a HitMaster app icon on the phone that opens without the codespace running?** If yes, do not use its Admin after the sitting; it would be refused, and it goes blank after 2b. If no, nothing to do.

## Not tested

The sitting itself. Every "works" and "stops" above is read from the code and the live settings, not from a trial run.
