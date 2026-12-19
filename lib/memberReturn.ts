/**
 * The one-time code in a sign-in link (order 8c), taken out of the address BEFORE the router reads it. The router reads the address
 * when its own file loads, ahead of every module of ours, so the page's early script does it (scripts/member-first-view.ts) and
 * leaves it in window.__hmr. This module takes it from there, once, and holds it in memory only.
 *
 * BUG-191 (2026-12-17): the router keeps its own copy of the address and writes it back on the next render. Clearing it later
 * meant replacing the page's own route, which left a second copy of that route; the move to Home after the tap then looped
 * until the page went blank. Never clear it with the router. Nothing is spent here: only the tap spends the code.
 */
import { claimKeyFromUrl, tokenHashFromUrl } from './memberAuth';
import { offerFromUrl, type Pro7From } from './pro7';
import { WEB_MEMBER } from './webMember';

export interface PendingTap { hash: string; claim: string | null; /** PRO7-1: the link came from the offer page */ offer: Pro7From | null }
let pending: PendingTap | null = null;

export function takeReturnCode(): void {
  if (typeof window === 'undefined' || !window.location) return;
  const w = window as unknown as { __hmr?: string };
  const at = w.__hmr ?? window.location.href; delete w.__hmr;
  const hash = tokenHashFromUrl(at);
  if (!hash) return;
  pending = { hash, claim: WEB_MEMBER ? claimKeyFromUrl(at) : null, offer: WEB_MEMBER ? offerFromUrl(at) : null };
  // Only without the early script (a local dev page) is it still in the address here.
  if (tokenHashFromUrl(window.location.href)) window.history.replaceState(null, '', window.location.pathname);
}
export const pendingTap = (): PendingTap | null => pending;
export const clearPendingTap = (): void => { pending = null; };
