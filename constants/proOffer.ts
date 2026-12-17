/**
 * proOffer — THE ONE CODE MIRROR of the Pro price and the Pro sign-up link
 * (MKT-95, Ledger work order 2026-12-12).
 *
 * Source of truth = app_config rows (not engine keys):
 *   pro_price_usd · pro_price_display · pro_price_display_caps · social_pro_url
 * This file mirrors them so pure code (templates, lint, tests, the endcard
 * registry) has a value without I/O. NOTHING else in the repo may hard-code a
 * Pro price or a Pro sign-up link — `npm run check:pro-offer` (part of
 * `npm run lint`) fails on a literal anywhere else, and `--live` (run by
 * reel:check and build-endcard) fails when this mirror and app_config differ.
 * A price change is: update the rows, update this file, rebuild the endcards.
 *
 * No imports — consumed by lib/, scripts/, components/ and __tests__.
 */

export const PRO_PRICE_USD = 4.99;
/** Captions and prose. */
export const PRO_PRICE_DISPLAY = '$4.99/mo';
/** CTA-2 item 8 (Ledger 12/16 11:13 PM): the yearly plan. Never offered through Facebook; the pages name it only where a checkout can take it. */
export const PRO_ANNUAL_USD = 44.99;
/** The line, or null while there is no such checkout. `checkout` is cryptoUrl(...) today, and the card checkout later. */
export function annualLine(checkout: string | null): string | null {
  return checkout ? `Or $${PRO_ANNUAL_USD.toFixed(2)} a year: $${(PRO_ANNUAL_USD / 12).toFixed(2)} a month, paid yearly.` : null;
}
/** MKT-95 A1: the day the price changed. New subscribers pay it from this day; existing ones from their first renewal after it. */
export const PRO_PRICE_CHANGE_DATE = '2026-12-12';
/** Cards and endcards. */
export const PRO_PRICE_DISPLAY_CAPS = '$4.99/MO';
/** Meta's own "Promotional link" for the Page subscription — exact, trailing slash included. */
export const SOCIAL_PRO_URL = 'https://www.facebook.com/HitMasterapp/subscribe/';

/** app_config key ↔ mirror value. `check:pro-offer --live` compares these. */
export const PRO_OFFER_CONFIG: Record<string, string> = {
  pro_price_usd: String(PRO_PRICE_USD),
  pro_price_display: PRO_PRICE_DISPLAY,
  pro_price_display_caps: PRO_PRICE_DISPLAY_CAPS,
  social_pro_url: SOCIAL_PRO_URL,
  // legacy key the shipped Publish console still reads; kept in step
  social_pro_price: PRO_PRICE_DISPLAY,
};

/** The Pro ROOM itself — Admin hand-off buttons only. Never caption text. */
export const PRO_GROUP_HANDOFF_KEY = 'social_pro_group_url';
/** The room's address, for the "Pro room" row a Pro member sees in the web app (MKT-114 S2). A destination for members, never a sign-up link. */
export const PRO_ROOM_URL = 'https://www.facebook.com/groups/hitmasterzk';
/** The app's site checkout (PAY-2: the "or pay with crypto" link). Empty = the link is not drawn. Shown only while payments are live (constants/payCopy.ts cryptoUrl). */
export const PRO_SITE_CHECKOUT_URL: string = '';

/**
 * Lint patterns (brandLint consumes these; blocking on every tier).
 *  - retired prices: "$2.49" / bare "2.49" (to 12/12) and "$0.99" (to 5/24)
 *  - stale Pro links: the pinned-comment URL O4 used, and the Pro room URL,
 *    which is a hand-off destination and never a sign-up link
 */
export const RETIRED_PRICE_RES: RegExp[] = [/(?<![\d.])\$?\s?2[.,]49(?!\d)/, /\$\s?0?\.99(?!\d)/];
export const STALE_PRO_LINK_RES: RegExp[] = [/subscribenow/i, /groups\/hitmasterzk/i];
/** Fixtures for the lint tests — the only place test inputs with retired values may live. */
export const RETIRED_PRICE_SAMPLES = ['$2.49', '2.49', '$2.49/mo', '$0.99', '$.99/mo'] as const;
export const STALE_PRO_LINK_SAMPLES = ['https://www.facebook.com/HitMasterapp/subscribenow', 'https://www.facebook.com/groups/hitmasterzk'] as const;
/** Any facebook.com URL that is a sign-up link (path contains "subscri"). */
export const FB_SIGNUP_URL_RE = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)?(?:facebook|fb)\.com\/[^\s<>"')\]]*subscri[^\s<>"')\]]*/gi;

/**
 * D4 — the ONE-TIME Pro room price notice. Operator copy, VERBATIM. Printed on
 * the captions sheet 12/13 → 12/19, then it retires itself. The retired price
 * inside it is the ONLY allowed occurrence anywhere: lint whitelists this exact
 * text under this exact id (lintCaption `blockId`), nothing looser.
 */
export const PRICE_NOTICE = {
  id: 'pro-price-notice-2026-12',
  title: 'PIN + MESSAGE: PRICE NOTICE',
  from: '2026-12-13',
  through: '2026-12-19',
  text: [
    '💎 Pro update — please read',
    "Starting with your next renewal, Pro is $4.99/month (it's been $2.49).",
    "What you get stays the same, and it's getting stronger: every board, every session, uncovered every morning before the draw — and we're putting this into showing up every single day, without gaps.",
    "If you have questions, comment here or message us. We read every one. Thank you for being here — you're the reason this keeps going.",
  ].join('\n\n'),
} as const;

export function priceNoticeActive(dayISO: string): boolean {
  return dayISO >= PRICE_NOTICE.from && dayISO <= PRICE_NOTICE.through;
}
