/**
 * MKT-107 R1 (Ledger ruling 2026-12-13) — the search site and its one-way valve.
 *
 * hitmasterzk.com (apex + www) is the SEARCH SITE. Traffic flows one way:
 * Google/Bing → site → the Facebook free group. NO Meta surface and no YouTube
 * string may link to it or name it — not the Page, Instagram, either group, a
 * caption, comment, bio, sheet line, Buffer post, pixel or ad. MKT-81's reason
 * stands: Meta reviews the destination of a link.
 *
 * This file and /site are the only code that may spell the host.
 * `app_config.brand_domain` stays unread by Meta-bound code (R1f).
 * Reserved, NOT built: a separate clean tier-1 host for a future paid Meta
 * funnel (e.g. a `join.` subdomain) on MKT-81's design.
 */
export const SEARCH_SITE_HOST = 'hitmasterzk.com';
export const SEARCH_SITE_ORIGIN = `https://${SEARCH_SITE_HOST}`;

/** Matches the host however it is typed in a caption: with www, spaces or "dot". */
export const SEARCH_SITE_RE = /hitmasterzk\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*com/i;
