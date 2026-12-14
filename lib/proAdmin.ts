/**
 * proAdmin — the Admin app's client for the pro-admin edge function
 * (MKT-108 M3, work order 4.8). Operator-triggered only. Auth mirrors
 * sitePublish: the stored ADMIN_OPS_KEY goes out as X-Admin-Key.
 */
import Constants from 'expo-constants';
import { getStoredAdminKey, AdminKeyMissingError, AdminKeyInvalidError } from './subscriberAdminClient';

const extra = Constants.expoConfig?.extra || {};
const SUPABASE_URL = extra.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = extra.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export interface ProClaim { id: string; created_at: string; email: string | null }
export interface ProGrant { id: string; email: string | null; source: string; starts_at: string; expires_at: string | null; confirmed_at: string | null; linked: boolean; note: string | null }
export interface ProOverview { claims: ProClaim[]; active: ProGrant[]; roster_imported_at: string | null }
export interface RosterSync { confirmed: number; churned: number; missing: number; ended_missing: boolean; granted_from_queue: number }

/** Ruling e: warn when the newest roster import is this many days old. */
export const ROSTER_STALE_DAYS = 30;
export function rosterAgeDays(importedAt: string | null, nowMs: number): number | null {
  if (!importedAt) return null;
  const t = Date.parse(importedAt);
  return Number.isFinite(t) ? Math.floor((nowMs - t) / 86_400_000) : null;
}
export const rosterWarning = (days: number | null): string | null =>
  days !== null && days >= ROSTER_STALE_DAYS ? `Roster last imported ${days} days ago. Facebook members keep Pro until you import.` : null;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase configuration missing');
  const adminKey = await getStoredAdminKey();
  if (!adminKey) throw new AdminKeyMissingError();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/pro-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'X-Admin-Key': adminKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (res.status === 401) throw new AdminKeyInvalidError();
  const text = await res.text();
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { parsed = { error: text }; }
  if (!res.ok || parsed?.error) throw new Error(parsed?.error || `pro-admin error ${res.status}`);
  return parsed as T;
}

export const fetchProOverview = () => call<ProOverview>({ action: 'overview' });
export const decideProClaim = (claim_id: string, approve: boolean, roster_email?: string) => call<{ result: string }>({ action: 'decide', claim_id, approve, roster_email: roster_email?.trim() || undefined });
export const grantPro = (email: string, days: number, reason: string) => call<{ expires_at: string }>({ action: 'grant', email, days, reason });
export const revokePro = (entitlement_id: string, reason: string) => call<{ ok: true }>({ action: 'revoke', entitlement_id, reason });
/**
 * Apply the roster to site members (Ledger ruling 2026-12-14, a–d).
 * emails = what the import listed; null = no import (only roster rows marked churned are acted on).
 * endMissing false = look only: members the import does not list are counted, nobody ends.
 */
export const syncProRoster = (emails: string[] | null, endMissing: boolean) => call<RosterSync>({ action: 'roster_sync', emails: emails ?? undefined, end_missing: endMissing });

/** After a roster change that is not a list import (one manual add, a churn mark). Best effort, silent, never throws. */
export function requestProRosterSync(): void {
  void syncProRoster(null, false).catch((e: unknown) => { console.log('[pro] roster sync failed:', e); });
}
