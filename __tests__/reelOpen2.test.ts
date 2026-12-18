/** REEL-OPEN-2 (Ledger 12/18 2:00 PM ET): no price and no promised time of day on a card, and the same-day reel opens on the Midday board. */
import { readFileSync } from 'node:fs';
import { ENDCARDS, ENDCARD_TAP_LINE, PROMISE_WORDS } from '../scripts/endcard-config';
import { STINGERS } from '../scripts/stinger-config';
import { CHIP_LABELS } from '../scripts/intro-chip-config';
import { CTA_HOOK_COPY } from '../scripts/public-hook-config';
import { RECORD_BODY_LINES, RECORD_BODY_LINES_P2 } from '../scripts/record-config';
import { OPEN_WORDS } from '../scripts/reel-open';
import { rowBoard, samedayOpener } from '../scripts/reel-sameday';

const code = (f: string) => readFileSync(`scripts/${f}`, 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

describe('REEL-OPEN-2: the words', () => {
  it('no card, title card, chip, hook or record line names a price or promises a time of day', () => {
    const all = [...Object.values(ENDCARDS).flatMap(c => [...c.lines, ...(c.cta?.lines ?? [])]), ENDCARD_TAP_LINE,
      ...Object.values(STINGERS).flatMap(s => [...s.lines]), ...Object.values(CHIP_LABELS).map(c => c?.text ?? ''),
      CTA_HOOK_COPY.eyebrow, ...CTA_HOOK_COPY.big, CTA_HOOK_COPY.sub, ...RECORD_BODY_LINES, ...RECORD_BODY_LINES_P2,
      ...Object.values(OPEN_WORDS).flat()];
    expect(all.filter(l => PROMISE_WORDS.test(l))).toEqual([]);
  });
  it('nor does a stamp or a line written over the results screen', () => {
    const strings = ['render-reel-stamp.ts', 'render-verify-slate.ts', 'render-record-body.ts', 'render-public-hook.ts'].map(code).join('\n');
    expect(strings).not.toMatch(/TOMORROW|MORNING|SUNUP|AFTERNOON/);
    expect(code('render-verification-reel.ts')).not.toMatch(/TOMORROW|MORNING|SUNUP|AFTERNOON/);
  });
  it('the ordered lines stand', () => {
    for (const k of ['midday_free', 'evening_free']) expect(ENDCARDS[k].cta!.lines).toEqual(['HITMASTER ZK6', 'PRO SEES THESE DIGITS BEFORE THE DRAW', '']);
    expect(ENDCARDS.verify_midday.lines).toEqual(['HITMASTER ZK6', 'PUBLISHED FIRST. CHECKED AFTER.', '']);
    for (const k of ['midday_pro', 'evening_pro', 'allday_pro', 'allday_free']) expect(ENDCARDS[k].lines[2]).toBe('');
    expect(RECORD_BODY_LINES.join(' ')).toBe('SIX SIGNALS A DAY. GRADED ACROSS 42 STATES AND PROVINCES.');
    expect(CTA_HOOK_COPY.eyebrow).toBe('COVERED UNTIL AFTER THE DRAW');
  });
});

describe('REEL-OPEN-2: the same-day opener', () => {
  const r = (board: string | null, session: string, straight: boolean, id: string) => ({ board, session, straight, id });
  it('reads the board from the row, not from the draw', () => {
    expect(rowBoard('☀830STRAIGHTEvening 🌙Drew 830 in GA evening2nd')).toBe('evening');
    expect(rowBoard('☀123BOXMidday ☀️Drew 321 in GA midday')).toBe('midday');
    expect(rowBoard('☀123BOXAll-Day ◈Drew 321 in GA midday')).toBe('allday');
    expect(rowBoard('☀123BOXAll Day ◈Drew 321 in GA midday')).toBe('allday');
    expect(rowBoard('123')).toBeNull();
  });
  it('takes the Midday board only, a straight before a box', () => {
    expect(samedayOpener([r('evening', 'evening', true, 'a'), r('allday', 'midday', true, 'b'), r('midday', 'midday', false, 'c'), r('midday', 'midday', true, 'd')])?.id).toBe('d');
    expect(samedayOpener([r('allday', 'midday', true, 'b'), r('midday', 'midday', false, 'c')])?.id).toBe('c');
  });
  it('no Midday match = no opener, so no reel', () => {
    expect(samedayOpener([r('evening', 'evening', true, 'a'), r('allday', 'midday', true, 'b'), r(null, 'midday', true, 'x')])).toBeNull();
    const s = code('render-verification-reel.ts');
    expect(s).toMatch(/boards\.midday\.matches === 0[\s\S]{0,400}process\.exit\(1\)/);
    expect(s).toMatch(/MIDDAY && !b0[\s\S]{0,400}process\.exit\(1\)/);
  });
});
