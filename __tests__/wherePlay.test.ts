/** LAUNCH-1 section 7b: the one "Where to play" link (Ledger 12/16 7:07 PM ET, operator's word). */
import fs from 'fs';
import path from 'path';
import { WHERE_PLAY_COPY, WHERE_PLAY_WORD_RULES, urlRefusal, wordsRefusal, wherePlayShown } from '@/constants/wherePlay';
import { COPY } from '@/console/copy';
import { JOIN_HOST, SEARCH_SITE_HOST } from '@/constants/searchSite';

// Our own hosts are built from the one constant, so this file never names them (check:search-site).
const OWN = SEARCH_SITE_HOST, TEST_HOST = SEARCH_SITE_HOST.replace('.com', '-web.pages.dev');
import { sampleApi } from '@/console/sample';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const walk = (dir: string): string[] => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e =>
  e.name === 'dist' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]) : [];
const MIGRATION = 'supabase/migrations/2026_12_17_launch1_s7b_where_to_play.sql';

describe('Where to play: the link', () => {
  it('the member copy and the server copy of the rules are the same bytes', () => {
    expect(read('constants/wherePlay.ts')).toBe(read('supabase/functions/_shared/wherePlay.ts'));
  });
  it('https only; a name or password in the link is refused', () => {
    expect(urlRefusal('https://play.example.com/')).toBeNull();
    expect(urlRefusal('https://play.example.com/go?ref=abc')).toBeNull();   // an affiliate link may carry its own code
    expect(urlRefusal('http://play.example.com/')).toMatch(/https/);
    expect(urlRefusal('javascript:alert(1)')).not.toBeNull();
    expect(urlRefusal('play.example.com')).not.toBeNull();
    expect(urlRefusal('https://user:pw@play.example.com/')).not.toBeNull();
    expect(urlRefusal('')).not.toBeNull();
  });
  it('a link to our own domains is refused', () => {
    for (const u of [`https://${OWN}/`, `https://www.${OWN}/pro/`, `https://${JOIN_HOST}/`, `https://${TEST_HOST}/`, `https://${OWN.toUpperCase()}`, 'https://abc.supabase.co/functions/v1/x'])
      expect([u, urlRefusal(u)]).toEqual([u, 'A link to our own site or app is refused.']);
  });
});

describe('Where to play: the button words', () => {
  it('the default words pass; R-B, win, bet, luck, price words are refused', () => {
    expect(WHERE_PLAY_COPY.wordsDefault).toBe('Where to play online');
    expect(wordsRefusal(WHERE_PLAY_COPY.wordsDefault)).toBeNull();
    for (const w of ['Win big here', 'Bet now', 'Your lucky place', 'Hot numbers', 'Overdue sets', 'Better odds', 'Only $1', 'Lottery tickets', 'Jackpot'])
      expect([w, wordsRefusal(w)]).not.toEqual([w, null]);
    expect(wordsRefusal('ab')).not.toBeNull();
    expect(wordsRefusal('Go to https://x.example.com')).not.toBeNull();
  });
  it('the button words keep their own strict list (the join page dropped the one it was copied from on 12/17; this one was not lifted)', () => {
    expect(WHERE_PLAY_WORD_RULES.map(w => w.rule)).toEqual(expect.arrayContaining(['no-lottery', 'no-pick', 'no-hit', 'no-win', 'no-bet', 'no-luck', 'no-jackpot', 'no-cash', 'r-b', 'no-price', 'no-pro', 'no-payment', 'no-member-count', 'no-three-digit-number', 'no-results']));
    expect(WHERE_PLAY_WORD_RULES.some(w => w.rule === 'no-play')).toBe(false);

  });
});

describe('Where to play: what members see', () => {
  it('nothing while off or missing; never a link that fails the rules', () => {
    expect(wherePlayShown(null)).toBeNull();
    expect(wherePlayShown([])).toBeNull();
    expect(wherePlayShown({ url: 'http://play.example.com/', words: 'Where to play online', paid: false })).toBeNull();
    expect(wherePlayShown({ url: `https://${OWN}/`, words: 'Where to play online', paid: false })).toBeNull();
    expect(wherePlayShown({ url: 'https://play.example.com/', words: 'Win here', paid: true })).toEqual({ url: 'https://play.example.com/', words: WHERE_PLAY_COPY.wordsDefault, paid: true });
  });
  it('the screen: one button at the top of the list and on every state; the availability line always, the paid line whenever paid', () => {
    const t = read('components/member/MemberHowToPlay.tsx');
    expect(t.match(/<WhereToPlay /g)).toHaveLength(2);
    expect(t).toContain('<Text style={s.small}>{WHERE_PLAY_COPY.availability}</Text>');
    expect(t).toContain('{w.paid ? <Text style={s.small}>{WHERE_PLAY_COPY.paidLine}</Text> : null}');
    expect(WHERE_PLAY_COPY.availability).toBe('Availability depends on the state you are in.');
    expect(WHERE_PLAY_COPY.paidLine).toBe('HitMaster may be paid if you use this link.');
  });
  it('member app only: never on the site, the join page, an email or a reel', () => {
    const outside = [...walk('site'), ...walk('join'), ...walk('docs').filter(f => /email|mail/i.test(f) && f.endsWith('.html')),
      ...walk('scripts').filter(f => /(^|\/)(reel|render|capture)[^/]*\.ts$/.test(f))].filter(f => /\.(ts|tsx|html)$/.test(f));
    expect(outside.length).toBeGreaterThan(20);
    for (const f of outside) { const t = read(f); expect([f, /wherePlay|WHERE_PLAY|where_to_play|Where to play|how-to-play/.test(t)]).toEqual([f, false]); }
    // the only server function that touches it is the operator's console door
    const fns = walk('supabase/functions').filter(f => f.endsWith('.ts') && !f.endsWith('_shared/wherePlay.ts') && /wherePlay|where_to_play|where_play/.test(read(f)));
    expect(fns).toEqual(['supabase/functions/console-pro/index.ts']);
  });
});

describe('Where to play: storage and the console', () => {
  it('the migration: one row, off by default, member read signed-in only, operator-only writes with a log row', () => {
    const m = read(MIGRATION);
    expect(m).toMatch(/is_on\s+boolean NOT NULL DEFAULT false/);
    expect(m).toMatch(/words\s+text NOT NULL DEFAULT 'Where to play online'/);
    expect(m).toContain('CHECK (NOT is_on OR url IS NOT NULL)');
    expect(m).toContain("REVOKE ALL ON public.where_to_play FROM PUBLIC, anon, authenticated;");
    expect(m).toContain('GRANT EXECUTE ON FUNCTION public.member_where_to_play() TO authenticated, service_role;');
    expect(m).toMatch(/console_where_to_play_set[\s\S]*console_require_operator[\s\S]*A reason is required[\s\S]*where_to_play_own_host[\s\S]*INSERT INTO public\.operator_log/);
    expect(m).toMatch(/member_where_to_play[\s\S]*auth\.uid\(\) IS NOT NULL AND w\.is_on/);
  });
  it('console-pro checks the link and the words before it writes', () => {
    const f = read('supabase/functions/console-pro/index.ts');
    expect(f).toContain("import { urlRefusal, wordsRefusal } from '../_shared/wherePlay.ts';");
    expect(f).toContain("where_play_set: wherePlaySet,");
  });
  it('the console: a HOW TO PLAY tab, every save needs a reason and leaves a log row; a bad link is refused', async () => {
    expect(COPY.sections.howto).toBe('How to play');   // CONSOLE-3: a section of Results
    expect(COPY.log.action.where_to_play_changed).toBeTruthy();
    const api = sampleApi(Date.parse('2026-12-17T15:00:00Z'));
    expect(await api.wherePlay()).toMatchObject({ url: null, on: false, paid: false, words: 'Where to play online' });
    await expect(api.wherePlaySet({ url: 'https://play.example.com/', words: 'Where to play online', on: true, paid: true }, '')).rejects.toThrow('A reason is required.');
    await expect(api.wherePlaySet({ url: `https://${JOIN_HOST}/`, words: 'Where to play online', on: true, paid: false }, 'test')).rejects.toThrow(/own site/);
    await expect(api.wherePlaySet({ url: '', words: 'Where to play online', on: true, paid: false }, 'test')).rejects.toThrow();
    const r = await api.wherePlaySet({ url: 'https://play.example.com/', words: 'Where to play online', on: true, paid: true }, 'partner link');
    expect(r).toMatchObject({ on: true, paid: true, changed_by: 'SAMPLE00' });
    expect(api.writes.at(-1)).toEqual({ action: 'where_to_play_changed', target: '', reason: 'partner link' });
  });
});
