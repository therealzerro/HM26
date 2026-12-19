/** Escape closes it, on the web. The Modal's own listener misses it now and then in Safari's engine (1 time in 14, RUN-ALL-1 batch 2). */
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** Sheets open on top of each other: Escape closes the top one only. */
const stack: object[] = [];
export function useEscape(onClose: () => void, on = true): void {
  useEffect(() => {
    if (!on || Platform.OS !== 'web' || typeof window === 'undefined' || !window.addEventListener) return;
    const me = {}; stack.push(me);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && stack[stack.length - 1] === me) { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); stack.splice(stack.indexOf(me), 1); };
  }, [onClose, on]);
}
