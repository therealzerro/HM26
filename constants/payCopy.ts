/**
 * ORDER PAY-2 (Ledger 12/16 11:18 PM): two ways to pay, until cards on the site. Word for word.
 * Every Pro offer (the day-6 Pro week card, the Pro sheet = the Home and Account Pro card, the site's Pro page and home plan card)
 * gets ONE main button and ONE text link:
 *   main  "Get Pro: pay by card through Facebook" → SOCIAL_PRO_URL (constants/proOffer.ts), with the line under it;
 *   link  "or pay with crypto" → the site checkout, shown ONLY when payments are live.
 * The plain lines (constants/plainLines.ts) stay under all of it.
 */
/**
 * The pages' copy of the code switch PAYMENTS_LIVE (supabase/functions/_shared/payments.ts). A server file may never reach the
 * member bundle (metro.config.js stops the build), so this is a mirror, and __tests__/pay2.test.ts fails the moment the two differ:
 * flip both in one commit.
 */
export const PAYMENTS_LIVE_PAGES: boolean = false;

export const PAY_COPY = {
  main: 'Get Pro: pay by card through Facebook',
  cardLine: 'Card payments are handled by Facebook.',
  crypto: 'or pay with crypto',
  /** The Pro sheet: a Facebook subscriber becomes Pro through the roster. */
  roster: 'Already subscribed on Facebook? Pro turns on when you sign in with the same email.',
} as const;

/**
 * The crypto link's address (the app's PRO_SITE_CHECKOUT_URL, the site's SITE.siteDoors.proCheckoutUrl), or null while it must stay hidden: payments live in code (PAYMENTS_LIVE) AND a checkout address set.
 * The server switch (console SWITCHES, `payments`) is the other half: order-confirm refuses every order while it is off, and the
 * console turns it on only after its launch check. LEDGER CHECK: pages cannot read the server switch at view time, so they show
 * the link on the code value; both must be on before PAYMENTS_LIVE is flipped (OPS-15 C "Both this switch and the code value").
 */
export function cryptoUrl(url: string, live: boolean = PAYMENTS_LIVE_PAGES): string | null {
  return live && url ? url : null;
}
