/**
 * OPS-13 — sample data for building the console before anything is deployed. Invented accounts on example.com only.
 * It keeps the same rules the database functions keep (a reason of 3 characters or more; days 1 to 366), so the
 * screens can be exercised. It is compiled into the SAMPLE build only (console/build.ts --sample).
 */
import { Refused, type ActiveRow, type Claim, type ConsoleApi, type HistoryRow } from './types';

const day = 86_400_000;
const iso = (offsetDays: number, now: number) => new Date(now + offsetDays * day).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const member = (n: number) => ({ email: `member${n}@example.com`, account: (0xA1000000 + n * 7919).toString(16).toUpperCase().slice(0, 8) });

export function sampleApi(now: number = Date.now()): ConsoleApi & { log: { action: string; target: string; reason: string }[] } {
  const claims: Claim[] = [3, 8].map((n, i) => ({ id: id(100 + n), created_at: iso(-1 - i, now), ...member(n) }));
  const rows: (HistoryRow & { user: number })[] = [
    { user: 1, id: id(1), source: 'facebook', status: 'active', starts_at: iso(-40, now), expires_at: null, created_at: iso(-40, now), created_by: 'roster', note: null },
    { user: 2, id: id(2), source: 'facebook', status: 'active', starts_at: iso(-12, now), expires_at: null, created_at: iso(-12, now), created_by: 'roster', note: null },
    { user: 4, id: id(3), source: 'admin', status: 'active', starts_at: iso(-3, now), expires_at: iso(27, now), created_at: iso(-3, now), created_by: 'console:SAMPLE00', note: 'support: missed week' },
    { user: 4, id: id(4), source: 'admin', status: 'revoked', starts_at: iso(-60, now), expires_at: iso(-30, now), created_at: iso(-60, now), created_by: 'console:SAMPLE00', note: 'trial | revoked by console:SAMPLE00: asked to stop' },
    { user: 5, id: id(5), source: 'pass', status: 'active', starts_at: iso(-10, now), expires_at: iso(20, now), created_at: iso(-10, now), created_by: 'order', note: null },
  ];
  const log: { action: string; target: string; reason: string }[] = [];
  const live = (r: HistoryRow) => r.status === 'active' && (r.expires_at === null || Date.parse(r.expires_at) > now);
  const need = (reason: string) => { if (reason.trim().length < 3) throw new Refused('A reason is required.', 422); };
  const find = (q: string) => [1, 2, 3, 4, 5, 8].find(n => { const m = member(n); return m.email === q.trim().toLowerCase() || m.account === q.trim().toUpperCase(); });
  let next = 50;
  return {
    log,
    whoami: async () => ({ operator: true, account: 'SAMPLE00' }),
    overview: async () => {
      const active: ActiveRow[] = rows.filter(live).map(r => ({ id: r.id, ...member(r.user), source: r.source, starts_at: r.starts_at, expires_at: r.expires_at, linked: r.source === 'facebook', note: r.note }));
      const by_source: Record<string, number> = {};
      for (const a of active) by_source[a.source] = (by_source[a.source] ?? 0) + 1;
      return { claims: [...claims], active, by_source, left_out: 1 };
    },
    history: async q => {
      const n = find(q);
      if (n === undefined) return { found: false };
      const mine = rows.filter(r => r.user === n).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { found: true, ...member(n), internal: false, pro_now: mine.some(live), rows: mine.map(({ user: _u, ...r }) => r) };
    },
    decide: async (claim, approve, reason) => {
      need(reason);
      const i = claims.findIndex(c => c.id === claim);
      if (i < 0) throw new Refused('That claim is not open.', 422);
      const [c] = claims.splice(i, 1);
      const n = [3, 8].find(x => member(x).account === c.account)!;
      if (approve) rows.push({ user: n, id: id(next++), source: 'facebook', status: 'active', starts_at: iso(0, now), expires_at: null, created_at: iso(0, now), created_by: 'console:SAMPLE00', note: 'claim approved by hand' });
      log.push({ action: approve ? 'claim_approved' : 'claim_rejected', target: claim, reason: reason.trim() });
      return approve ? 'granted' : 'declined';
    },
    grant: async (account, days, reason) => {
      const n = find(account);
      if (n === undefined) throw new Refused('No single account matches that email or account id.', 422);
      need(reason);
      if (!Number.isInteger(days) || days < 1 || days > 366) throw new Refused('Days must be 1 to 366.', 422);
      rows.push({ user: n, id: id(next++), source: 'admin', status: 'active', starts_at: iso(0, now), expires_at: iso(days, now), created_at: iso(0, now), created_by: 'console:SAMPLE00', note: reason.trim() });
      log.push({ action: 'pro_granted', target: member(n).account, reason: reason.trim() });
      return iso(days, now);
    },
    end: async (entitlement, reason) => {
      need(reason);
      const r = rows.find(x => x.id === entitlement && x.status === 'active');
      if (!r) throw new Refused('That Pro grant is not active.', 422);
      r.status = 'revoked';
      log.push({ action: 'pro_ended', target: entitlement, reason: reason.trim() });
      return null;
    },
  };
}
