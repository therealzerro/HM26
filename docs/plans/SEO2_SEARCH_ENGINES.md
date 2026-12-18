# SEO-2 C: other search engines and ping-on-publish (PLAN ONLY, nothing built)

Ledger 12/17 9:55 PM: "Submitting the site to other search engines, and any ping-on-publish that needs a token file: plan only, list what each asks of the operator." Written from what each service documented as of mid-2026; each step should be re-read on the service's own page before it is done.

## Where we stand

- Google: the site is in Search Console (the operator's). The sitemap index is `/sitemap.xml`; `robots.txt` names it. Every sitemap entry carries the date its own data last changed, so Google sees what is fresh after each import. Google's old "ping" address was retired in 2023; the dates are the signal.
- Nothing else is set up.

## 1. Bing Webmaster Tools (also feeds DuckDuckGo, Yahoo and others that use Bing's index)

| Asks of the operator | Notes |
|---|---|
| Sign in at Bing Webmaster Tools with a Microsoft account | his account, his sign-in |
| Add the site by **importing from Google Search Console** (one consent screen), or verify by one of: a DNS record, a small file at the site root, a tag in the page head | Import is the least work and needs no change here. A file or tag would be a small build change (a file in `site/`), on an order. A DNS record is his to add; nothing in DNS is touched from this repo. |
| Submit `https://hitmasterzk.com/sitemap.xml` once | after that Bing re-reads it |

Needs from Claude Code: nothing if he imports. One file or one tag if he picks those.

## 2. IndexNow (a ping on publish; read by Bing, Yandex, Seznam, Naver; NOT by Google)

How it works: the site holds a key file at its root (`/<key>.txt`, the key inside). After a publish, one request names the addresses that changed. The key is not a secret (it is public in the file), but it proves the request comes from the site.

| Asks of the operator | Notes |
|---|---|
| His yes to the build | it adds a file to the site and one outbound request to the publish |
| Nothing to sign up for | the key is made here, 32 hex characters |

Build, if ordered (not built):
- `site/` writes `/<key>.txt`.
- The `site-deploy` workflow, after a green upload, posts the changed addresses (the pages whose sitemap date moved in this build: after an import, the state pages, the day's date page, the results index, home). One request, at most 10,000 addresses.
- No timer: it rides the publish the operator's action already starts.
- A test holds: the key file is there, only our own host's addresses are sent, nothing is sent on a failed or empty build.
- Limits to state honestly: it is a hint, not a promise of indexing; Google ignores it.

## 3. Yandex Webmaster, Naver, Seznam

Small for a US audience. Each asks for an account and a verify file or tag. Recommendation: skip; IndexNow already reaches them if it is built.

## 4. Not recommended

- Paid "submit to 500 engines" services: no value, and some are spam.
- Pinging Google by any unofficial address: retired, does nothing.

## What Ledger reads weekly from Search Console (part D, no build)

Pages with impressions and no clicks (fix the title); queries on page two (build or strengthen the page). `npx tsx scripts/seo-report.ts` gives the build-side list (titles over 60 characters, duplicates, pages nothing links to) to read beside it.
