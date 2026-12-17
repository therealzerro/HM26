/**
 * OPS-15 D1 proof: the console's import preview against what the app's import wrote, row for row. READ ONLY.
 *   npm run import:proof -- <paste file> --date=YYYY-MM-DD --session=midday|evening
 * Reads `histories` for that date and part of the day (the same service-key read `import:results` does for its guard),
 * runs lib/importPreview over the paste, and prints COUNTS AND A HASH ONLY, never a row. MATCH = the same rows, game included.
 * Writes nothing to the database. With --record, appends the counts and hashes to docs/ops15d/proof.json.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { previewImport, rowKey, rowsHash } from '../../lib/importPreview';
import { sbGet } from '../backfill/write.js';
import { todayET } from '../../lib/heldResults';

const arg = (k: string) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const file = process.argv.slice(2).find(a => !a.startsWith('--'));
const date = arg('date'), session = arg('session');
if (!file || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (session !== 'midday' && session !== 'evening')) {
  console.error('Usage: npm run import:proof -- <paste file> --date=YYYY-MM-DD --session=midday|evening [--record]'); process.exit(1);
}
void (async () => {
  type Row = { jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string };
  const stored: Row[] = [];
  for (let off = 0; ; off += 1000) {
    const page = await sbGet<Row[]>(`histories?date_et=eq.${date}&jurisdiction=not.is.null&select=jurisdiction,game,date_et,session,result_digits&order=id&limit=1000&offset=${off}`);
    stored.push(...page); if (page.length < 1000) break;
  }
  const p = previewImport(readFileSync(file, 'utf8'), { date, session }, stored, true, todayET());
  const wrote = stored.filter(r => r.session === session);
  const a = new Set(p.keep.map(rowKey)), b = new Set(wrote.map(rowKey));
  const onlyPreview = [...a].filter(k => !b.has(k)).length, onlyStored = [...b].filter(k => !a.has(k)).length;
  const out = { date, session, preview_rows: p.keep.length, stored_rows: wrote.length, only_in_preview: onlyPreview, only_in_stored: onlyStored,
                held: p.held.length, dropped: p.dropped.length, page_only: p.pageOnly.reduce((n, x) => n + x.rows, 0),
                preview_hash: await rowsHash(p.keep), stored_hash: await rowsHash(wrote), match: onlyPreview === 0 && onlyStored === 0 && p.keep.length === wrote.length };
  console.log(JSON.stringify(out, null, 2));
  console.log(out.match ? 'MATCH' : 'DIFF');
  if (process.argv.includes('--record')) {
    const dir = join(__dirname, '..', '..', 'docs', 'ops15d'); if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const f = join(dir, 'proof.jsonl'); if (!existsSync(f)) writeFileSync(f, '');
    appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...out }) + '\n');
  }
  if (!out.match) process.exitCode = 1;
})().catch(e => { console.error((e as Error).message); process.exit(1); });
