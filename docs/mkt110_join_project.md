# The join host's Pages project: settings, in order

Files only. The project does not exist, and nothing here has been run. `JOIN_LINK_LIVE` stays false, so no Facebook or YouTube text can carry the address until the operator says so.

Upload: Actions tab, `join-deploy`, "Run workflow". It creates the project `hitmasterzk-join` on its first run. Choose `preview` or `test`. Both are noindex; the job cannot build an indexable version.

| # | What | Where | Whose hand |
|---|---|---|---|
| 1 | Run `join-deploy` once. The pages load; both forms answer "Something went wrong", because no setting exists yet. That is expected. | GitHub, Actions | operator |
| 2 | Add the host from step 1 to both bot-check widgets: the sign-in widget (for `/login/`) and the web forms widget (for the join form). | Cloudflare, Turnstile | operator |
| 3 | Repository variables, public by design: `JOIN_TURNSTILE_SITE_KEY` (web forms widget) and `JOIN_LOGIN_TURNSTILE_SITE_KEY` (sign-in widget). Swapping them breaks both forms. | GitHub, Variables | operator |
| 4 | Project settings for the form functions (table below). | Cloudflare, the project's settings | operator |
| 5 | Add the web app's sign-in landing address to the allowed return addresses, if it is not there. | Supabase, sign-in settings | operator |
| 6 | Run `join-deploy` again, so the keys from step 3 are built in and the settings from step 4 take effect. | GitHub, Actions | operator |
| 7 | Check on a phone: ask for a link on `/login/`, open it from the mail app, land signed in. Then the join form once. | his phone | operator |

Project settings (step 4). `LEAD_PROXY_SECRET` is a secret: typed in by the operator, never written down here, in a message or in the repo.

| Name | What it holds |
|---|---|
| `AUTH_ENDPOINT` | the sign-in service's address for asking for a link (ends in `/auth/v1/otp`) |
| `AUTH_PUBLIC_KEY` | the sign-in service's public key |
| `LOGIN_RETURN` | the web app's sign-in landing address (ends in `/auth-callback`) |
| `LEAD_ENDPOINT` | the `web-lead` function's address |
| `LEAD_PROXY_SECRET` | the same value as `WEB_LEAD_PROXY_SECRET` on `web-lead` |

`web-lead` already accepts a `join_login` sign-up (version 5, live 12/15), so the ticked box needs no new deploy.

**Not here on purpose:** the real join address, `JOIN_ORIGIN` (it only fills the share tags and waits for the real address), and the indexable build. Each is a later word from the operator.

**Gates before any Facebook link (Ledger, 12:47 PM order):** public sign-in mail works, the operator accepts the member app, the real domain is attached on the operator's word, and the sign-in link passes on a real phone. The first gate named SES production access; the mail stopgap (OPS-14) may meet it another way. Ledger to say.
