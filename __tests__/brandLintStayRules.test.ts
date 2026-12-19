// MKT-94 (Ledger ruling 2026-12-12) — the three stay-rules that had no lint:
// Pro subscriber counts, "official" for draw results, the bare "40+ STATES".
import { readFileSync } from 'fs';
import { join } from 'path';
import { lintCaption } from '../lib/social/brandLint';
import { buildMail, type MailId } from '../lib/mail1';
import { sampleCtx } from '../scripts/mail1-sample';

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
  it('"ranked" never comes back (Ledger 12/19 7:45 AM); the STAT-01 denial stays', () => {
    for (const tier of [1, 2, 4] as const) { expect(rules("Today's six ranked signals.", tier)).toContain('no-ranked'); expect(rules('No ranking makes any combination likelier.', tier)).not.toContain('no-ranked'); }
    // member and public copy that does not pass through the caption check
    for (const f of ['constants/homeGradedCopy.ts', 'constants/memberHomeCopy.ts', 'constants/memberAccountCopy.ts', 'constants/memberResultsCopy.ts', 'constants/recordCopy.ts', 'constants/tripleCopy.ts', 'constants/socialPlatforms.ts', 'lib/memberGift.ts', 'lib/social/briefCaption.ts', 'lib/social/frameBrief.ts', 'scripts/reel-captions.ts', 'scripts/render-verify-slate.ts', 'scripts/render-verification-reel.ts', 'app/(tabs)/index.tsx', 'app/(tabs)/account.tsx', 'components/LockedPicksSummary.tsx', 'components/PickExplainerModal.tsx'])
      expect([f, /\branked\b/i.exec(readFileSync(join(__dirname, '..', f), 'utf8'))?.[0] ?? null]).toEqual([f, null]);
    for (const id of ['L1', 'D1', 'F1', 'P1', 'R1', 'R2', 'G1'] as MailId[]) { const m = buildMail(id, sampleCtx()); expect([id, /\branked\b/i.test(m.subject + m.preheader + m.text + m.html)]).toEqual([id, false]); }
  });
});
