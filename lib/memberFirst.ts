/**
 * SPEED-01 step A (Ledger 2026-12-16 3:35 PM) — the first view of the member web app is in the page itself
 * (scripts/member-first-view.ts puts it there at build), so it can be read before the script arrives.
 * This is the hand-over: the app calls it once its own screen is drawn. What the visitor typed or tapped
 * meanwhile comes back, and the early view goes away. Null = no early view (every other build, or already taken).
 */
export interface FirstView { email: string; /** the visitor already pressed the button */ send: boolean; focused: boolean; mode: 'create' | 'signin' | null }

export function takeFirstView(): FirstView | null {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  const el = document.getElementById('hmf');
  if (!el) return null;
  const input = el.querySelector('input');
  const mode = el.getAttribute('data-mode');
  const out: FirstView = {
    email: input?.value ?? '', send: el.getAttribute('data-send') === '1', focused: !!input && document.activeElement === input,
    mode: mode === 'create' || mode === 'signin' ? mode : null,
  };
  el.remove();
  return out;
}

/** After the app's own screen is on the glass: two frames, so nothing blinks. */
export function afterPaint(fn: () => void): void {
  if (typeof requestAnimationFrame !== 'function') { fn(); return; }
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
