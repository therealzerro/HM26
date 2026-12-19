/**
 * GIFT-PRO-1: a gift link, https://app.…/gift#g=<token>. A token after the # is never sent to a server and our page counts cut it off.
 * The page's early script (scripts/member-first-view.ts) takes it out of the address before the router or the sign-in hop can read it, and keeps it on
 * this browser only, so it is still here after the sign-in. It goes as soon as the server has answered. Nothing here gives Pro: the server does, once.
 */
import { defaultDeps, type Deps, type MemberSession } from './memberAuth';
import { memberRpc } from './memberData';

/** The same three as supabase/functions/_shared/giftLink.ts, which the member build may not import. A test holds them equal. */
export const GIFT_MARK = '#g=', GIFT_TOKEN = /^[A-Za-z0-9_-]{43}$/, GIFT_TEST_TOKEN = 'test'.padEnd(43, '_');
/** The early script writes the same key in the same shape. */
export const GIFT_KEY = 'hm:gift';
export const GIFT_KEEP_MS = 14 * 86_400_000;   // as long as a link waits
export type GiftAnswer = { state: 'on'; days: number; ends: string; added: boolean } | { state: 'waits'; days: number } | { state: 'other' | 'used' | 'cancelled' | 'expired' | 'bad' };

/** Only without the early script (a local dev page) is it still in the address here. */
function fromAddress(): void {
  const t = window.location.hash.startsWith(GIFT_MARK) ? window.location.hash.slice(GIFT_MARK.length, GIFT_MARK.length + 43) : '';
  if (!window.location.hash.startsWith(GIFT_MARK)) return;
  if (GIFT_TOKEN.test(t)) window.localStorage.setItem(GIFT_KEY, JSON.stringify({ t, at: Date.now() }));
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
export function pendingGift(now = Date.now()): string | null {
  try {
    if (window.location.pathname === '/gift') fromAddress();
    const v = JSON.parse(window.localStorage.getItem(GIFT_KEY) ?? 'null') as { t?: unknown; at?: unknown } | null;
    if (v && typeof v.t === 'string' && GIFT_TOKEN.test(v.t) && typeof v.at === 'number' && now - v.at < GIFT_KEEP_MS) return v.t;
    if (v) forgetGift();
  } catch { /* private mode: nothing kept */ }
  return null;
}
export function forgetGift(): void { try { window.localStorage.removeItem(GIFT_KEY); } catch { /* nothing kept */ } }

/** The answer, or a thrown fault (then the token stays and "Try again" works). `other` keeps it too: the right account can still open it here. */
export async function openGift(s: MemberSession, token: string, d: Deps = defaultDeps()): Promise<GiftAnswer | { state: 'test' }> {
  if (token === GIFT_TEST_TOKEN) { forgetGift(); return { state: 'test' }; }
  const a = await memberRpc<GiftAnswer | null>(s, 'member_gift_claim', { p_token: token }, d);
  if (!a) throw new Error('no answer');
  if (a.state !== 'other') forgetGift();
  return a;
}

export const GIFT_COPY = {
  title: 'Your gift', wait: 'Opening your gift',
  on: 'You have Pro for {n} days.', added: '{n} days of Pro are added.', ends: 'Ends {date}.', addedEnds: 'Your Pro now ends {date}.',
  waits: '{n} days of Pro are kept for you.', waitsLine: 'You already have Pro through Facebook. Your {n} days start when that Pro ends, so you lose none of them.',
  what: 'Pro opens all 18 signals the moment they are stored, with results for every state.',
  home: 'Go to Home',
  other: 'This gift is for another email address.', otherLine: 'Sign in with the address it was sent to. The gift is still waiting.', change: 'Sign in with another address',
  used: 'This link was already used.', usedLine: 'Each gift link works once.',
  cancelled: 'This link was taken back.', expired: 'This link has expired.', goneLine: 'A gift link works for 14 days. Ask the person who sent it for a new one.', askNew: 'Ask the person who sent it for a new one.',
  bad: 'Open your gift link again.', badLine: 'We could not find a gift on this page. Open the whole link you were sent, in this browser.',
  test: 'This was a test email.', testLine: 'A real gift link opens Pro on this page.',
  failed: 'We could not open your gift. Nothing was used up.', again: 'Try again',
} as const;
