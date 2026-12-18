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

`REEL_GH_TOKEN` (Supabase, already set for the site build) starts the run. If the console says GitHub did not start it, that token needs **Actions: Read and write** on this repo.
To stop the button at once: delete `REEL_RUN_KEY` in Supabase.
