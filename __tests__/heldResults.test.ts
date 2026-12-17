/** MKT-107 B3 — held rows are logged, never dropped; a correction never changes a grade silently. */
import { dismissHold, guardEnabled, setGuardEnabled, storeAnyway, gradeOf, guardImport, keepBothDoubleDraw, listOpenHolds, previewCorrection, recordHeld, saveCorrection, type Io } from '../lib/heldResults';

type Row = { id: string; jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string; discrepancy?: string | null };
function fakeDb(histories: Row[], at: any[] = []) {
  const logs: any[] = [];
  const patches: any[] = [];
  let n = 0;
  const io: Io = {
    async get<T>(path: string): Promise<T> {
      const q = decodeURIComponent(path);
      if (q.startsWith('/rest/v1/histories')) {
        const dates = /date_et=in\.\(([^)]*)\)/.exec(q)?.[1].split(',') ?? [/date_et=eq\.([\d-]+)/.exec(q)?.[1]];
        const j = /jurisdiction=eq\.([^&]+)/.exec(q)?.[1];
        return histories.filter(h => dates.includes(h.date_et) && (!j || h.jurisdiction === j)) as any;
      }
      if (q.startsWith('/rest/v1/adaptive_tracking')) return at as any;
      if (q.includes('action=eq.result_guard_switch')) return logs.filter(l => l.action === 'result_guard_switch').reverse().slice(0, 1) as any;
      if (q.includes('action=in.(')) return [...logs].reverse() as any;
      const t = /target=eq\.([^&]+)/.exec(q)?.[1];
      return logs.filter(l => l.action === 'result_held' && l.target === t) as any;
    },
    async post(path, body) {
      const rows = Array.isArray(body) ? body : [body];
      if (path.startsWith('/rest/v1/audit_logs')) for (const r of rows as any[]) logs.push({ id: `log${++n}`, created_at: `2026-12-14T00:00:${String(n).padStart(2, '0')}Z`, ...r });
      else for (const r of rows as any[]) histories.push({ id: `h${++n}`, ...r });
      return null;
    },
    async patch(path, body) { patches.push({ path, body }); return null; },
  };
  return { io, logs, patches, histories };
}
const NOW = new Date('2026-12-14T15:00:00Z');
const row = (jurisdiction: string, date_et: string, session: 'midday' | 'evening', result_digits: string) => ({ jurisdiction, game: 'Pick 3', date_et, session, result_digits });

describe('held results', () => {
  it('the import keeps the good rows; the bad row lands on the list and stays until closed', async () => {
    const db = fakeDb([{ id: 'h0', ...row('FL', '2026-12-12', 'midday', '482') }]);
    const g = await guardImport(db.io, [row('FL', '2026-12-12', 'midday', '483'), row('FL', '2026-12-12', 'evening', '901'), row('FL', '2026-12-12', 'midday', '482')], NOW);
    expect(g.accepted.map(r => r.result_digits)).toEqual(['901']);
    expect(g.repeats).toHaveLength(1);
    expect(await recordHeld(db.io, g.held, { source: 'test' })).toBe(1);
    await recordHeld(db.io, g.held, { source: 'test' }); // the same paste again
    const open = await listOpenHolds(db.io);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ reason: 'over-max', action: null, row: { result_digits: '483' } });
    await dismissHold(db.io, open[0]);
    expect(await listOpenHolds(db.io)).toEqual([]);
    expect(db.logs.filter(l => l.action === 'result_held')).toHaveLength(2); // nothing is deleted
  });
  it('a guard that cannot read the stored rows stops the import', async () => {
    const io: Io = { get: async () => { throw new Error('offline'); }, post: async () => null, patch: async () => null };
    await expect(guardImport(io, [row('FL', '2026-12-12', 'midday', '482')], NOW)).rejects.toThrow('offline');
  });
  it('Double Draw, keep both: stores the second result and closes the hold; refuses any other hold', async () => {
    const db = fakeDb([{ id: 'h0', ...row('NJ', '2026-11-29', 'midday', '314') }]);
    const g = await guardImport(db.io, [row('NJ', '2026-11-29', 'midday', '872')], NOW);
    await recordHeld(db.io, g.held, { source: 'test' });
    const [hold] = await listOpenHolds(db.io);
    expect(hold.action).toBe('Double Draw, keep both');
    await keepBothDoubleDraw(db.io, hold, NOW);
    expect(db.histories.map(h => h.result_digits)).toEqual(['314', '872']);
    expect(await listOpenHolds(db.io)).toEqual([]);
    await expect(keepBothDoubleDraw(db.io, { ...hold, action: null }, NOW)).rejects.toThrow('not a Double Draw');
  });
});

describe('store it anyway + the guard switch', () => {
  it('stores a held row exactly as pasted, for any reason, and logs who and why', async () => {
    const db = fakeDb([]);
    const g = await guardImport(db.io, [row('TX', '2026-12-13', 'evening', '123'), row('FL', '2026-12-12', 'midday', '12')], NOW); // a Sunday Texas row; a two-digit row
    expect(g.held.map(h => h.reason)).toEqual(['no-sunday-draw', 'bad-digits']);
    await recordHeld(db.io, g.held, { source: 'test' });
    const holds = await listOpenHolds(db.io);
    const tx = holds.find(h => h.row.jurisdiction === 'TX')!;
    await expect(storeAnyway(db.io, tx, ' ')).rejects.toThrow('reason');
    await storeAnyway(db.io, tx, 'Texas drew on this Sunday');
    expect(db.histories).toHaveLength(1);
    expect(db.histories[0]).toMatchObject({ jurisdiction: 'TX', date_et: '2026-12-13', session: 'evening', result_digits: '123', comboset_sorted: '{1,2,3}' });
    expect(db.logs[db.logs.length - 1]).toMatchObject({ action: 'result_hold_closed', payload_meta: { how: 'stored_anyway', by: 'admin app', why: 'Texas drew on this Sunday', held_for: 'no-sunday-draw' } });
    const rest = await listOpenHolds(db.io);
    expect(rest.map(h => h.row.jurisdiction)).toEqual(['FL']);
    await expect(storeAnyway(db.io, rest[0], 'because')).rejects.toThrow('not three digits');
  });
  it('switch: on by default; off skips the schedule checks but the key rule still holds (IMPORT-INC-1); on again guards again; unreadable = on', async () => {
    const db = fakeDb([{ id: 'h0', ...row('FL', '2026-12-12', 'midday', '482') }]);
    const paste = [row('FL', '2026-12-12', 'midday', '483'), row('FL', '2026-12-12', 'midday', '482')];
    expect(await guardEnabled(db.io)).toBe(true);
    expect((await guardImport(db.io, paste, NOW)).held).toHaveLength(1);
    await setGuardEnabled(db.io, false);
    expect(await guardEnabled(db.io)).toBe(false);
    const off = await guardImport(db.io, paste, NOW);
    // IMPORT-INC-1 rule 3: a different value is never written, guard or no guard. The same value is "already in".
    expect(off.accepted).toEqual([]);
    expect(off.held.map(h => h.row.result_digits)).toEqual(['483']);
    expect(off.repeats.map(r => r.result_digits)).toEqual(['482']);
    // ...but the schedule checks are off: a future date goes through.
    expect((await guardImport(db.io, [row('FL', '2099-01-01', 'midday', '111')], NOW)).accepted).toHaveLength(1);
    await setGuardEnabled(db.io, true);
    expect((await guardImport(db.io, paste, NOW)).held).toHaveLength(1);
    expect(db.logs.filter(l => l.action === 'result_guard_switch').map(l => l.target)).toEqual(['off', 'on']);
    expect(await guardEnabled({ get: async () => { throw new Error('x'); }, post: async () => null, patch: async () => null })).toBe(true);
  });
});

describe('Correct a result', () => {
  const stored = { id: 'h0', ...row('FL', '2026-12-12', 'evening', '396'), discrepancy: null };
  const at = [
    { scope: 'allday', rank: 3, posted_order: '396', hit_box: true, hit_straight: true },
    { scope: 'allday', rank: 1, posted_order: '647', hit_box: false, hit_straight: false },
    { scope: 'midday', rank: 2, posted_order: '396', hit_box: false, hit_straight: false },
  ];
  it('grade: straight beats box; a session board reads only its session', () => {
    const rs = [{ session: 'evening', result_digits: '396' }];
    expect(gradeOf('396', 'allday', rs)).toBe('straight');
    expect(gradeOf('639', 'evening', rs)).toBe('box');
    expect(gradeOf('396', 'midday', rs)).toBe('none');
  });
  it('shows the graded match it would undo before anything is saved', async () => {
    const db = fakeDb([stored], at);
    const p = await previewCorrection(db.io, stored, '395');
    expect(p.touched).toEqual([{ scope: 'allday', rank: 3, posted_order: '396', stored: 'straight', after: 'none' }]);
    expect(p.gradeChanges).toBe(true);
    expect(db.patches).toEqual([]);
  });
  it('a correction that touches no grade says so; a match another state also drew is unchanged', async () => {
    const db = fakeDb([stored, { id: 'h1', ...row('GA', '2026-12-12', 'evening', '396') }], at);
    expect((await previewCorrection(db.io, { ...stored, result_digits: '112' }, '113')).touched).toEqual([]);
    const p = await previewCorrection(db.io, stored, '395');
    expect(p.touched[0]).toMatchObject({ stored: 'straight', after: 'straight' });
    expect(p.gradeChanges).toBe(false);
  });
  it('refuses a non-result, the same digits, and digits already stored for that draw', async () => {
    const db = fakeDb([stored, { id: 'h2', ...row('FL', '2026-12-12', 'evening', '111') }], at);
    await expect(previewCorrection(db.io, stored, '39')).rejects.toThrow('three digits');
    await expect(previewCorrection(db.io, stored, '396')).rejects.toThrow('already stored');
    await expect(previewCorrection(db.io, stored, '111')).rejects.toThrow('already stored for this draw');
  });
  it('saving writes old -> new on the row and in the log, and touches no grade', async () => {
    const db = fakeDb([stored], at);
    await saveCorrection(db.io, await previewCorrection(db.io, stored, '395'), NOW);
    expect(db.patches).toHaveLength(1);
    expect(db.patches[0].path).toBe('/rest/v1/histories?id=eq.h0');
    expect(db.patches[0].body).toMatchObject({ result_digits: '395', comboset_sorted: '{3,5,9}' });
    expect(db.patches[0].body.discrepancy).toContain('corrected 396 -> 395');
    expect(db.logs[0]).toMatchObject({ action: 'result_corrected', payload_meta: { old: '396', new: '395', grade_changes: true } });
  });
});
