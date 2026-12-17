/** CTA-2 (Ledger 12/16 11:13 PM ET), items 1, 2, 3 and 5: the ladder, the moments the Pro sheet opens, one filled button per page. */
import fs from 'fs';
import path from 'path';
import { LADDER, PRO_LADDER_LINES } from '@/constants/ladder';
import { REACHES, reachTop, type LadderFacts } from '@/lib/ladder';
import { drawnAlerts, type Tracked } from '@/lib/memberTracked';
import { PRO_WEEK_TIMELINE } from '@/constants/plainLines';
import { buildSite } from '@/site/build';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const SQL = read('supabase/migrations/2026_12_17_cta2_ladder.sql');
const fixtures = path.join(root, 'site/fixtures/sample.json');

describe('the ladder', () => {
  it('one config file, one server check: the two say the same', () => {
    const m = /FUNCTION public\.member_ladder\(\)[\s\S]*?SELECT '(\{[^']*\})'::jsonb/.exec(SQL)!;
    expect(JSON.parse(m[1])).toEqual({ log_days: LADDER.logDays, tracked_free: LADDER.trackedFree, tracked_pro: LADDER.trackedPro, search_days: LADDER.searchDays, trial_days: LADDER.trialDays });
  });
  it('the server reads its own limits from that one place', () => {
    for (const k of ['log_days', 'tracked_free', 'tracked_pro', 'search_days', 'trial_days']) expect(SQL).toContain(`public.member_ladder() ->> '${k}'`);
  });
  it('older plays are kept, not deleted: nothing in the migration deletes a play', () => { expect(SQL).not.toMatch(/DELETE FROM public\.member_plays/); });
  it('the Pro sheet: the log, tracked numbers, search, then the boards', () => {
    const at = ['Your log', 'Your tracked numbers', 'Search', 'All three boards'].map(x => PRO_LADDER_LINES.findIndex(l => l.startsWith(x)));
    expect(at).toEqual([0, 1, 2, 3]);
    expect(PRO_LADDER_LINES.join(' ')).not.toMatch(/likel|chance|odds|\bwin|\bhits?\b|lucky|\b18 numbers\b/i);
  });
  it('the timeline follows the one switch (7 days now)', () => {
    expect(LADDER.trialDays).toBe(7);
    expect([...PRO_WEEK_TIMELINE]).toEqual(['Today: every Pro tool opens.', 'Day 6: we remind you.', 'Day 7: Pro ends by itself.', 'No card, nothing to cancel.']);
  });
});

describe('the moment of reaching for a tool', () => {
  const f: LadderFacts = { plays_week: 9, week_state: 'NC', week_state_n: 9, plays_kept: 4, tracked: 3, home: 'NC' };
  it('the line carries the member\'s own counts', () => {
    expect(reachTop('log', f)).toEqual({ line: 'You logged 9 plays in North Carolina this week. Keep your log going.', button: 'Keep my log going' });
    expect(reachTop('log', { ...f, week_state_n: 5 }).line).toBe('You logged 9 plays this week. Keep your log going.');   // plays in two states: the whole week, no state named
    expect(reachTop('log', { ...f, plays_week: 0, week_state: null, week_state_n: null }).line).toBe('4 plays older than 7 days are kept on your log. Pro opens them.');
    expect(reachTop('track', f)).toEqual({ line: 'You track 3 numbers in North Carolina. Pro tracks up to 50, in every state.', button: 'Track this number too' });
    expect(reachTop('search_state', f).button).toBe('Search every state');
  });
  it('no count known: no count said', () => { for (const r of REACHES) expect(reachTop(r, null).line).not.toMatch(/You logged|undefined|null|NaN/); });
  it('never after a miss or a near miss: the facts hold no grade, and no line names one', () => {
    const facts = SQL.slice(SQL.indexOf('FUNCTION public.member_ladder_facts'), SQL.indexOf('FUNCTION public.member_personal_counts'));
    expect(facts).not.toMatch(/grade|histories|result_digits/);
    for (const r of REACHES) expect(reachTop(r, f).line).not.toMatch(/match|miss|close|almost|drawn/i);
  });
  it('only a tap opens it: no timer or effect calls the sheet', () => {
    for (const x of fs.readdirSync(path.join(root, 'components/member')).filter(n => n.endsWith('.tsx'))) {
      const s = read(`components/member/${x}`);
      expect([x, /useEffect\([^;]*(openPro|reach)\(/.test(s)]).toEqual([x, false]);
      expect([x, /setTimeout\([^;]*(openPro|reach)\(/.test(s)]).toEqual([x, false]);
    }
  });
});

describe('tracked numbers', () => {
  const t = (o: Partial<Tracked>): Tracked => ({ id: 'a', digits: '580', jurisdiction: 'FL', since: '', active: true, draws: [], ...o });
  const d = { date: '2026-12-16', stream: 'FL', session: 'evening' as const, digits: '058' };
  it('a paused number says nothing; one draw is one line even when tracked twice', () => {
    expect(drawnAlerts([t({ active: false, draws: [d] })])).toEqual([]);
    const a = drawnAlerts([t({ draws: [d] }), t({ id: 'b', jurisdiction: null, draws: [d, { ...d, date: '2026-12-17', digits: '580' }] })]);
    expect(a.map(x => [x.draw.date, x.exact, x.place])).toEqual([['2026-12-17', true, 'Florida'], ['2026-12-16', false, 'Florida']]);
  });
});

describe('item 5, one filled button', () => {
  it.each([true, false])('every page of the site (offer window open: %s)', open => {
    const r = buildSite({ fixtures, samples: true, proWeek: { open, ends_at: null } });
    expect(r.findings).toEqual([]);
    for (const [f, h] of Object.entries(r.files) as [string, string][]) {
      if (!f.endsWith('.html')) continue;
      const page = h.replace(/<div class="sticky[\s\S]*?<\/div>/, '');   // the bar shows only while the page's own button is off screen
      const filled = [...page.matchAll(/<(?:a|button)\b[^>]*class="([^"]*)"/g)].map(m => m[1].split(' ')).filter(c => c.includes('btn') && !c.includes('o'));
      expect([f, filled.length <= 1]).toEqual([f, true]);
      expect([f, (/<div class="sticky[\s\S]*?<\/div>/.exec(h)?.[0].match(/class="btn/g) ?? []).length <= 1]).toEqual([f, true]);
    }
  });
});
