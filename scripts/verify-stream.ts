/**
 * verify-stream.ts — MKT-107: check one draw stream's rows against the
 * lottery's own past-results page, pasted by the operator (Ledger survey
 * rulings 1b, CADENCE).
 *
 *   npm run verify:stream -- --list                      every stream: page to open, last-30-day status
 *   npm run verify:stream -- --stream GA --file <path>   compare (DRY RUN: nothing is written)
 *   npm run verify:stream -- --stream GA --file <path> --apply
 *        marks the rows that AGREE as verified (verified_at = now, source = official_<code>)
 *   npm run verify:stream -- --stream GA --file <path> --fix 2026-12-01:evening
 *        corrects ONE mismatched row from the pasted page and logs the old value in `discrepancy`.
 *        Refused when the change touches a graded match: that goes to Ledger first.
 *
 * THE PASTE: save it under research_local/ (gitignored, never deployed), or
 * pipe it on stdin. It is read, compared and forgotten — never copied, never
 * printed back (unread lines are reported by line number only).
 *
 * Operator-run only (OPS-01). Service role from .env.backtest, like import:results.
 * A draw on the page that we do not hold is REPORTED, never inserted: an import
 * changes engine inputs and is not part of this tool.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { sbPatch } from './backfill/write.js';
import { parsePaste } from '../lib/verify/parsePaste';
import { diffPaste, verifiedThrough, type HistoryRow, type Slot } from '../lib/verify/diffPaste';
import { STREAM_SOURCES, officialSource, sourceFor } from '../lib/verify/streamSources';

loadEnv({ path: '.env.backtest' });
const URL_ = process.env.SUPABASE_URL?.replace(/\/$/, '');
const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !SVC) { console.error('Missing .env.backtest credentials.'); process.exit(1); }

const args = process.argv.slice(2);
const flag = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const has = (k: string) => args.includes(k);

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1${path}`, { headers: { apikey: SVC!, Authorization: `Bearer ${SVC}` } });
  if (!res.ok) throw new Error(`GET ${path.split('?')[0]} → ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}
const SELECT = 'id,date_et,session,result_digits,source,verified_at,discrepancy';
async function history(code: string, from: string, to: string): Promise<HistoryRow[]> {
  const out: HistoryRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await get<HistoryRow[]>(`/histories?select=${SELECT}&jurisdiction=eq.${encodeURIComponent(code)}&date_et=gte.${from}&date_et=lte.${to}&order=date_et.asc,session.asc,id.asc&limit=1000&offset=${offset}`);
    out.push(...page);
    if (page.length < 1000) return out;
  }
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const setOf = (d: string) => `{${d.split('').sort().join(',')}}`;

async function list() {
  console.log('Opening order (Ledger): NY (automated), GA, FL, TX, OH, NJ, PA, NC, MI, IL, VA, SC, TN, then the rest.\n');
  for (const s of STREAM_SOURCES) {
    const rows = await history(s.code, daysAgo(75), daysAgo(0));
    const last30 = rows.filter(r => r.date_et >= daysAgo(30));
    const v = last30.filter(r => r.verified_at).length;
    const through = verifiedThrough(rows);
    console.log(`${s.code.padEnd(9)} ${s.name}`);
    console.log(`          last 30 days: ${v} of ${last30.length} rows verified · ${through ? `verified through ${through} (page can open)` : 'not open'}`);
    console.log(`          open: ${s.url}${s.blocked ? '   [refused our survey request: your own browser only]' : ''}${s.automated ? '   [open data: automated import allowed]' : ''}`);
    if (s.note) console.log(`          note: ${s.note}`);
  }
}

const show = (s: Slot) => `${s.date} ${s.session.padEnd(7)} ours ${s.ours.join('/') || '—'}  page ${s.theirs.join('/') || '—'}`;

(async () => {
  if (has('--list')) return list();
  const code = flag('--stream');
  const src = code ? sourceFor(code) : undefined;
  if (!src) { console.error(`--stream <code> is required. Codes: ${STREAM_SOURCES.map(s => s.code).join(' ')}`); process.exit(1); }
  const file = flag('--file');
  const text = file ? readFileSync(resolve(file), 'utf8') : readFileSync(0, 'utf8');
  if (file && !/(^|\/)research_local\//.test(resolve(file).replace(process.cwd() + '/', ''))) {
    console.log('NOTE: keep pasted pages under research_local/ (gitignored). This file is outside it — do not commit it.');
  }
  const parsed = parsePaste(text);
  if (!parsed.dateRange) { console.error('No dated results could be read from that text. Nothing compared.'); process.exit(1); }
  const [from, to] = parsed.dateRange;
  const rows = await history(src.code, from, to);
  const d = diffPaste(parsed.rows, rows);

  console.log(`${src.name} (${src.code}) · page read: ${parsed.rows.length} draws, ${from} → ${to} · rows we hold in that range: ${rows.length}`);
  if (parsed.unreadLines.length) console.log(`lines with numbers that could not be read (by line number): ${parsed.unreadLines.slice(0, 40).join(', ')}${parsed.unreadLines.length > 40 ? ' …' : ''}`);
  if (parsed.rows.some(r => r.assumed)) console.log('NOTE: some lines had two draws and no draw names; read as midday then evening.');
  console.log(`\nagree: ${d.counts.match} slots · MISMATCH: ${d.counts.mismatch} · same day, other session: ${d.counts.session_differs} · on the page, not on our record: ${d.counts.not_on_our_record} · ours, not in the paste: ${d.counts.not_in_paste}`);
  const section = (title: string, st: Slot['status']) => { const l = d.slots.filter(s => s.status === st); if (l.length) { console.log(`\n${title}`); l.forEach(s => console.log('  ' + show(s))); } };
  section('MISMATCH — our row differs from the page (not changed; use --fix <date>:<session> for one row, after checking the page again):', 'mismatch');
  section('SAME DAY, OTHER SESSION — the digits agree for the day but sit under a different draw (not verified):', 'session_differs');
  section('ON THE PAGE, NOT ON OUR RECORD — reported only, never imported here:', 'not_on_our_record');
  section('OURS, NOT IN THE PASTE — not verified (paste may not cover these draws):', 'not_in_paste');

  const fix = flag('--fix');
  if (fix) {
    const [date, session] = fix.split(':');
    const slot = d.slots.find(s => s.date === date && s.session === session && s.status === 'mismatch');
    if (!slot) { console.error(`\n--fix: no mismatch at ${fix}.`); process.exit(1); }
    if (slot.ours.length !== 1 || slot.theirs.length !== 1) { console.error('\n--fix handles one row against one result. This slot has several; correct it by hand and report it.'); process.exit(1); }
    const [oldD, newD] = [slot.ours[0], slot.theirs[0]];
    // A correction that touches a graded match is Ledger's call (R2).
    const picks = await get<{ scope: string; rank: number; posted_order: string; combo_set: string }[]>(`/adaptive_tracking?select=scope,rank,posted_order,combo_set&slate_date=eq.${date}&scope=in.(allday,${session})&limit=200`);
    const touched = picks.filter(p => p.combo_set === setOf(oldD) || p.combo_set === setOf(newD));
    if (touched.length) {
      console.error(`\nREFUSED — REPORT TO LEDGER FIRST: this correction touches a graded signal (${[...new Set(touched.map(p => `${p.scope} ${p.posted_order}`))].join(', ')}) on ${date}. Our row ${oldD}, page ${newD}. No row and no grade was changed.`);
      process.exit(2);
    }
    await sbPatch(`/histories?id=eq.${slot.ids[0]}`, {
      result_digits: newD, comboset_sorted: setOf(newD),
      discrepancy: `was ${oldD}; ${src.name} lottery page shows ${newD} (corrected ${new Date().toISOString().slice(0, 10)})`,
      verified_at: new Date().toISOString(), source: officialSource(src.code),
    });
    console.log(`\nCORRECTED ${date} ${session}: ${oldD} → ${newD}. Old value kept in \`discrepancy\`. Log the count in MASTER_AUDIT; the next Daily Workflow rebuilds the datasets.`);
    return;
  }

  console.log(`\nrows that agree and are not yet verified: ${d.verifyIds.length}`);
  if (!has('--apply')) { console.log('DRY RUN — nothing written. Re-run with --apply to mark the agreeing rows verified.'); return; }
  const now = new Date().toISOString();
  for (let i = 0; i < d.verifyIds.length; i += 100) {
    await sbPatch(`/histories?id=in.(${d.verifyIds.slice(i, i + 100).join(',')})`, { verified_at: now, source: officialSource(src.code) });
  }
  const after = await history(src.code, daysAgo(75), daysAgo(0));
  const through = verifiedThrough(after);
  console.log(`verified ${d.verifyIds.length} rows (source = ${officialSource(src.code)}). ${through ? `Verified through ${through}: the ${src.name} page can open.` : 'Not yet a full 30 days: the page stays closed.'}`);
})().catch(e => { console.error('verify-stream failed:', String(e?.message ?? e)); process.exit(1); });
