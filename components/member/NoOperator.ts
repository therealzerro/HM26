/**
 * P0.4 (Ledger 2026-12-15 4:26 PM) — the member build's stand-in for lib/subscriberAdminClient.ts.
 * lib/edgeFnAuth.ts asks that file for the stored ops key; a member has none, so the answer is always null.
 * It names no function, no header and no storage key. metro.config.js maps the real file here for the member
 * build, and FAILS the build if any other operator file is ever pulled into the member bundle.
 */
export const getStoredAdminKey = async (): Promise<string | null> => null;
