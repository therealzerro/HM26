/**
 * ORDER IMPORT-INC-1 (Ledger 12/16 11:18 PM): partial results imports, in increments, safe to repeat.
 * The order's two tests, on the shared core every import uses (guardImport / guardResults / keyOnly + importIncrement):
 *   the same paste three times changes nothing after the first; a conflicting paste writes nothing.
 * Then each of the three paths is held to the same rules in its source (the console's SQL: supabase/tests/import_inc_local_check.sql).
 */
import fs from 'fs';
import path from 'path';
import { guardImport, setGuardEnabled, type Io } from '@/lib/heldResults';
import { guardResults, keyOnly, type ResultRow } from '@/lib/resultGuard';
import { gradeTargets, incrementLines, incrementReport, missingStates } from '@/lib/importIncrement';

type Row = ResultRow & { game: string; id?: string };
const row = (jurisdiction: string, session: 'midday' | 'evening', result_digits: string, date_et = '2026-12-16'): Row => ({ jurisdiction, game: 'Pick 3', date_et, session, result_digits });
const NOW = new Date('2026-12-17T03:00:00Z');   // Dec 16, 10 PM ET
const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** A store with the histories unique key (jurisdiction, game, date, session, digits) and ignore-duplicates writes. */
function store(initial: Row[] = []) {
  const histories: Row[] = initial.map((r, i) => ({ id: `s${i}`, ...r }));
  const logs: { action: string; payload_meta?: unknown }[] = [];
  let writes = 0;
  const io: Io = {
    async get<T>(p: string): Promise<T> {
      const q = decodeURIComponent(p);
      if (q.startsWith('/rest/v1/histories')) {
        const dates = /date_et=in\.\(([^)]*)\)/.exec(q)?.[1].split(',') ?? [];
        return histories.filter(h => dates.includes(h.date_et)) as T;
      }
      if (q.includes('result_guard_switch')) return logs.filter(l => l.action === 'result_guard_switch').reverse().slice(0, 1) as T;
      return [] as T;
    },
    async post(p, body) { for (const r of (Array.isArray(body) ? body : [body]) as never[]) logs.push(r); return null; },
    async patch() { return null; },
  } as Io;
  /** One import, the way the three paths do it: guard, then write only the accepted rows (a stored key is skipped, never rewritten). */
  const importPaste = async (paste: Row[]) => {
    const g = await guardImport(io, paste, NOW) as Awaited<ReturnType<typeof guardImport>> & { existing: ResultRow[] };
    const before = histories.length;
    for (const r of g.accepted) {
      const dupe = histories.some(h => h.jurisdiction === r.jurisdiction && h.game === r.game && h.date_et === r.date_et && h.session === r.session && h.result_digits === r.result_digits);
      if (!dupe) { histories.push({ id: `n${histories.length}`, ...r }); writes++; }
    }
    return { g, report: incrementReport(g, g.existing), grade: gradeTargets(g.accepted), stored: histories.length - before };
  };
  return { io, histories, importPaste, get writes() { return writes; } };
}

describe('IMPORT-INC-1: the order\'s tests', () => {
  for (const guard of ['on', 'off'] as const) {
    it(`the same paste three times changes nothing after the first (typo guard ${guard})`, async () => {
      const db = store();
      if (guard === 'off') await setGuardEnabled(db.io, false);
      const paste = [row('FL', 'evening', '482'), row('GA', 'evening', '117'), row('TX', 'evening', '903')];
      const first = await db.importPaste(paste);
      expect([first.stored, first.report.newRows, first.report.alreadyIn, first.report.conflicts]).toEqual([3, 3, 0, 0]);
      expect(first.grade).toEqual([{ date: '2026-12-16', scope: 'allday' }, { date: '2026-12-16', scope: 'evening' }]);
      const snapshot = JSON.stringify(db.histories);
      for (let i = 0; i < 2; i++) {
        const again = await db.importPaste(paste);
        expect([again.stored, again.report.newRows, again.report.alreadyIn, again.report.conflicts]).toEqual([0, 0, 3, 0]);
        expect(again.grade).toEqual([]);   // nothing new → nothing graded, nothing published
        expect(JSON.stringify(db.histories)).toBe(snapshot);
      }
      expect(db.writes).toBe(3);
    });
    it(`a conflicting paste writes nothing; the stored value stands (typo guard ${guard})`, async () => {
      const db = store([row('FL', 'evening', '482')]);
      if (guard === 'off') await setGuardEnabled(db.io, false);
      const snapshot = JSON.stringify(db.histories);
      const c = await db.importPaste([row('FL', 'evening', '483')]);
      expect([c.stored, c.report.newRows, c.report.conflicts]).toEqual([0, 0, 1]);
      expect(c.g.held[0].detail).toMatch(/already holds 482/);
      expect(c.grade).toEqual([]);
      expect(JSON.stringify(db.histories)).toBe(snapshot);
      expect(incrementLines(c.report)).toContain('A conflict is never written over a stored result. Change one only with a correction.');
    });
  }
  it('a partial paste, then the rest: each state goes in once; the rest of the paste is "already in"', async () => {
    const db = store();
    const a = await db.importPaste([row('FL', 'midday', '111'), row('GA', 'midday', '222')]);
    const b = await db.importPaste([row('FL', 'midday', '111'), row('GA', 'midday', '222'), row('OH', 'midday', '333')]);
    expect([a.report.newRows, b.report.newRows, b.report.alreadyIn]).toEqual([2, 1, 2]);
    expect(b.grade).toEqual([{ date: '2026-12-16', scope: 'allday' }, { date: '2026-12-16', scope: 'midday' }]);
    // missing counts what is stored, not only this paste
    expect(b.report.missing[0].states).not.toContain('FL');
    expect(b.report.missing[0].states).not.toContain('OH');
  });
});

describe('IMPORT-INC-1: the shared pieces', () => {
  it('keyOnly: repeat, conflict, new; no schedule checks', () => {
    const stored = [row('FL', 'evening', '482')];
    const k = keyOnly([row('FL', 'evening', '482'), row('FL', 'evening', '483'), row('GA', 'evening', '117'), row('ZZ', 'evening', '1')], stored);
    expect(k.repeats.map(r => r.result_digits)).toEqual(['482']);
    expect(k.held.map(h => [h.row.result_digits, h.reason])).toEqual([['483', 'over-max']]);
    expect(k.accepted.map(r => r.jurisdiction)).toEqual(['GA', 'ZZ']);   // the typo guard would hold ZZ; keyOnly is the key rule only
    expect(guardResults([row('ZZ', 'evening', '123')], [], '2026-12-16').held[0].reason).toBe('unknown-stream');
  });
  it('missingStates: by schedule, Sunday off-draws left out', () => {
    const all = missingStates('2026-12-16', 'evening', []);
    expect(all.length).toBeGreaterThan(30);
    expect(missingStates('2026-12-16', 'evening', [row('FL', 'evening', '482')])).not.toContain('FL');
    const sunday = missingStates('2026-12-13', 'midday', []), weekday = missingStates('2026-12-16', 'midday', []);
    expect(sunday.length).toBeLessThan(weekday.length);
  });
  it('gradeTargets: each draw with a new row → its part of the day + All-Day, once per date; nothing → nothing', () => {
    expect(gradeTargets([])).toEqual([]);
    expect(gradeTargets([row('FL', 'midday', '1'), row('GA', 'evening', '2'), row('OH', 'midday', '3', '2026-12-15')])).toEqual([
      { date: '2026-12-15', scope: 'allday' }, { date: '2026-12-15', scope: 'midday' },
      { date: '2026-12-16', scope: 'allday' }, { date: '2026-12-16', scope: 'evening' }, { date: '2026-12-16', scope: 'midday' }]);
  });
});

describe('IMPORT-INC-1: the three paths hold the same rules (rule 7)', () => {
  const admin = read('hooks/useDataIngestion.tsx'), cli = read('scripts/imports/import-results.ts'), edge = read('supabase/functions/console-pro/index.ts');
  const sql = read('supabase/migrations/2026_12_17_import_inc_1.sql');
  it('a stored row is never written again: ignore-duplicates / DO NOTHING, never merge on histories', () => {
    expect(admin).toMatch(/histories\?on_conflict=[^']*',\s*method: 'POST',\s*\/\/[^\n]*\n\s*prefer: 'resolution=ignore-duplicates/);
    expect(cli).toMatch(/histories\?on_conflict=[^']*',\s*chunk,\s*'resolution=ignore-duplicates/);
    expect(sql).toMatch(/ON CONFLICT \(jurisdiction, game, date_et, session, result_digits\) DO NOTHING;/);
    expect(sql.replace(/--[^\n]*/g, '')).not.toMatch(/DO UPDATE/);   // comments may say what it was
  });
  it('the key rule applies with the typo guard off, in all three', () => {
    expect(read('lib/heldResults.ts')).toMatch(/keyOnly\(rows, existing\), off: true/);
    expect(edge).toMatch(/s\.guard_on \? guardResults\(mine, s\.rows, today\) : keyOnly\(mine, s\.rows\)/);
    expect(read('lib/importPreview.ts')).toMatch(/guardOn \? guardResults\(mine, stored, todayET\) : keyOnly\(mine, stored\)/);
  });
  it('grading only for draws that got new rows; nothing new → no grading and no publish; never a board', () => {
    expect(admin).toMatch(/const targets = gradeTargets\(landed\);\s*if \(targets\.length === 0\)/);
    expect(admin).toMatch(/runHitDetectionForTargets\(targets\)/);
    expect(cli).toMatch(/const targets = gradeTargets\(guard\.accepted\);\s*if \(!targets\.length\) \{[\s\S]{0,140}return;/);
    expect(cli).toMatch(/invokeFunction\('run-hit-detection', \{ date: t\.date, scope: t\.scope \}\)/);
    expect(edge).toMatch(/wrote\.written > 0 \? await grade\(date, \[session, 'allday'\]\)/);
    // never a board: the import code itself calls no slate function (the hook's separate regenerate mutation is not the import)
    const adminImport = admin.slice(admin.indexOf('const importLedgerMutation'), admin.indexOf('const checkSlateLock'));
    const edgeImport = edge.slice(edge.indexOf('async function writeResults'), edge.indexOf('const FUNCTIONS'));
    for (const src of [adminImport, cli, edgeImport]) expect(src).not.toMatch(/compute-slate|computeSlate|regenerate/i);
  });
  it('an increment is not a correction (console)', () => {
    expect(sql).not.toMatch(/Tick "This is a correction"/);
    expect(read('console/app.ts')).not.toMatch(/had \? h\('label', \{ class: 'check' \}, corr/);
  });
  it('the result says new, already in, conflicts held, still missing: Admin and CLI print incrementLines; the console prints the same four', () => {
    expect(admin).toMatch(/errors\.unshift\(\.\.\.incrementLines\(inc\)\)/);
    expect(cli).toMatch(/incrementLines\(incrementReport\(guard,/);
    const copy = read('console/copy.ts');
    expect(copy).toContain("written: 'New: {n}. Already in: {repeats}. Conflicts held: {conflicts}.");
    expect(copy).toContain("missing: 'Still missing for {session}");
  });
});
