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
