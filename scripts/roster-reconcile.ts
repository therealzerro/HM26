/**
 * roster-reconcile — MKT-99 (PRO_GROWTH E6).
 *
 *   npm run roster:reconcile -- <export file>            dry run (default)
 *   npm run roster:reconcile -- <export file> --apply    write it
 *   npm run roster:reconcile -- --pricing                price schedule only, no export
 *
 * Reads a Meta subscriber export (official CSV, email list, or the Subscribers
 * name list — lib/subscriberEmailParser), diffs it against pro_subscribers and
 * prints the plan with MASKED identities only (F4). --apply upserts the export
 * rows and marks active members absent from it churned. It refuses to churn
 * more than 40% of the active roster without --force (a truncated paste must
 * not empty the roster).
 *
 * Keep export files in research_local/ (gitignored) — never in the repo.
 * Service-role key from .env.backtest / the environment; nothing here posts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PRO_PRICE_DISPLAY } from '../constants/proOffer';
import { META_ACTIVE_KEY, expectedGrossForMonth, grossSummary, grossWithHeadcount, headcountLine, parseMetaActive, priceSchedule, type MetaActive, type PricedSubscriber } from '../lib/proPricing';
import { MAX_CHURN_SHARE, maskIdentity, planReconcile, type RosterRow } from '../lib/rosterReconcile';
import { parseSubscriberEmailExport } from '../lib/subscriberEmailParser';
import { placeholderEmailForName } from '../lib/subscriberNameLink';

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const file = args.find(a => !a.startsWith('--'));

function env(k: string): string {
  if (process.env[k]) return process.env[k] as string;
  for (const f of ['.env.backtest', '.env']) {
    if (!existsSync(f)) continue;
    const m = new RegExp(`^${k}=(.*)$`, 'm').exec(readFileSync(f, 'utf8'));
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}
const URL_ = env('SUPABASE_URL') || env('EXPO_PUBLIC_SUPABASE_URL');
const KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function get<T>(path: string): Promise<T> {
  const r = await fetch(URL_ + path, { headers: H });
  if (!r.ok) throw new Error(`GET ${path.split('?')[0]} → HTTP ${r.status}`);
  return r.json() as Promise<T>;
}
async function send(method: 'POST' | 'PATCH', path: string, body: unknown, prefer: string): Promise<void> {
  const r = await fetch(URL_ + path, { method, headers: { ...H, Prefer: prefer }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path.split('?')[0]} → HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
}
const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

type FullRow = RosterRow & PricedSubscriber;

let META: MetaActive | null = null;

function printPricing(roster: FullRow[]) {
  const today = todayET();
  const g = grossSummary(roster, today);
  const h = grossWithHeadcount(roster, META, today);
  console.log(`\nPRICING (${today}) — ${headcountLine(h)}${h.metaAsOf ? ` (Meta as of ${h.metaAsOf})` : ''}`);
  if (h.estimate) console.log(`  ESTIMATED gross, all ${h.metaActive}   $${h.grossToday.toFixed(2)}   (${h.unknown > 0 ? `${h.unknown} not on the roster assumed at` : `trimmed by ${h.excess} roster rows Meta no longer counts, at`} $${h.unknownPrice.toFixed(2)}) · expected $${h.grossAtFullSwitch.toFixed(2)} once all switch`);
  console.log('  roster members only:');
  console.log(`  gross at today's prices   $${g.grossToday.toFixed(2)}   (${g.onNewPrice} at ${PRO_PRICE_DISPLAY}, ${g.onOldPrice} still on their old price)`);
  if (g.mixed) console.log(`  gross once all switch     $${g.grossAtFullSwitch.toFixed(2)}   (EXPECTED — last switch ${g.lastSwitchDate}, if nobody leaves; switch at renewal not yet confirmed in Meta payouts)`);
  const month = today.slice(0, 7);
  const b = expectedGrossForMonth(roster, month);
  console.log(`  list billings in ${month}   $${b.gross.toFixed(2)}   (${b.renewals} billings; net = Meta earnings, not computed here)`);
  const bySwitch = new Map<string, number>();
  for (const r of roster) {
    if (r.status !== 'active') continue;
    const s = priceSchedule(r);
    if (s.prior !== null && today < s.effective) bySwitch.set(s.effective, (bySwitch.get(s.effective) ?? 0) + 1);
  }
  const upcoming = [...bySwitch.entries()].sort((a, b2) => (a[0] < b2[0] ? -1 : 1));
  if (upcoming.length) console.log('  expected switches ahead: ' + upcoming.map(([d, n]) => `${d.slice(5)}×${n}`).join('  '));
}

/** Full roster rows to a gitignored file (holds member emails — never commit, never paste). */
function saveBefore(rows: FullRow[], tag: string): string {
  const dir = 'research_local/roster_changes';
  mkdirSync(dir, { recursive: true });
  const f = `${dir}/roster_before_${tag}_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(f, JSON.stringify(rows, null, 1));
  return f;
}

(async () => {
  if (!URL_ || !KEY) { console.error('No Supabase URL / service-role key (.env.backtest).'); process.exit(2); }
  const roster = await get<FullRow[]>('/rest/v1/pro_subscribers?select=*&order=date_subscribed.asc&limit=2000');

  META = parseMetaActive((await get<{ value: unknown }[]>(`/rest/v1/app_config?key=eq.${META_ACTIVE_KEY}&select=value`))[0]?.value);

  // --meta-active <n> --as-of <YYYY-MM-DD>: record Meta's own active count (the headcount).
  if (flag('--meta-active')) {
    const n = Number(args[args.indexOf('--meta-active') + 1]);
    const asOf = flag('--as-of') ? args[args.indexOf('--as-of') + 1] : todayET();
    const meta = parseMetaActive({ count: n, as_of: asOf });
    if (!meta) { console.error('Usage: npm run roster:reconcile -- --meta-active <whole number> [--as-of YYYY-MM-DD]'); process.exit(2); }
    await send('POST', '/rest/v1/app_config?on_conflict=key', { key: META_ACTIVE_KEY, value: JSON.stringify(meta) }, 'resolution=merge-duplicates,return=minimal');
    META = meta;
    console.log(`Meta active recorded: ${meta.count} as of ${meta.as_of}.`);
    printPricing(roster);
    return;
  }
  if (flag('--pricing') && !file) { printPricing(roster); return; }

  // --restore <before file>: put every row in the file back to how it was saved.
  // Dry by default; rows added after the file was saved are listed and left alone.
  if (flag('--restore')) {
    if (!file || !existsSync(file)) { console.error('Usage: npm run roster:reconcile -- --restore <roster_before file> [--apply]'); process.exit(2); }
    const before = JSON.parse(readFileSync(file, 'utf8')) as FullRow[];
    const now = new Map(roster.map(r => [r.id, r]));
    const FIELDS = ['status', 'date_subscribed', 'date_churned', 'facebook_name', 'monthly_price_usd', 'status_changed_at'] as const;
    const diffs = before.flatMap((b) => {
      const cur = now.get(b.id) as Record<string, unknown> | undefined;
      if (!cur) return [];
      const changed = FIELDS.filter(f => String((b as unknown as Record<string, unknown>)[f] ?? '') !== String(cur[f] ?? ''));
      return changed.length ? [{ b, changed }] : [];
    });
    const beforeIds = new Set(before.map(b => b.id));
    const added = roster.filter(r => !beforeIds.has(r.id));
    console.log(`RESTORE from ${file}: ${before.length} saved rows · ${diffs.length} differ now · ${added.length} rows added since (left alone)`);
    for (const d of diffs) console.log(`    ~ ${maskIdentity(d.b.email)}  ${d.changed.join(', ')}`);
    for (const a of added) console.log(`    + ${maskIdentity(a.email)}  (not in the saved file)`);
    if (!flag('--apply')) { console.log('\nDRY RUN — nothing written. Add --apply to restore.'); return; }
    saveBefore(roster, 'pre_restore');
    for (const d of diffs) {
      const body: Record<string, unknown> = {};
      for (const f of d.changed) body[f] = (d.b as unknown as Record<string, unknown>)[f] ?? null;
      await send('PATCH', `/rest/v1/pro_subscribers?id=eq.${d.b.id}`, body, 'return=minimal');
    }
    console.log(`\nRESTORED ${diffs.length} rows.`);
    return;
  }
  if (!file || !existsSync(file)) { console.error('Usage: npm run roster:reconcile -- <export file> [--apply] [--force]   |   --pricing'); process.exit(2); }

  const parsed = parseSubscriberEmailExport(readFileSync(file, 'utf8'));
  if (parsed.errors.length) { console.error('Export not readable: ' + parsed.errors.join('; ')); process.exit(2); }
  const plan = planReconcile(parsed.subscribers, roster);

  console.log(`EXPORT  ${parsed.subscribers.length} rows (format: ${parsed.format})${parsed.warnings.length ? ` · ${parsed.warnings.length} skipped lines` : ''}`);
  console.log(`ROSTER  ${roster.length} rows, ${plan.activeBefore} active`);
  console.log(`\n  matched, already active   ${plan.matched.length}${plan.matched.filter(m => m.changes.length).length ? `  (${plan.matched.filter(m => m.changes.length).length} with a corrected date or name)` : ''}`);
  console.log(`  new                       ${plan.create.length}`);
  console.log(`  back from churned         ${plan.reactivate.length}`);
  console.log(`  active, NOT in the export ${plan.churn.length}  (${(plan.churnShare * 100).toFixed(0)}% of active)`);
  if (plan.ambiguous.length) console.log(`  ambiguous name rows       ${plan.ambiguous.length}  (two roster rows share the name — link by hand in Admin)`);
  console.log(`\n  active after              ${plan.activeAfter}`);
  for (const m of plan.matched.filter(x => x.changes.length)) console.log(`    ~ ${maskIdentity(m.row.email)}  ${m.changes.join(', ')}`);
  for (const c of plan.create) console.log(`    + ${c.email ? maskIdentity(c.email) : '(name-only row)'}  ${c.date_subscribed}`);
  for (const r of plan.reactivate) console.log(`    ↺ ${maskIdentity(r.row.email)}  ${r.incoming.date_subscribed}`);
  for (const r of plan.churn) console.log(`    − ${maskIdentity(r.email)}  subscribed ${r.date_subscribed}`);

  if (!flag('--apply')) {
    console.log('\nDRY RUN — nothing written. Add --apply to write it. Rows not on the list stay active unless --churn-absent is given.');
    printPricing(roster);
    return;
  }
  // Ledger 12/12: absence from the list is not a cancellation (the list omits
  // members who did not share an email). Nobody is churned unless asked for.
  const CHURN = flag('--churn-absent');
  if (!CHURN && plan.churn.length) console.log(`\n${plan.churn.length} active rows are not on the list — LEFT ACTIVE (add --churn-absent only for members known to have cancelled).`);
  if (CHURN && plan.churnShare > MAX_CHURN_SHARE && !flag('--force')) {
    console.error(`\nREFUSED: this would churn ${(plan.churnShare * 100).toFixed(0)}% of the active roster (limit ${MAX_CHURN_SHARE * 100}%). Is the export complete? Re-run with --force only if it is.`);
    process.exit(1);
  }

  const today = todayET();
  const stamp = new Date().toISOString();
  // Reversible: the whole roster as it stands, saved before the first write.
  const saved = saveBefore(roster, 'reconcile');
  console.log(`\nBefore-state saved: ${saved}  (undo: npm run roster:reconcile -- --restore ${saved} --apply)`);
  // One key set per bulk upsert (PostgREST) — every row carries the same four columns.
  const nameOf = new Map(roster.map(r => [r.id, r.facebook_name]));
  const upserts = [
    ...plan.matched.map(m => ({ email: m.row.email, date_subscribed: m.incoming.date_subscribed, status: 'active', facebook_name: m.incoming.facebook_name ?? nameOf.get(m.row.id) ?? null })),
    ...plan.reactivate.map(r => ({ email: r.row.email, date_subscribed: r.incoming.date_subscribed, status: 'active', facebook_name: r.incoming.facebook_name ?? nameOf.get(r.row.id) ?? null })),
    ...plan.create.map(c => ({ email: (c.email ?? placeholderEmailForName(c.facebook_name as string)).toLowerCase(), date_subscribed: c.date_subscribed, status: 'active', facebook_name: c.facebook_name ?? null })),
  ];
  if (upserts.length) await send('POST', '/rest/v1/pro_subscribers?on_conflict=email', upserts, 'resolution=merge-duplicates,return=minimal');
  // A member who is paying again has no churn date.
  for (const r of plan.reactivate) await send('PATCH', `/rest/v1/pro_subscribers?id=eq.${r.row.id}`, { date_churned: null, status_changed_at: stamp }, 'return=minimal');
  let churned = 0;
  for (const r of CHURN ? plan.churn : []) { await send('PATCH', `/rest/v1/pro_subscribers?id=eq.${r.id}`, { status: 'churned', date_churned: today, status_changed_at: stamp }, 'return=minimal'); churned++; }
  await send('POST', '/rest/v1/subscriber_import_history', [{
    import_type: 'subscriber_emails', source_filename: `roster_reconcile_${today}`, import_date: today,
    records_processed: parsed.subscribers.length, records_created: plan.create.length,
    records_updated: plan.matched.length + plan.reactivate.length + churned, records_skipped: plan.ambiguous.length,
    warnings: parsed.warnings.length ? [`${parsed.warnings.length} skipped lines`] : [], errors: [],
  }], 'return=minimal');

  const after = await get<FullRow[]>('/rest/v1/pro_subscribers?select=*&limit=2000');
  const activeNow = after.filter(r => r.status === 'active').length;
  console.log(`\nAPPLIED — ${upserts.length} upserted, ${churned} marked churned. Active now: ${activeNow} (expected ${plan.activeAfter + (CHURN ? 0 : plan.churn.length)}).`);
  if (activeNow !== plan.activeAfter + (CHURN ? 0 : plan.churn.length)) { console.error('Active count does not match the plan — check the roster in Admin.'); process.exitCode = 1; }
  printPricing(after);
})().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
