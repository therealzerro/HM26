/**
 * MKT-108 — the sign-up bot check (Cloudflare Turnstile), web only.
 *
 * Supabase checks the token on the server when its bot check is switched on;
 * this file only fetches one. Rules:
 *   - OFF unless EXPO_PUBLIC_TURNSTILE_SITE_KEY is set at build time (a site key
 *     is public by design; the secret half lives in Supabase only).
 *   - Nothing is loaded when the sign-in page opens. Cloudflare's script is
 *     fetched the first time the visitor touches the email box, so a signed-out
 *     landing still makes no request outside the host.
 *   - A token works once. Every send asks for a fresh one. If the visitor ticks
 *     Cloudflare's box after a send has given up (two minutes), that token is kept
 *     and the next send uses it.
 *   - No wording of ours: the widget shows itself only if Cloudflare needs the
 *     visitor to act ("interaction-only"), and then the words are Cloudflare's.
 */
export const BOT_CHECK_SITE_KEY: string = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';
export const BOT_CHECK_ON: boolean = BOT_CHECK_SITE_KEY.length > 0 && typeof document !== 'undefined';
export const BOT_CHECK_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** The element the widget is drawn in (sign-in page). */
export const BOT_CHECK_ELEMENT_ID = 'hm-bot-check';
const WAIT_MS = 120_000;
/** A token is good for 300 s at Cloudflare; one that arrived late is kept for less than that. */
const LATE_TOKEN_MS = 240_000;

type Turnstile = { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void };
let loading: Promise<Turnstile> | null = null;
let widgetId: string | null = null;
/** A token that arrived after its send had given up (the visitor ticked the box late). The next send uses it. */
let late: { token: string; at: number } | null = null;

/** Fetch Cloudflare's script once. Safe to call early (email box focus). */
export function loadBotCheck(): Promise<Turnstile> | null {
  if (!BOT_CHECK_ON) return null;
  if (loading) return loading;
  loading = new Promise<Turnstile>((resolve, reject) => {
    const have = () => (window as any).turnstile as Turnstile | undefined;
    if (have()) { resolve(have()!); return; }
    const s = document.createElement('script');
    s.src = BOT_CHECK_SCRIPT; s.async = true; s.defer = true;
    s.onload = () => (have() ? resolve(have()!) : reject(new Error('bot check: script loaded without its object')));
    s.onerror = () => reject(new Error('bot check: script did not load'));
    document.head.appendChild(s);
  });
  loading.catch(() => { loading = null; }); // a later send may try again
  return loading;
}

/**
 * One fresh token, or null when the check is off. Rejects if Cloudflare refuses,
 * the script cannot load or nothing comes back in a minute.
 */
export async function botCheckToken(): Promise<string | null> {
  const l = loadBotCheck();
  if (!l) return null;
  if (late) { const k = late; late = null; if (Date.now() - k.at < LATE_TOKEN_MS) return k.token; }
  const t = await l;
  const el = document.getElementById(BOT_CHECK_ELEMENT_ID);
  if (!el) throw new Error('bot check: no element');
  if (widgetId) { try { t.remove(widgetId); } catch { /* already gone */ } widgetId = null; }
  return new Promise<string>((resolve, reject) => {
    let over = false;
    const timer = setTimeout(() => { over = true; reject(new Error('bot check: timed out')); }, WAIT_MS);
    const done = (f: () => void) => { clearTimeout(timer); f(); };
    widgetId = t.render(el, {
      sitekey: BOT_CHECK_SITE_KEY,
      appearance: 'interaction-only',
      size: 'flexible',
      theme: 'light',
      callback: (token: string) => { if (over) late = { token, at: Date.now() }; else done(() => resolve(token)); },
      'error-callback': (code: unknown) => { done(() => reject(new Error(`bot check: ${String(code)}`))); return true; },
      'timeout-callback': () => done(() => reject(new Error('bot check: challenge timed out'))),
    });
  });
}
