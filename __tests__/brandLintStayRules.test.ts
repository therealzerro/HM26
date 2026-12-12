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
    it(`tier ${tier}: flags the bare "40+ states" only`, () => {
      expect(rules('Scored across 40+ states every morning.', tier)).toContain('no-bare-40-states');
      expect(rules('Scored across 40+ states & provinces.', tier)).not.toContain('no-bare-40-states');
      expect(rules('Scored across 40+ states and provinces.', tier)).not.toContain('no-bare-40-states');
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
