/** OPS-15 D1: the console import preview. Same parser and typo guard as the app; preview only. SQL: import_preview_local_check.sql (10). */
import fs from 'fs';
import path from 'path';
import { previewImport, rowKey, rowsHash } from '@/lib/importPreview';
import { parseRawLedgerData } from '@/lib/parseLedger';

const T = '\t';
const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const paste = [
  'Florida', `Pick 3 Midday${T}Tue, Apr 14, 2026${T}5-1-2`, `Pick 3 Evening${T}Tue, Apr 14, 2026${T}6-5-6`,
  'Georgia', `Cash 3 Midday${T}Tue, Apr 14, 2026${T}4-5-6`,
  'Texas', `Pick 3 Morning${T}Tue, Apr 14, 2026${T}1-1-2`, `Pick 3 Day${T}Tue, Apr 14, 2026${T}6-3-2`, `Pick 3 Day${T}Mon, Apr 13, 2026${T}9-9-1`,
  'Maryland', `Pick 3 Midday${T}Tue, Apr 14, 2026${T}1-1-1`,
  'Nowhere', `Pick 3 Midday${T}Tue, Apr 14, 2026${T}2-2-2`,
].join('\n');
const draw = { date: '2026-04-14', session: 'midday' as const };

describe('import preview', () => {
  it('keeps exactly the parser rows of the chosen draw; the rest is said, never silently lost', () => {
    const p = previewImport(paste, draw, [], true, '2026-12-17');
    const parsed = parseRawLedgerData(paste);
    expect(p.keep.map(rowKey).sort()).toEqual(parsed.rows.filter(r => r.date_et === draw.date && r.session === 'midday').map(rowKey).sort());
    expect(p.byState.map(s => [s.state, s.rows])).toEqual([['FL', 1], ['GA', 1], ['TX', 2]]);
    expect(p.otherDraw).toEqual([{ date: '2026-04-13', session: 'midday', rows: 1 }, { date: '2026-04-14', session: 'evening', rows: 1 }]);
    expect(p.dropped).toEqual(parsed.skipped);
    expect(p.pageOnly).toEqual([{ state: 'MD', rows: 1 }]);
    expect(p.keep.some(r => r.jurisdiction === 'MD')).toBe(false);
  });
  it('a row already stored is a repeat, not new; states with a draw and no row are listed', () => {
    const p = previewImport(paste, draw, [{ jurisdiction: 'GA', date_et: draw.date, session: 'midday', result_digits: '456' }], true, '2026-12-17');
    expect([p.newRows, p.repeatRows]).toEqual([3, 1]);
    expect(p.missing).toContain('NY');
    expect(p.missing).not.toContain('FL');
  });
  it('the typo guard holds what it would hold in the app; guard off holds nothing', () => {
    // Florida has one Midday draw and a different number is already stored for it: the guard holds the new one
    const bad = ['Florida', `Pick 3 Midday${T}Tue, Apr 14, 2026${T}5-1-2`].join('\n');
    const stored = [{ jurisdiction: 'FL', date_et: draw.date, session: 'midday' as const, result_digits: '777' }];
    const on = previewImport(bad, draw, stored, true, '2026-12-17');
    expect([on.held.length, on.keep.length]).toEqual([1, 0]);
    const off = previewImport(bad, draw, stored, false, '2026-12-17');
    // IMPORT-INC-1: with the typo guard off a conflict is still held, never kept to write.
    expect([off.held.length, off.keep.length, off.guardOn]).toEqual([1, 0, false]);
    const future = previewImport(paste, draw, [], true, '2026-04-01');
    expect(future.held.every(h => h.reason === 'future-date')).toBe(true);
  });
  it('the hash is order-free and changes with any row', async () => {
    const p = previewImport(paste, draw, [], true, '2026-12-17');
    expect(await rowsHash([...p.keep].reverse())).toBe(await rowsHash(p.keep));
    expect(await rowsHash(p.keep.slice(1))).not.toBe(await rowsHash(p.keep));
  });
});

describe('import preview: no write, no board', () => {
  const app = read('console/app.ts');
  const tab = app.slice(app.indexOf('async function importTab'), app.indexOf('/** OPS-15 C. One card per switch'));
  it('the IMPORT tab reads with the date; it writes only through importWrite and resultCorrect (D2/D3, behind the switch); no generate control', () => {
    expect(tab).toContain('api.importStored(date.i.value)');
    expect([...tab.matchAll(/api\.(\w+)\(/g)].map(m => m[1]).sort()).toEqual(['freshCode', 'importMore', 'importPreviewLog', 'importStored', 'importWrite', 'listMailRun', 'resultCorrect', 'resultFind']);   // listMailRun (MAIL-2) writes no result: it asks the list-mail function to run, after a write
    // CONSOLE-2 part B: the log of a preview gets the parsed rows and counts, never the paste.
    expect(tab.slice(tab.indexOf('api.importPreviewLog('), tab.indexOf('.then(readMore)'))).not.toContain('text.value');
    expect(tab).not.toMatch(/generate|compute|regen|slate/i);
    // DAILY-WORKFLOW-1 put a card that does make today's boards above the import, on the operator's order; the import itself still never does.
    expect(read('console/copy.ts')).toContain('The import never makes or changes a board.');
  });
  it('the database read writes nothing; the proof command reads only and prints no row', () => {
    const sql = read('supabase/migrations/2026_12_17_ops15d1_import_preview.sql').replace(/--.*$/gm, '');
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/);
    const proof = read('scripts/imports/preview-proof.ts');
    expect(proof).not.toMatch(/sbPost|sbPatch|method:\s*'(POST|PATCH|DELETE)'/);
    expect(proof).not.toMatch(/console\.log\([^)]*\bkeep\b/);
  });
});
