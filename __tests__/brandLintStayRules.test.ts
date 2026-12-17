// MKT-94 (Ledger ruling 2026-12-12) — the three stay-rules that had no lint:
// Pro subscriber counts, "official" for draw results, the bare "40+ STATES".
import { lintCaption } from '../lib/social/brandLint';

const rules = (text: string, tier: 1 | 2 | 3 | 4) =>
  lintCaption(text, tier).violations.filter(v => v.blocking).map(v => v.rule);

describe('MKT-94 stay-rules (every tier, blocking)', () => {
  for (const tier of [1, 2, 4] as const) {
    it(`tier ${tier}: flags a subscriber or member count`, () => {
      expect(rules('Join 44 Pro members reading the board first.', tier)).toContain('no-subscriber-count');
      expect(rules('1,200 subscribers and counting.', tier)).toContain('no-subscriber-count');
      expect(rules('50+ supporters this week.', tier)).toContain('no-subscriber-count');
    });
    it(`tier ${tier}: flags "official"`, () => {
      expect(rules('Graded against the official results.', tier)).toContain('no-official');
    });
    it(`tier ${tier}: "40+" never comes back; "before the draw" is never a habit`, () => {
      for (const t of ['Scored across 40+ states this morning.', 'Scored across 40+ states & provinces.', '40+ STATES & PROVINCES']) expect(rules(t, tier)).toContain('no-40-plus');
      expect(rules('Scored across 42 states and provinces.', tier)).not.toContain('no-40-plus');
      for (const t of ['Published before the draw, every single morning.', 'Every morning our engine posts six signals before the first draw.', 'Always out before the draw.', 'Six signals a day, posted before the draw.', 'EVERY BOARD, BEFORE THE DRAW'])
        expect([t, rules(t, tier)]).toEqual([t, expect.arrayContaining(['no-habit-before-draw'])]);
      for (const t of ['Six signals, posted this morning before the draw.', "Today's six, before the draw. Graded every day."]) expect([t, rules(t, tier).includes('no-habit-before-draw')]).toEqual([t, false]);
    });
  }
  it('does not flag a date followed by "member" (the daily free brief caption)', () => {
    expect(rules('🛰️ 12/12 member brief — inside. 👇', 2)).not.toContain('no-subscriber-count');
    expect(rules('🛰️ 1/5 member brief — inside. 👇', 2)).not.toContain('no-subscriber-count');
    expect(rules('Now 112 members strong.', 2)).toContain('no-subscriber-count');
  });
  it('does not flag ordinary counts', () => {
    const r = rules('Six signals. 42 states & provinces. Members read it first.', 2);
    expect(r).not.toContain('no-subscriber-count');
    expect(r).not.toContain('no-official');
    expect(r).not.toContain('no-bare-40-states');
  });
});
