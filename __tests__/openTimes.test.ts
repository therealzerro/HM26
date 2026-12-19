/** WEBAPP-UI-3 items 7 and 8 (Ledger 12/18): one source for when a board opens; the date on every "Posted" line. */
import fs from 'fs';
import path from 'path';
import { FREE_MINUTES, FREE_NEXT_DAY, FREE_TIME, isOpenTo, OPEN_TIMES, opensAt, PRO_TIME, type OpenScope, type OpenTier } from '@/constants/openTimes';
import { postedLine } from '@/lib/memberMatch';
import { tickerLines, type TickerAsk } from '@/lib/memberTicker';
import { RELEASE } from '@/site/config';

const root = path.join(__dirname, '..'), read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
/** Comments may name a time; code may not. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

/** Clock times that are not a board's opening: lines that name one to catch it. */
const LINE_OK: [string, RegExp][] = [['scripts/sweep-static.ts', /a clock time said of a past board/], ['lib/mail1.ts', /\bwas: 'opened to Pro/]];   // two checks that name the old words to catch them

describe('when a board opens', () => {
  it('is one table, the same in the app, on the server and in the database', () => {
    expect([FREE_TIME, PRO_TIME]).toEqual([{ allday: '9:30 AM', midday: '5:00 PM', evening: '9:30 AM' }, '8:30 AM']);
    expect([FREE_MINUTES, FREE_NEXT_DAY]).toEqual([{ allday: 570, midday: 1020, evening: 570 }, { allday: false, midday: false, evening: true }]);
    expect(read('supabase/functions/_shared/openTimes.ts')).toBe(read('constants/openTimes.ts'));
    expect(RELEASE).toBe(OPEN_TIMES.free);
    const sql = fs.readdirSync(path.join(root, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort().map(f => read(`supabase/migrations/${f}`)).filter(s => /FUNCTION public\.board_opens_at\(/.test(s)).pop()!;
    const fn = /FUNCTION public\.board_opens_at[\s\S]*?\$\$([\s\S]*?)\$\$/.exec(sql)![1];
    for (const [tier, boards] of Object.entries(OPEN_TIMES)) for (const [sc, r] of Object.entries(boards))
      expect([tier, sc, new RegExp(`'${tier} ${sc}' +THEN \\(\\(p_date ${r.dayOffset ? `\\+ ${r.dayOffset}` : ' *'} *\\) \\+ time '${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}'\\) AT TIME ZONE 'America/New_York'`).test(fn)]).toEqual([tier, sc, true]);
  });
  it('opens to each tier on the minute: closed one minute before, open one minute after', () => {
    const at: Record<string, string> = { 'pro allday': '2026-12-20T13:30:00Z', 'pro midday': '2026-12-20T13:30:00Z', 'pro evening': '2026-12-20T13:30:00Z', 'free allday': '2026-12-20T14:30:00Z', 'free midday': '2026-12-20T22:00:00Z', 'free evening': '2026-12-21T14:30:00Z' };
    for (const [k, v] of Object.entries(at)) { const [t, sc] = k.split(' ') as [OpenTier, OpenScope], ms = Date.parse(v); expect([k, opensAt(t, '2026-12-20', sc), isOpenTo(t, '2026-12-20', sc, ms - 60_000), isOpenTo(t, '2026-12-20', sc, ms + 60_000)]).toEqual([k, ms, false, true]); }
    expect(new Date(opensAt('free', '2027-03-13', 'evening')).toISOString()).toBe('2027-03-14T13:30:00.000Z');   // the clocks change that night
  });
  it('is typed nowhere else a subscriber reads', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) { if (!/admin|dist|assets|fixtures|out$/.test(e.name)) walk(f); } else if (/\.tsx?$/.test(e.name)) files.push(f); } };
    for (const d of ['site', 'join', 'components/member', 'app/(member)']) walk(d);
    files.push(...['constants', 'lib'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => /^(member|phoneMember|home|ladder|triple|plain|lead|mail|pro|my)/i.test(f) && /\.tsx?$/.test(f)).map(f => `${d}/${f}`)), 'lib/social/briefWebApp.ts');
    expect(files.length).toBeGreaterThan(90);
    for (const f of files) expect([f, code(f).match(/\b(?:8:30|9:30|8:45|4:30|5:00) ?[AP]M\b|\b(?:[89] \* 60 \+ (?:30|45)|1[67] \* 60(?: \+ 30)?)\b/g)]).toEqual([f, null]);
  });
  it('is typed nowhere at all: app, phone app, site, join, record, console, emails, captions, briefs, reels, functions', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) { if (!/^(dist|assets|fixtures|out|node_modules|research|backtest)$/.test(e.name)) walk(f); } else if (/\.(tsx?|json|html)$/.test(e.name) && !/\.gen\./.test(e.name)) files.push(f); } };
    for (const d of ['app', 'components', 'hooks', 'lib', 'constants', 'site', 'join', 'console', 'scripts', 'supabase/functions']) walk(d);
    expect(files.length).toBeGreaterThan(300);
    const found: string[] = [];
    for (const f of files) if (!/(^|\/)openTimes\.ts$/.test(f)) for (const [i, l] of code(f).split('\n').entries())
      for (const m of l.matchAll(/\b(?:8:30|8:4[56]|9:30) ?AM\b|\b(?:4:30|5:00) ?PM\b|\b0?8:(?:30|4[56])\b(?! ?PM)|\b(?:8 \* 60 \+ (?:30|4[56])|9 \* 60 \+ 30|16 \* 60 \+ 30|17 \* 60)\b|\bm\((?:8, 30|8, 45|16, 30|17, 0)\)/g)) if (!LINE_OK.some(([g, re]) => g === f && re.test(l))) found.push(`${f}:${i + 1} ${m[0]}`);
    expect(found).toEqual([]);
  });
  it('before 8:30 a Pro member is told when today\'s boards open, stored or not; after it, tomorrow\'s', () => {
    const board = (scope: string) => ({ slate_date: '2026-12-18', scope, rank: 1, posted_order: '123', board_set_at: '2026-12-18T06:01:00Z' }) as never;
    const a = (o: Partial<TickerAsk>): TickerAsk => ({ pro: true, today: '2026-12-18', now: Date.parse('2026-12-18T11:00:00Z'), matches: [{ slate_date: '2026-12-17', scope: 'allday', rank: 1, posted_order: '123', jurisdiction: 'FL', session: 'midday', result_digits: '123', match_type: 'straight' }, { slate_date: '2026-12-17', scope: 'allday', rank: 2, posted_order: '456', jurisdiction: 'GA', session: 'midday', result_digits: '456', match_type: 'straight' }] as never, boards: [], times: [], states: [], results: [], triples: [], ...o });
    for (const boards of [[], [board('allday')]]) expect(tickerLines(a({ boards })).pop()!.text).toBe("Today's boards open at 8:30 AM"); expect(tickerLines(a({ now: Date.parse('2026-12-18T13:31:00Z') })).pop()!.text).toBe("Tomorrow's boards open at 8:30 AM");
  });
});

describe('the "Posted" line', () => {
  it('from 12/20: a board stored overnight is posted when it opens to Pro, a late one when it was stored', () => {
    const b = (slate_date: string, at: string) => ({ slate_date, scope: 'allday', board_set_at: at }) as never;
    expect(postedLine(b('2026-12-20', '2026-12-20T06:01:00Z'), [])).toBe('Posted Sun, Dec 20 · 8:30 AM ET');
    expect(postedLine(b('2026-12-20', '2026-12-20T13:50:00Z'), [])).toBe('Posted Sun, Dec 20 · 8:50 AM ET');
  });
  it('carries the day it was stored, Eastern, even when that is the evening before', () => {
    const b = (at: string) => ({ slate_date: '2026-12-18', scope: 'allday', board_set_at: at }) as never;
    expect(postedLine(b('2026-12-18T06:01:00Z'), [])).toBe('Posted Fri, Dec 18 · 1:01 AM ET');
    expect(postedLine(b('2026-12-18T04:50:00Z'), [])).toBe('Posted Thu, Dec 17 · 11:50 PM ET');
    expect(postedLine(b('2026-12-18T15:01:00Z'), null)).toBeNull();   // after 8:30 AM and not known to be on time = no time at all, as before
  });
  it('is the only way Home, Slates and the wide screen print it', () => {
    for (const f of ['MemberHome', 'MemberSlates', 'Wide']) { expect([f, /postedLine\(/.test(read(`components/member/${f}.tsx`))]).toEqual([f, true]); expect([f, /`Posted \$/.test(code(`components/member/${f}.tsx`))]).toEqual([f, false]); }
  });
});
