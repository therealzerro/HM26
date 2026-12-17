/**
 * Queue item 8d (docs/launch1_account_marker.md v2; Ledger 12/17: "Member marker v2: yes"): a signed-in member's browser carries one
 * cookie on our own domain, so the site can keep the six open and say "Open the web app" instead of "Log in".
 *   hm_acct = m2.<end date>.<signature>, 30 days, Secure, SameSite=Lax.
 * It holds no email, name, account id, state or tier, and signs nobody in. Written ONLY on the web app's real address: never on a
 * preview address, never in the phone app. Asked for at most once a day. Every failure is silent: the site then shows the visitor's page.
 */
import { SEARCH_SITE_HOST } from '@/constants/searchSite';
import type { Deps, MemberSession } from './memberAuth';

export const MARKER_COOKIE = 'hm_acct';
const ASKED = 'hm_mark_at', DAY = 86_400_000;
/** The page's cookie jar, address and storage; a parameter only so the rules can be tested. */
export interface Jar { host: string; cookie: string; store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }
function jar(): Jar | null {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !window.location) return null;
  return { get host() { return window.location.hostname; }, get cookie() { return document.cookie; }, set cookie(v: string) { document.cookie = v; }, store: window.localStorage };
}
const real = (j: Jar | null): j is Jar => !!j && j.host === `app.${SEARCH_SITE_HOST}`;
const AT = `; Domain=.${SEARCH_SITE_HOST}; Path=/; Secure; SameSite=Lax`;

/** After sign-in and as the app opens. */
export async function keepMarker(s: MemberSession, d: Deps, j: Jar | null = jar()): Promise<void> {
  try {
    if (!real(j)) return;
    const has = j.cookie.split('; ').some(c => c.startsWith(`${MARKER_COOKIE}=m2.`)), asked = Number(j.store.getItem(ASKED)) || 0;
    if (has && d.now() - asked < DAY && d.now() >= asked) return;
    const r = await d.fetch(`${d.url}/functions/v1/site-board?mark=1`, { headers: { Authorization: `Bearer ${s.access_token}` } });
    if (!r.ok) return;
    const m = (await r.json()) as { mark?: string; days?: number };
    if (!/^m2\.[0-9a-z]{1,9}\.[A-Za-z0-9_-]{43}$/.test(m.mark ?? '')) return;
    j.cookie = `${MARKER_COOKIE}=${m.mark}; Max-Age=${Math.min(Number(m.days) || 0, 30) * 86_400}${AT}`;
    j.store.setItem(ASKED, String(d.now()));
  } catch { /* the site shows the visitor's page */ }
}
/** Whenever the sign-in on this device ends, whoever ended it. */
export function dropMarker(j: Jar | null = jar()): void {
  try { if (!real(j)) return; j.cookie = `${MARKER_COOKIE}=; Max-Age=0${AT}`; j.store.removeItem(ASKED); } catch { /* it runs out by itself */ }
}
