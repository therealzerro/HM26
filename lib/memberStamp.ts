/**
 * P3 3.5 (Ledger 2026-12-15 4:26 PM) — the match stamp's one press-in. Member web build only; no picture, no package.
 * Kept apart from components/member/Brand.tsx so the shared number card can use it without pulling member pictures
 * into the phone app.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { WEB_MEMBER } from '@/lib/webMember';

const STAMP_KEY = 'hm_stamp_seen';
/**
 * 3.5 The match stamp presses in once, the first time it is seen that day. Returns the attribute to spread on the
 * stamp. The day is the browser's own date; the flag is one date kept on this browser. Off under reduced motion (CSS).
 */
export function useStampPress(): object {
  const [press, setPress] = useState(false);
  useEffect(() => {
    if (!WEB_MEMBER || Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      const today = new Date().toDateString();
      if (window.sessionStorage.getItem(STAMP_KEY + '_now') === today) { setPress(true); return; }   // same visit: other stamps on the page press too
      if (window.localStorage.getItem(STAMP_KEY) === today) return;
      window.localStorage.setItem(STAMP_KEY, today);
      window.sessionStorage.setItem(STAMP_KEY + '_now', today);
      setPress(true);
      window.setTimeout(() => { try { window.sessionStorage.removeItem(STAMP_KEY + '_now'); } catch { /* private mode */ } }, 1500);
    } catch { /* storage closed: no motion */ }
  }, []);
  return press ? { dataSet: { hm: 'press' } } : {};
}
