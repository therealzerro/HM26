/**
 * sitePublish — client for the site-publish Edge Function (MKT-107 R3).
 *
 * Asks GitHub to rebuild and upload the search site. Operator-triggered only:
 * called from the Admin "Publish site" button and from the operator's hand-off
 * log taps, never from a timer.
 *
 * Nothing about a board travels through here. The build reads the
 * site_public_* views, which hold the release times: a build before the All-Day board opens to Free
 * carries yesterday's free board.
 *
 * Auth mirrors reelRun: the stored ADMIN_OPS_KEY goes out as X-Admin-Key.
 */
import Constants from 'expo-constants';
import { getStoredAdminKey, AdminKeyMissingError, AdminKeyInvalidError } from './subscriberAdminClient';

const extra = Constants.expoConfig?.extra || {};
const SUPABASE_URL = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export interface SiteRun { id: number; run_number: number; status: string; conclusion: string | null; created_at: string; updated_at: string; html_url: string }
export interface SitePublishStatus { configured: boolean; run: SiteRun | null }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase configuration missing');
  const adminKey = await getStoredAdminKey();
  if (!adminKey) throw new AdminKeyMissingError();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/site-publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'X-Admin-Key': adminKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw new AdminKeyInvalidError();
  const text = await res.text();
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { parsed = { error: text }; }
  if (!res.ok || parsed?.error) throw new Error(parsed?.error || `site-publish error ${res.status}`);
  return parsed as T;
}

export const fetchSitePublishStatus = (): Promise<SitePublishStatus> => call<SitePublishStatus>({ action: 'status' });
export const startSitePublish = (reason = 'button'): Promise<{ started: true; reason: string }> => call({ action: 'start', reason });

/**
 * The hand-off hook (R3): every logged hand-off, Pro or Free, asks for a site
 * build. Best effort and silent: a failed request never fails the hand-off,
 * and the "Publish site" button is the manual way to do the same thing.
 */
/** Best-effort build request from any operator action (Daily Workflow, import, grading). Never throws. */
export function requestSiteBuild(reason: string): void {
  void startSitePublish(reason).catch((e: unknown) => { console.log(`[site] build request (${reason}) failed:`, e); });
}

/** Where the built site answers until the domain is attached (step 6). Admin-only use. */
export const SITE_PREVIEW_ORIGIN = 'https://hitmasterzk.pages.dev';
export interface SiteBuildInfo { line: string; built_at: string; source: string; pages: number }
/** The summary line of the build that is LIVE (written by the build itself). Null when unreadable. */
export async function fetchLiveSiteBuild(): Promise<SiteBuildInfo | null> {
  try {
    const res = await fetch(`${SITE_PREVIEW_ORIGIN}/build.json?t=${Date.now()}`);
    if (!res.ok) return null;
    const j = await res.json();
    return j && typeof j.line === 'string' ? (j as SiteBuildInfo) : null;
  } catch { return null; }
}

export function requestSiteBuildAfterHandoff(targetName: string): void {
  const reason = `hand-off ${String(targetName).toLowerCase().replace(/[^a-z0-9 ]/g, '').slice(0, 30)}`.trim();
  void startSitePublish(reason).catch((e: unknown) => { console.log('[site] build request after hand-off failed:', e); });
}
