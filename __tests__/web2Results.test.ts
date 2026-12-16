/**
 * WEB-2 section 1 (Ledger 12/16 1:36 PM): on the all-states page the day and ONE Filter button share a line, every filter and
 * display choice is inside the Filter sheet, the video card is below the table, and our accounts are in the More menu, not on Slates.
 * Read from the source: these are placement rules, not behaviour a render test here could reach.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const all = read('components/member/MemberResultsAll.tsx');
const tableAt = all.indexOf('{tableRows.map(');
const sheetAt = all.indexOf('<Modal transparent visible={filtering}');

describe('WEB-2 section 1', () => {
  it('the filters and display choices are only in the Filter sheet', () => {
    expect(sheetAt).toBeGreaterThan(0);
    for (const t of ['check(R.checks.us', 'check(R.checks.compact', '<SortSwitch', "(['doubles', 'triples', 'multi'] as Chip[])", 'R.chipMatches']) {
      expect(all.indexOf(t)).toBeGreaterThan(sheetAt);
    }
  });
  it('the board strip, the legend and the video card come after the table', () => {
    expect(tableAt).toBeGreaterThan(0);
    for (const t of ['<MatchLegend />', '{anyBoard ? (', '<VideoCard />']) expect(all.indexOf(t)).toBeGreaterThan(tableAt);
  });
  it('our accounts are in the More menu and on Profile, and not on Slates', () => {
    expect(read('components/member/MemberHome.tsx')).toMatch(/<FollowRows pro=\{pro\} \/>/);
    expect(read('components/member/MemberAccount.tsx')).toMatch(/<FollowRows/);
    expect(read('components/member/MemberSlates.tsx')).not.toMatch(/FollowRows|SocialIconRow|SOCIAL\b/);
  });
});

describe('WEB-2 section 2: Home order', () => {
  const home = read('components/member/MemberHome.tsx');
  const at = (t: string) => { const i = home.indexOf(t); expect([t, i > 0]).toEqual([t, true]); return i; };
  it('matches, yesterday graded, Triple banner, the six cards, the 30-day chart, the video, then the Pro offer for Free', () => {
    const order = ['<Ticker lines={ticker}', '<MatchStrip rows={dayMatches}', '<SawYesterday ', '<TripleBanner ', 'ZK6 SIGNALS — the board', '<EnergySparkline ', '<VideoCard />', '<ProBlock origin="home" />'].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('no total of matches and no average score at the top of Home', () => {
    expect(home).not.toMatch(/MATCHES TODAY|MATCH TODAY|AVG ZK6 SCORE|useCountUp/);
  });
});

describe('Ledger 12/16 5:52 PM: Home review fixes', () => {
  const fs = require('fs'), path = require('path');
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  it('no floating Check button on the member screens: Check sits in the header, so no line is ever under it', () => {
    for (const f of ['components/member/MemberHome.tsx', 'components/member/MemberSlates.tsx']) {
      expect(read(f)).not.toMatch(/<HeatCheckFAB/);
      expect(read(f)).toMatch(/onPress=\{go\('\/check'\)\}/);
    }
  });
  it("yesterday's card on Home is the tiles only, one board at a time on a phone; the art stays in the Pro sheet", () => {
    const home = read('components/member/MemberHome.tsx'), saw = read('components/member/ProSaw.tsx');
    expect(home).toMatch(/onSeePro=\{\(\) => openPro\('board'\)\} compact oneAtATime=\{!wide\}/);
    expect(saw).toMatch(/return compact \? grid : <AnchorFrame>\{grid\}<\/AnchorFrame>/);
    // default board: the one with a straight match, else the first (Midday)
    expect(saw).toMatch(/m\.match_type === 'straight'\)\) \?\? scopes\[0\]/);
  });
});
