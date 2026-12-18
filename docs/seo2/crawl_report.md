# What a crawler meets (SEO-2 C)

From a build with made-up rows for every state, analytics on. Run: `npx tsx scripts/seo-report.ts`.

| Check | Count | Which |
|---|---|---|
| Pages | 1395 | 1393 may be indexed |
| Addresses in the sitemaps | 1393 | |
| Sitemap address with no page (a crawler would get "not found") | 0 | none |
| Page that may be indexed but is in no sitemap | 0 | none |
| Page marked "do not index" that is in a sitemap | 0 | none |
| Redirects in the sitemap | 0 | the site is plain files: every sitemap address is a page of the build, with its closing slash |
| Sitemap entry with no date | 0 | |
| Two pages with one title | 0 | none |
| Two pages with one description | 0 | none |
| Title over 60 characters | 56 | `/`, `/results/2026-09-01/`, `/results/2026-09-02/`, `/results/2026-09-03/`, `/results/2026-09-04/`, `/results/2026-09-05/`, `/results/2026-09-06/`, `/results/2026-09-07/`, `/results/2026-09-08/`, `/results/2026-09-09/`, `/results/2026-09-10/`, `/results/2026-09-11/`, and 44 more |
| Description over 155 characters | 1 | `/all-states-lottery-results/` |
| Page nothing links to | 0 | none |
| Link to a page that is not there | 0 | none |
| Canonical missing, doubled or not the page's own | 0 | none |
| Not exactly one H1 | 0 | none |
| Page over 54 KB (the build stops at 60) | 0 | none |
