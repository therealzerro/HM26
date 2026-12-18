/** WEBAPP-UI-1 (Ledger 12/18 1:00 AM). Note 1: the Slates numbers are whole at phone width, and a miss carries no stamp. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { fitDigits } from '@/components/PickCard';
import { stampRoom } from '@/components/SlatePosterCard';
import { HOME_COPY } from '@/constants/memberHomeCopy';
import { LADDER } from '@/constants/ladder';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('note 1: Slates', () => {
  it('the posted number takes the room it is given: full size where it fits, smaller where it does not, never under 15', () => {
    expect(fitDigits(0)).toBe(26); expect(fitDigits(185)).toBe(26);
    for (const room of [110, 125, 140, 160, 172]) { const z = fitDigits(room); expect(z).toBeLessThan(26); expect(z * 9 * (0.62 + 3 / 26)).toBeLessThanOrEqual(room); }
    expect(fitDigits(40)).toBe(15);
  });
  it('on web no one-line cut can hide a digit', () => { expect(read('components/PickCard.tsx')).toContain('numberOfLines={WEB_MEMBER ? undefined : 1}'); });
  it('a miss shows no stamp on either card', () => {
    for (const f of ['components/PickCard.tsx', 'components/SlatePosterCard.tsx']) expect([f, />NO MATCH</.test(read(f))]).toEqual([f, false]);
  });
});

describe('no stamp covers a digit or a label (Ledger 12/18 7:15 AM)', () => {
  const card = read('components/SlatePosterCard.tsx');
  it('the web app stamp is a row of the tile, never an overlay; the phone app keeps its own', () => {
    expect(card).not.toContain('hitStampWrapMember');
    expect(card).toContain('!WEB_MEMBER ? <View pointerEvents="none" style={gt.hitStampWrap}>');
    expect(card).toContain("stampRow: { flex: 1, alignItems: 'center', justifyContent: 'center' }");
  });
  it('a short tile gets the small stamp', () => { expect([0, 171, 168, 167, 124, 110].map(stampRoom)).toEqual([null, 'full', 'full', 'line', 'line', 'small']); });
});

describe('note 2: one tab, My Numbers', () => {
  const tab = read('components/member/MemberNumbers.tsx');
  it('the tab bar, the title and the first paint all say My Numbers', () => {
    expect(read('app/(member)/_layout.tsx')).toContain("['numbers', 'My Numbers', BookMarked]");
    expect(read('scripts/member-first-view.ts')).toContain("'My Numbers'"); expect(HOME_COPY.book.title).toBe('My Numbers');
  });
  it('your week first, then Playing, Tracking, Saved, with one button to add', () => {
    const at = ['<WeekCard />', '<PlayingSection', '<TrackingSection', '{N.saved}'].map(x => tab.indexOf(x));
    expect(at.every(i => i > 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect([HOME_COPY.mine.playing, HOME_COPY.mine.tracking, HOME_COPY.mine.saved]).toEqual(['PLAYING', 'TRACKING', 'SAVED']);
    expect(tab.match(/accessibilityLabel=\{N\.add\}/g)).toHaveLength(1);
  });
  it('the meters read the ladder; no limit is typed', () => {
    expect(HOME_COPY.mine.trackedFree(3, LADDER.trackedFree, LADDER.trackedPro)).toBe('3 of 3 tracked. Pro tracks 50.');
    expect(read('components/member/Tracked.tsx')).toContain('M.trackedFree(on, LADDER.trackedFree, LADDER.trackedPro)');
  });
  it('the old link lands on the tab, and nothing in the app still points at it', () => {
    expect(read('app/(member)/my-plays.tsx')).toContain("<Redirect href={'/numbers' as never} />");
    for (const f of ['MemberHome', 'MemberAccount', 'MemberNumbers', 'MemberPlays']) expect([f, read(`components/member/${f}.tsx`).includes('/my-plays')]).toEqual([f, false]);
  });
});

describe('note 3: where a sign-in lands', () => {
  it('a first-time member keeps the page link through the state pick', () => {
    expect(read('lib/memberSignedIn.ts')).not.toMatch(/=== null\) \{ takeNext/);
    expect(read('components/member/MemberAccount.tsx')).toContain("if (first === '1') { router.replace((takeNext() ?? MEMBER_HOME) as never); return; }");
  });
  it('a sign-in page opened with no address asked for forgets an older one; a used link keeps it', () => {
    expect(read('app/sign-in.tsx')).toContain("(typeof next === 'string' || !again)) rememberNext(typeof next === 'string' ? next : null)");
  });
  it('a sign-in that ran out in use is a return to Home; an address opened signed out is kept', () => {
    expect(read('components/member/MemberGate.tsx')).toContain("wasIn.current ? '/sign-in' : signInAddress(");
  });
  it('Pro is on: the first day, and only for a Facebook subscription', () => {
    const home = read('components/member/MemberHome.tsx');
    expect(home).toContain('a.pro && visits.days === 1'); expect(home).toContain("fbPro.source === 'facebook'"); expect(HOME_COPY.visit.proOn).toMatch(/^Pro is on/);
  });
});
