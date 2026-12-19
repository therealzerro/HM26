# "Assemble today's reels": set-up, once (CONSOLE-REELS-1 part B)

After the code is on `main`. Steps 1 to 3 are the operator's; nobody else sees the key.

1. Make one long random password, 40 letters and digits, in a password manager. This is the **run key**.
2. GitHub, the HM26 repo: **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. Name `REEL_RUN_KEY`, Secret = the run key, **Add secret**.
3. Supabase, the project: **Edge Functions**, **Secrets**. Name `REEL_RUN_KEY`, Value = the same run key, **Save**.
4. On his word: the migrations `2026_12_18_console_reels.sql`, then `2026_12_18_reel_runs.sql`.
5. On his word: deploy `reel-gate` (`--no-verify-jwt`) and `console-pro`.
6. `console-deploy`.
7. First run: Growth, Reels, "Assemble today's reels", on a day whose reels are not made yet.
8. After the first good run: on the page of step 2, if `REEL_SUPABASE_SERVICE_ROLE_KEY` is listed, delete it. Nothing uses it any more.

## The second button, "Assemble Midday verify" (REEL-MIDDAY-1)
Same keys, same workflow. It makes today's same-day Midday match reel and nothing else. It is greyed, with the reason, until today's Midday results are imported and graded, and the Midday board has a match. Nothing has to be marked posted. The old way still works: `npm run reel:verify-midday`.

## The order, and Track Record
The reels are built, stored and listed in the order of `constants/reelOrder.json`. Track Record is built every day, also when all 30 days matched. If one of its other checks stops it, the run's line says which one.

## The teaser email (L1-DELAY-1)
Copying today's All-Day Free caption sets it: ten minutes later, not before 8:46 AM ET. The card says when it goes and when it went. To stop it in those ten minutes, switch L1 (or list mail) off: the switch is read at the send.

## The GitHub key that starts the run: check it first
`REEL_GH_TOKEN` (Supabase, already set for the site build) starts the run. It must hold **Actions: Read and write** on this repo and nothing wider (Ledger 12/18 2:22 PM).
The old set-up script also asked for **Secrets**, so it may be wider. Only the operator can see it:
1. GitHub: your picture, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**. Open the one used for HM26.
2. Under Repository permissions: if it lists only **Actions (read and write)** and **Metadata (read)**, and Repository access is only HM26, keep it. Done.
3. If it lists anything more: **Generate new token**. Repository access: **Only select repositories**, HM26. Repository permissions: **Actions**, Read and write. Nothing else. **Generate token**, copy it.
4. Supabase, **Edge Functions**, **Secrets**: save it as `REEL_GH_TOKEN` (it replaces the old value; the site build uses the same name and keeps working).
5. Back on the GitHub page, delete the old token.

To stop the button at once: delete `REEL_RUN_KEY` in Supabase.
