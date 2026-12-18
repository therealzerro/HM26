/**
 * ROSTER-MAIL-1 (Ledger 12/18 12:58 PM ET): the button in the email to Facebook Pro subscribers opens the sign-in page with their
 * address filled in. The link holds a signed token after the #, never the address. The page takes it off its own address at once and
 * asks our server, by POST, which address it stands for. Any doubt (old, changed, stopped, offline) = an empty box, as always.
 * Nothing is sent to anyone here: the member still presses the button and still has to open the email.
 */
import Constants from 'expo-constants';

const TOKEN = /^#r=(R\.[0-9a-z]{1,11}\.[A-Za-z0-9_-]{43})$/;
/**
 * The token this page was opened with, once. null = none. The page's early script (scripts/member-first-view.ts) takes it off the address
 * and leaves it in window.__hmf: the router reads the address before any module of ours and writes the # part back in front of the query
 * (seen in Chrome's and Safari's engines 12/18; the same trap as BUG-191). Without that script (a local dev page) the box just stays empty.
 */
export function takeRosterToken(): string | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __hmf?: string }, t = TOKEN.exec(w.__hmf ?? '')?.[1] ?? null;
  delete w.__hmf;
  return t;
}
export async function rosterAddress(token: string): Promise<string | null> {
  const base = (Constants.expoConfig?.extra?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL) as string | undefined;
  if (!base) return null;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(`${base}/functions/v1/lead-unsubscribe?t=${encodeURIComponent(token)}&p=address`, { method: 'POST', signal: stop.signal });
    const email = res.ok ? ((await res.json()) as { email?: unknown }).email : null;
    return typeof email === 'string' && /^[^\s@]{1,64}@[^\s@]{3,190}$/.test(email) ? email : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
