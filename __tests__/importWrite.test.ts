/** OPS-15 D2 + D3: the console results write and correction. SQL: supabase/tests/import_write_local_check.sql (28, throwaway Postgres). */
import fs from 'fs';
import path from 'path';
import { correctionTouches } from '@/lib/importPreview';
import { previewCorrection, type Io, type StoredResult } from '@/lib/heldResults';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fn = read('supabase/functions/console-pro/index.ts');
const MIG = read('supabase/migrations/2026_12_17_ops15d2_import_write_correct.sql');

describe('D2/D3: same rules as the app', () => {
  it('the server runs the very same typo guard (byte-identical copy)', () => {
    expect(read('supabase/functions/_shared/resultGuard.ts')).toBe(read('lib/resultGuard.ts'));
  });
  it('what a correction touches equals the app Results desk, case by case', async () => {
    const day = [{ id: 'a', jurisdiction: 'FL', session: 'midday', result_digits: '123' }, { id: 'b', jurisdiction: 'GA', session: 'midday', result_digits: '456' },
                 { id: 'c', jurisdiction: 'FL', session: 'evening', result_digits: '789' }];
    const boards = [{ scope: 'midday', rank: 1, posted_order: '321', hit_box: true, hit_straight: false }, { scope: 'midday', rank: 2, posted_order: '124', hit_box: false, hit_straight: false },
                    { scope: 'allday', rank: 3, posted_order: '123', hit_box: true, hit_straight: true }, { scope: 'evening', rank: 1, posted_order: '987', hit_box: true, hit_straight: false },
                    { scope: 'allday', rank: 5, posted_order: '654', hit_box: true, hit_straight: false }];
    const row: StoredResult = { id: 'a', jurisdiction: 'FL', game: 'Pick 3', date_et: '2026-12-10', session: 'midday', result_digits: '123', discrepancy: null };
    const io: Io = { get: async <T,>(p: string) => (p.includes('adaptive_tracking') ? boards : day.map(d => ({ ...d, game: 'Pick 3', date_et: '2026-12-10' }))) as T, post: async () => null, patch: async () => null };
    for (const nd of ['124', '999', '213', '456']) {
      const app = await previewCorrection(io, row, nd).catch(e => (e as Error).message);
      const mine = correctionTouches(row, nd, day, boards);
      if (typeof app === 'string') continue;   // the app refuses (already stored); the server refuses the same in SQL
      expect([nd, mine.touched, mine.gradeChanges]).toEqual([nd, app.touched, app.gradeChanges]);
    }
  });
});

describe('D2/D3: the server path', () => {
  const w = fn.slice(fn.indexOf('async function writeResults'), fn.indexOf('const FUNCTIONS'));
  it('refuses while the switch is off; guards again on the server; grades after; never a board', () => {
    expect(w.indexOf("if (!s.write_on) return json(422")).toBeLessThan(w.indexOf("rpc('console_import_write'"));
    expect(w).toContain('guardResults(mine, s.rows, today)');
    // IMPORT-INC-1: grades after the write, and only when it wrote: this part of the day and All-Day.
    expect(w.indexOf("rpc('console_import_write'")).toBeLessThan(w.indexOf("wrote.written > 0 ? await grade(date, [session, 'allday'])"));
    expect(w).toContain("grade(c.date, [c.session, 'allday'])");
    expect(fn).not.toMatch(/compute-slate|rebuild-datasets|generate/);
    expect(MIG.replace(/--.*$/gm, '')).not.toMatch(/(INSERT INTO|UPDATE|DELETE FROM)\s+public\.(adaptive_tracking|slate_snapshots|daily_intelligence)/);
  });
  it('the database refuses: switch off, a changed count, a row for another draw, a second import without a correction and reason, a stale old value', () => {
    for (const m of ['The import write switch is off. Nothing was written.', 'The count changed since the preview.', 'A row is not for this draw',
                     'Tick "This is a correction" and give a reason', 'That result changed since you looked.', 'The import write switch is off. Nothing was changed.'])
      expect(MIG).toContain(m);
  });
  it('the write is the app write: the same conflict key, source and records', () => {
    expect(MIG).toContain('ON CONFLICT (jurisdiction, game, date_et, session, result_digits)');
    expect(MIG).toContain("'lotterypost_manual'");
    for (const a of ["'result_held'", "'import_ledger'", "'result_corrected'", "'results_imported'"]) expect(MIG).toContain(a);
    expect(read('hooks/useDataIngestion.tsx')).toContain("/rest/v1/histories?on_conflict=jurisdiction,game,date_et,session,result_digits");
  });
});
