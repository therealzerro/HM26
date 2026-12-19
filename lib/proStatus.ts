/**
 * MKT-108 M3 — what the Account page says about Pro, from the member's own
 * pro_entitlements rows (work order 4.1, 4.5; status lines by source per
 * Ledger's ruling of 2026-12-14). Pure: no network, no clock.
 * The server's is_pro() is the rule; this mirrors it for display only and
 * unlocks nothing.
 *
 * A Facebook entitlement has no end date (expires_at null) until a roster
 * import schedules one. No date is ever shown for Facebook.
 */
export type ProSource = 'crypto' | 'facebook' | 'admin' | 'iap' | 'invite' | 'gift' | 'operator_preview'; // operator_preview: OPS-12, the operator's own account only
export interface EntitlementRow { source: ProSource; starts_at: string; expires_at: string | null; status: 'active' | 'revoked' }
export type ProStatus =
  | { kind: 'free' }
  | { kind: 'pro'; source: ProSource; until: string | null; ending: boolean }
  | { kind: 'ended'; source: ProSource; at: string }
  | { kind: 'revoked' };

export const RENEW_PROMPT_DAYS = 5;
const end = (r: EntitlementRow) => (r.expires_at === null ? Infinity : Date.parse(r.expires_at));

export function proStatus(rows: readonly EntitlementRow[], nowMs: number): ProStatus {
  const ok = rows.filter(r => !Number.isNaN(end(r)));
  if (ok.length === 0) return { kind: 'free' };
  const current = ok.filter(r => r.status === 'active' && end(r) > nowMs).sort((a, b) => end(b) - end(a));
  if (current.length > 0) {
    const top = current[0]; // an open-ended Facebook row outlasts any date
    const e = end(top);
    return { kind: 'pro', source: top.source, until: top.expires_at, ending: top.source !== 'facebook' && e - nowMs <= RENEW_PROMPT_DAYS * 86_400_000 };
  }
  // Nothing current. The newest row says why.
  const newest = [...ok].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))[0];
  if (newest.status === 'revoked') return { kind: 'revoked' };
  const lastEnded = ok.filter(r => r.status === 'active').sort((a, b) => end(b) - end(a))[0];
  return { kind: 'ended', source: lastEnded.source, at: lastEnded.expires_at as string };
}

/** "Dec 31, 2026", on the Eastern calendar like every other date we show. */
export const fmtProDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
