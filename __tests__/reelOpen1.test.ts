/** REEL-OPEN-1 (Ledger 12/18): the payoff is frame one, the ask comes at 2.5 s, and the old opening is one switch away. */
import fs from 'fs';
import path from 'path';
import { ASK_FROM, OPEN_WORDS, REEL_OPEN_V2, askFor, isProKind, openLayers, storedEarly, tileWords } from '../scripts/reel-open';
import { bestTagArgs, parseBest } from '../scripts/reel-provenance';
import { lintCaption } from '@/lib/social/brandLint';
import { ENDCARDS, ENDCARD_TAP_KINDS, ENDCARD_TAP_LINE } from '../scripts/endcard-config';
import { PRO_ROOM_STAMP_EYEBROW } from '../scripts/pro-room-config';

const src = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'scripts', f), 'utf8');
const blocked = (t: string, tier: 1 | 2 | 4) => lintCaption(t, tier, { webApp: true }).violations.filter(v => v.blocking).map(v => v.rule);

describe('REEL-OPEN-1', () => {
  it('is on by default and says the ordered words', () => {
    expect(REEL_OPEN_V2).toBe(true);
    expect(`${OPEN_WORDS.six} ${OPEN_WORDS.before}`).toBe("Today's six. Posted before the draw.");
    expect(askFor('allday_public')).toBe('Free at hitmasterzk.com');
    expect(askFor('evening_pro')).toBe('Your Pro is on in the app: app.hitmasterzk.com');
    expect(OPEN_WORDS.signIn.join(' ')).toBe('Sign in with the email on your Facebook subscription. Pro turns on by itself.');
  });
  it('every string is clean in its room; the app address never reaches a public or Free reel', () => {
    for (const t of [1, 2, 4] as const) expect(blocked(`${OPEN_WORDS.six} ${OPEN_WORDS.before}`, t)).toEqual([]);
    for (const t of [1, 2] as const) { expect(blocked(OPEN_WORDS.askFree, t)).toEqual([]); expect(blocked(OPEN_WORDS.askPro, t)).not.toEqual([]); }
    expect(blocked(OPEN_WORDS.askPro, 4)).toEqual([]);
    for (const k of ['verify', 'verify_public', 'verify_midday', 'allday_free', 'midday_free', 'evening_free', 'record_public']) expect(askFor(k)).toBe(OPEN_WORDS.askFree);
  });
  it('"Posted before the draw." only for a board stored by 8:30 AM Eastern on its day', () => {
    expect(storedEarly('2026-12-18T12:05:57Z', '2026-12-18')).toBe(true);
    expect(storedEarly('2026-12-18T13:30:59Z', '2026-12-18')).toBe(true);
    expect(storedEarly('2026-12-18T13:31:00Z', '2026-12-18')).toBe(false);
    expect(storedEarly('2026-12-19T06:00:00Z', '2026-12-18')).toBe(false);
    expect(storedEarly(null, '2026-12-18')).toBe(false);
  });
  it('the match tile: number and place for the groups, neither on the public cut', () => {
    const best = { straight: true, number: '830', drawn: '830', state: 'GA', session: 'evening' };
    expect(tileWords(best, '2026-12-17', false)).toEqual({ digits: ['8', '3', '0'], badge: 'STRAIGHT MATCH', where: 'GEORGIA EVENING', drew: 'DREW 830 · THU, DEC 17' });
    const pub = tileWords(best, '2026-12-17', true);
    expect(pub.badge).toBe('EXACT ORDER MATCH');
    expect(JSON.stringify(pub)).not.toMatch(/830|GEORGIA|EVENING|STRAIGHT/);
    expect(() => tileWords({ straight: false }, '2026-12-17', false)).toThrow(/ABORT/);
  });
  it('a public body records no number and no state', () => {
    const b = { straight: false, number: '312', drawn: '132', state: 'ME,NH,VT', session: 'midday' };
    expect(bestTagArgs(b, true)).toBe(' -metadata hm_best_match="box"');
    expect(parseBest('box|312|132|ME,NH,VT|midday')).toEqual(b);
    expect(bestTagArgs({ ...b, session: '' }, false)).toBe('');
  });
  it('the layers: the line until 2.5 s, then the ask', () => {
    const l = openLayers([{ path: 'a.png', from: 0, to: ASK_FROM }, { path: 'b.png', from: ASK_FROM, to: 9 }], 6, 'vid', 12)!;
    expect(l.graph).toContain("[6:v]format=rgba[op0];[vid][op0]overlay=0:0:enable='between(t,0,2.5)'");
    expect(l.graph).toContain("enable='between(t,2.5,9)'");
    expect(l.out).toBe('ov1');
  });
  it('the "every morning" stamp line is gone', () => { expect(PRO_ROOM_STAMP_EYEBROW).toBe(''); });
  it('all three assemblers use the switch', () => { for (const f of ['assemble-allday-reels.ts', 'assemble-verification-reel.ts', 'assemble-record-reel.ts']) expect(src(f)).toContain('REEL_OPEN_V2'); });
  it('the closing card of every non-Pro kind carries our address; none sends a viewer to the Facebook Page or a pinned post', () => {
    expect(ENDCARD_TAP_LINE).toBe('FREE AT HITMASTERZK.COM');
    for (const k of ['allday_free', 'midday_free', 'evening_free', 'verify', 'verify_midday', 'allday_public', 'verify_public', 'record_public']) expect(ENDCARD_TAP_KINDS).toContain(k);
    expect(ENDCARD_TAP_KINDS.filter(isProKind)).toEqual([]);
    for (const t of [1, 2] as const) expect(blocked(ENDCARD_TAP_LINE, t)).toEqual([]);
    const words = [ENDCARD_TAP_LINE, ...Object.values(ENDCARDS).flatMap(c => c.lines)].join('\n');
    expect(words).not.toMatch(/TAP OUR NAME|PINNED|JOIN THE/i);
  });
  it('the graded board shows no count of matches, and no word on a miss', () => {
    const board = src('render-verify-slate.ts').replace(/^\s*(\*|\/\/).*$/gm, '');
    expect(board).not.toMatch(/LANDED ·|>NO MATCH</); expect(board).toContain("labels.foot ?? 'RECEIPTS BELOW'");
  });
});
