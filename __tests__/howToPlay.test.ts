/** LAUNCH-1 section 7: How to play (member app only). */
import fs from 'fs';
import path from 'path';
import { HOW_COPY, howToPlay, howToPlayAll, howToPlayFor, mayOpen } from '@/lib/howToPlay';
import { STREAMS } from '@/site/streams';
import { HOW_TO_PLAY_READ } from '@/constants/howToPlayRead';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const walk = (dir: string): string[] => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e =>
  e.name === 'dist' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]) : [];

describe('How to play', () => {
  it('one screen for every graded stream', () => {
    expect(howToPlayAll().map(h => h.code)).toEqual(STREAMS.map(s => s.code));
  });
  it('Free opens only the member\'s own state; Pro opens every state; no state = none for Free', () => {
    expect(mayOpen(false, 'FL', 'FL')).toBe(true);
    expect(mayOpen(false, 'FL', 'GA')).toBe(false);
    expect(mayOpen(false, null, 'FL')).toBe(false);
    for (const s of STREAMS) expect(mayOpen(true, null, s.code)).toBe(true);
    expect(howToPlayFor('XX')).toBeNull();
    expect(howToPlayFor(null)).toBeNull();
  });
  it('the one outside link is an https address with no query or fragment (no tracking, no affiliate)', () => {
    for (const h of howToPlayAll()) if (h.url) {
      expect(h.url).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^?#\s]*)?$/i);
      expect(h.url).not.toMatch(/lotterypost|lotteryusa|lottery\.net|affiliate|ref=|utm_/i);
    }
  });
  it('play types show only when read on the lottery\'s own site, and never where its terms bar automated reading', () => {
    const st = STREAMS[0];
    expect(howToPlay(st, {}).plays).toBeNull();
    expect(howToPlay(st, { [st.code]: { url: null, home: null, playTypes: ['Straight', 'Box'], read: false, termsBarAutomated: false } }).plays).toBeNull();
    expect(howToPlay(st, { [st.code]: { url: null, home: null, playTypes: ['Straight', 'Box'], read: true, termsBarAutomated: true } }).plays).toBeNull();
    expect(howToPlay(st, { [st.code]: { url: 'https://example.org/game?x=1', home: null, playTypes: ['Straight', 'Box'], read: true, termsBarAutomated: false, secondRead: 'match' } })).toMatchObject({ plays: ['Straight', 'Box'] });
    expect(howToPlay(st, { [st.code]: { url: 'https://example.org/game?x=1', home: null, playTypes: null, read: true, termsBarAutomated: false } }).url ?? '').not.toContain('?');
  });
  it('names show only where the second, separate read matched letter for letter (Ledger 12/16 7:06 PM)', () => {
    const st = STREAMS[0];
    const row = { url: null, home: null, playTypes: ['Straight', 'Box'], read: true, termsBarAutomated: false };
    expect(howToPlay(st, { [st.code]: row }).plays).toBeNull();
    expect(howToPlay(st, { [st.code]: { ...row, secondRead: 'mismatch' } }).plays).toBeNull();
    expect(howToPlay(st, { [st.code]: { ...row, secondRead: 'unreadable' } }).plays).toBeNull();
    const shown = howToPlayAll().filter(h => h.plays).map(h => h.code).sort();
    expect(shown).toEqual(Object.entries(HOW_TO_PLAY_READ).filter(([, r]) => r.secondRead === 'match').map(([c]) => c).sort());
    expect(shown).toHaveLength(21);
    for (const c of ['AR', 'WA', 'WI']) expect(shown).not.toContain(c);
  });
  it('no prize amount, price, odds or win word anywhere in its words or its read table', () => {
    // shown text only: the lottery's own address is opened, not shown (Washington's own path holds a word we never print)
    const text = JSON.stringify(HOW_COPY) + JSON.stringify(Object.values(HOW_TO_PLAY_READ).map(r => r.playTypes)) + read('components/member/MemberHowToPlay.tsx').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(text).not.toMatch(/\$\s?\d|\d+\s?(dollars|cents)|\bodds\b|\bwin(s|ner|ning)?\b|jackpot|lucky|guarantee/i);
    expect(JSON.stringify(HOW_COPY)).toContain('18 and over');
  });
  it('never on a public page, the join host or an email: the route is member-only', () => {
    expect(fs.existsSync(path.join(root, 'app/(member)/how-to-play.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'app/(tabs)/how-to-play.tsx'))).toBe(false);
    const outside = [...walk('site'), ...walk('join'), ...walk('docs').filter(f => /email|mail/i.test(f) && f.endsWith('.html')), ...walk('supabase/functions')].filter(f => /\.(ts|tsx|html)$/.test(f));
    for (const f of outside) { const t = read(f); expect([f, /how-to-play|howToPlay|HOW_COPY/.test(t)]).toEqual([f, false]); }
  });
  it('the Pro sheet lists it, and More and Profile open it', () => {
    expect(read('constants/ladder.ts')).toContain('how to play in every state');   // CTA-2 item 1: the sheet's lines live in the ladder
    expect(read('components/member/MemberHome.tsx')).toContain("go('/how-to-play')");
    expect(read('components/member/MemberAccount.tsx')).toContain("go('/how-to-play')");
  });
});
