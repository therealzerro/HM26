/**
 * GA-1 in the member web app: one page view for each screen, and the event names. Off unless the build carries the switch
 * (EXPO_PUBLIC_ANALYTICS_LIVE, from the repo variable ANALYTICS_LIVE). The rules are in constants/analytics.ts (TAG_JS).
 */
import { useEffect } from 'react';
import { usePathname } from 'expo-router';
import type { GaEvent, GaExtra } from '@/constants/analytics';
import { WEB_MEMBER } from '@/lib/webMember';

// A build without the switch does not even carry the tag's text: the bundler drops the branch.
const TAG_JS: string = process.env.EXPO_PUBLIC_ANALYTICS_LIVE === '1' ? require('@/constants/analytics').TAG_JS : '';
const LIVE = WEB_MEMBER && process.env.EXPO_PUBLIC_ANALYTICS_LIVE === '1';

function hmv(name: GaEvent | 'page_view', extra?: GaExtra): void {
  if (!LIVE || typeof document === 'undefined') return;
  const w = window as unknown as { hmv?: (n: string, p?: GaExtra) => void };
  try {
    if (!w.hmv) { const s = document.createElement('script'); s.text = TAG_JS; document.head.appendChild(s); }
    w.hmv?.(name, extra);
  } catch { /* a count is never worth a screen */ }
}

/** A name and, for the record's doors, one or two set words (where it was opened from, which view): never a value, a number, a state or an account. */
export const countVisitEvent = (name: GaEvent, extra?: GaExtra): void => hmv(name, extra);

/** Draws nothing. The return page (/auth-callback) is skipped inside TAG_JS too. */
export function VisitCount() {
  const path = usePathname();
  useEffect(() => {
    if (!LIVE || path === '/auth-callback') return;
    // The router tells us the new path a moment before the address bar has it, and TAG_JS reads the address bar.
    let tries = 0, t: ReturnType<typeof setTimeout>;
    const go = () => { if (window.location.pathname.replace(/(.)\/$/, '$1') === path || ++tries > 20) hmv('page_view'); else t = setTimeout(go, 50); };
    go();
    return () => clearTimeout(t);
  }, [path]);
  return null;
}
