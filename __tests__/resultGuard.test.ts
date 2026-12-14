/** MKT-107 B3 (amended) — the typo guard holds the bad row, never the whole import. */
import { guardResults, maxFor, STREAM_RULES, type ResultRow } from '../lib/resultGuard';
import { STREAMS } from '../site/streams';

const r = (jurisdiction: string, date_et: string, session: 'midday' | 'evening', result_digits: string): ResultRow => ({ jurisdiction, date_et, session, result_digits });
const TODAY = '2026-12-14'; // a Monday; 2026-12-13 is a Sunday
const reasons = (g: ReturnType<typeof guardResults>) => g.held.map(h => h.reason);

describe('stream rules', () => {
  it('cover exactly the 39 streams, with the same sessions the site prints', () => {
    expect(Object.keys(STREAM_RULES).sort()).toEqual(STREAMS.map(s => s.code).sort());
    for (const s of STREAMS) expect(STREAM_RULES[s.code].sessions).toEqual(s.sessions);
  });
  it('more than one result only where the record shows it', () => {
    const multi = Object.keys(STREAM_RULES).flatMap(c => (['midday', 'evening'] as const).filter(s => maxFor(c, s) > 1).map(s => `${c} ${s}`)).sort();
    expect(multi).toEqual(['DC evening', 'GA evening', 'TN midday', 'TX evening', 'TX midday']);
  });
});

describe('guardResults', () => {
  it('passes clean rows and holds only the bad one', () => {
    const g = guardResults([r('FL', '2026-12-12', 'midday', '482'), r('FL', '2026-12-12', 'evening', '48'), r('GA', '2026-12-12', 'midday', '117')], [], TODAY);
    expect(g.accepted.map(x => x.result_digits)).toEqual(['482', '117']);
    expect(reasons(g)).toEqual(['bad-digits']);
  });
  it('holds letters, four digits, unknown streams, bad and future dates', () => {
    const g = guardResults([r('FL', '2026-12-12', 'midday', '4a2'), r('FL', '2026-12-12', 'midday', '1234'), r('ZZ', '2026-12-12', 'midday', '123'),
      r('FL', '2026-02-30', 'midday', '123'), r('FL', '2026-12-15', 'midday', '123'), r('FL', '12/12/2026', 'midday', '123')], [], TODAY);
    expect(reasons(g)).toEqual(['bad-digits', 'bad-digits', 'unknown-stream', 'bad-date', 'future-date', 'bad-date']);
    expect(g.accepted).toEqual([]);
  });
  it('holds a session the stream does not have and a Sunday row where there is no Sunday draw', () => {
    const g = guardResults([r('OK', '2026-12-12', 'midday', '123'), r('TX', '2026-12-13', 'evening', '123'), r('TN', '2026-12-13', 'midday', '123'),
      r('TN', '2026-12-13', 'evening', '123'), r('WV', '2026-12-13', 'evening', '123'), r('FL', '2026-12-13', 'midday', '123')], [], TODAY);
    expect(reasons(g)).toEqual(['no-such-session', 'no-sunday-draw', 'no-sunday-draw', 'no-sunday-draw']);
    expect(g.accepted.map(x => x.jurisdiction)).toEqual(['TN', 'FL']);
  });
  it('a multi-draw stream takes its two results and holds the third', () => {
    const g = guardResults([r('TX', '2026-12-10', 'midday', '730'), r('TX', '2026-12-10', 'midday', '776'), r('TX', '2026-12-10', 'midday', '111')], [], TODAY);
    expect(g.accepted.map(x => x.result_digits)).toEqual(['730', '776']);
    expect(reasons(g)).toEqual(['over-max']);
    // the same limit counts rows already stored
    expect(reasons(guardResults([r('GA', '2026-12-10', 'evening', '999')], [r('GA', '2026-12-10', 'evening', '150'), r('GA', '2026-12-10', 'evening', '880')], TODAY))).toEqual(['over-max']);
    expect(guardResults([r('GA', '2026-12-10', 'midday', '999')], [r('GA', '2026-12-10', 'midday', '878')], TODAY).held[0].reason).toBe('over-max');
  });
  it('a single-draw stream never has a stored result overwritten: the second is held as a conflict', () => {
    const g = guardResults([r('FL', '2026-12-10', 'midday', '483')], [r('FL', '2026-12-10', 'midday', '482')], TODAY);
    expect(g.accepted).toEqual([]);
    expect(g.held[0]).toMatchObject({ reason: 'over-max' });
    expect(g.held[0].detail).toContain('already holds 482');
    expect(g.held[0].action).toBeUndefined();
  });
  it('an exact repeat is neither added nor held', () => {
    const g = guardResults([r('FL', '2026-12-10', 'midday', '482'), r('FL', '2026-12-10', 'evening', '901'), r('FL', '2026-12-10', 'evening', '901')], [r('FL', '2026-12-10', 'midday', '482')], TODAY);
    expect(g.repeats.map(x => x.result_digits)).toEqual(['482', '901']);
    expect(g.accepted.map(x => x.result_digits)).toEqual(['901']);
    expect(g.held).toEqual([]);
  });
  it('Double Draw states: the second result is held with the keep-both action, and kept once the operator says so', () => {
    const have = [r('NJ', '2026-11-29', 'midday', '314')];
    const g = guardResults([r('NJ', '2026-11-29', 'midday', '872')], have, TODAY);
    expect(g.held[0]).toMatchObject({ reason: 'double-draw', action: 'Double Draw, keep both' });
    const kept = guardResults([r('NJ', '2026-11-29', 'midday', '872'), r('NJ', '2026-11-29', 'midday', '555')], have, TODAY, new Set(['NJ|2026-11-29|midday']));
    expect(kept.accepted.map(x => x.result_digits)).toEqual(['872']);
    expect(reasons(kept)).toEqual(['over-max']); // never a third
  });
});
