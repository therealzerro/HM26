# OPS-15 C — how the builds and the reel rig read the switches (plan; the server side is built)

Ledger 12/16 9:53 AM, Part 3 C: "A switch read at build time says 'takes effect at the next publish'. Plan how the reel rig reads it."

## Where each switch is read today

| Switch | Code value today | Read by | When |
|---|---|---|---|
| `fb_site_link` | `FB_SITE_LINK_LIVE` in `constants/searchSite.ts` | reel rig (lines, end card), caption builder, Buffer plan, join page build | build / run of the rig |
| `join_link` | `JOIN_LINK_LIVE` in `constants/searchSite.ts` | join page build, caption lint (valve) | build |
| `payments` | `PAYMENTS_LIVE` in `_shared/payments.ts` | `order-confirm` | **every call, now also the server row** (built) |
| `list_mail` | `LIST_MAIL_LIVE` in `_shared/webLead.ts` | site and join builds (consent line), `web-lead` | build / deploy |
| `import_write` | none (new, OPS-15 D2) | console results import | **every write** (built with D2) |

The console's SWITCHES tab shows the server value and, where it can, the value in code. Until a build reads the server row, **the code value rules that build**, and the tab says so.

## The plan (one rule: the server row is the switch; code values become "lids")

1. **One reader, `scripts/lib/switches.ts`** (Node, repo scripts only): `readSwitches()` calls `switch_on` for each key with the service key the script already holds. On any failure it answers **off** and prints why. It never writes.
2. **Reel rig** (`reel:daily` in the Codespace, and the `reel-daily` workflow, which already has the service key as a secret):
   - reads the switches once at the start of the run and writes them into the run's manifest (`switches: {fb_site_link: …}`);
   - every reel and caption of that run uses the manifest value, so one run never mixes on and off;
   - the effective value is **server AND code**. The code constant stays as a lid until the operator says to retire it. So turning the switch on in the console needs no commit; turning it off in the console takes effect at the next run, even if code says on.
3. **Join page build** (`join-deploy`): today it has no database key. Option A: give it the same read-only path the site build has (`SITE_DB_URL` role, granted `EXECUTE` on `switch_on` only). Option B: the workflow is started with the switch values as inputs by `site-publish`'s sister call from the console. **Recommended: A.** It needs one grant in a later migration and one secret line, both the operator's.
4. **Site build** (`site-deploy`): the same as 3A for `list_mail` (the consent line).
5. **`web-lead`**: reads `switch_on('list_mail')` at run time beside `LIST_MAIL_LIVE` (both must be on), as `order-confirm` now does for payments.
6. **Caption lint and tests** keep reading the code constants. The valve stays strict in the repo whatever the console says. A caption built with the switch on is checked against the run manifest, not the code.

## What the operator must do for steps 3 to 5 (later, his word)
- One migration: grant `EXECUTE ON FUNCTION public.switch_on(text)` to the site build role.
- One secret line in `join-deploy` (the site's database address, the same value `site-deploy` uses).
- Deploys: `web-lead`, `order-confirm` (it is not deployed today).

Nothing in steps 1 to 6 changes a board, the engine or a member screen.
