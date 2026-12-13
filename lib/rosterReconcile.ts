/**
 * rosterReconcile — MKT-99 (PRO_GROWTH E6): diff a Meta subscriber export
 * against the roster. Pure planning; the CLI (scripts/roster-reconcile.ts)
 * prints the plan and, with --apply, writes it.
 *
 * Meta's subscriber list is the truth for who is paying (Ledger ruling
 * 10/15). An export row that carries an email is matched on the email; a
 * name-only row is matched on the display name. Anyone active on the roster
 * and absent from the export is a churn candidate.
 */
import type { ParsedSubscriber } from './subscriberEmailParser';

export interface RosterRow {
  id: string;
  email: string;
  facebook_name: string | null;
  date_subscribed: string;
  status: string;
}

export interface ReconcilePlan {
  /** In the export, not on the roster. */
  create: ParsedSubscriber[];
  /** On the roster and active; `changes` lists what the export corrects. */
  matched: { row: RosterRow; incoming: ParsedSubscriber; changes: string[] }[];
  /** On the roster but not active — the export says they are paying again. */
  reactivate: { row: RosterRow; incoming: ParsedSubscriber }[];
  /** Active on the roster, absent from the export. */
  churn: RosterRow[];
  /** Export rows that could not be placed (name-only row matching two roster rows). */
  ambiguous: ParsedSubscriber[];
  activeBefore: number;
  activeAfter: number;
  /** churn ÷ activeBefore. */
  churnShare: number;
}

export const MAX_CHURN_SHARE = 0.4;

const nameKey = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export function planReconcile(parsed: ParsedSubscriber[], roster: RosterRow[]): ReconcilePlan {
  const byEmail = new Map(roster.map(r => [r.email.toLowerCase(), r]));
  const byName = new Map<string, RosterRow[]>();
  for (const r of roster) {
    const k = nameKey(r.facebook_name);
    if (!k) continue;
    byName.set(k, [...(byName.get(k) ?? []), r]);
  }
  const plan: ReconcilePlan = { create: [], matched: [], reactivate: [], churn: [], ambiguous: [], activeBefore: 0, activeAfter: 0, churnShare: 0 };
  const claimed = new Set<string>();

  for (const p of parsed) {
    let row: RosterRow | undefined;
    if (p.email) row = byEmail.get(p.email.toLowerCase());
    else if (p.facebook_name) {
      const hits = (byName.get(nameKey(p.facebook_name)) ?? []).filter(r => !claimed.has(r.id));
      if (hits.length > 1) { plan.ambiguous.push(p); continue; }
      row = hits[0];
    }
    if (!row) { plan.create.push(p); continue; }
    claimed.add(row.id);
    if (row.status !== 'active') { plan.reactivate.push({ row, incoming: p }); continue; }
    const changes: string[] = [];
    if (row.date_subscribed !== p.date_subscribed) changes.push(`date ${row.date_subscribed} → ${p.date_subscribed}`);
    if (p.facebook_name && nameKey(row.facebook_name) !== nameKey(p.facebook_name)) changes.push(row.facebook_name ? 'name updated' : 'name added');
    plan.matched.push({ row, incoming: p, changes });
  }

  const active = roster.filter(r => r.status === 'active');
  plan.churn = active.filter(r => !claimed.has(r.id));
  plan.activeBefore = active.length;
  plan.activeAfter = plan.matched.length + plan.reactivate.length + plan.create.length;
  plan.churnShare = active.length ? plan.churn.length / active.length : 0;
  return plan;
}

/** `ab•••@domain` — the only form an identity takes in CLI output (F4). */
export function maskIdentity(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '•••';
  return `${local.slice(0, 2)}•••@${domain}`;
}
