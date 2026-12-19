/** CONSOLE-REELS-1 part A (Ledger 12/18 10:45 AM): the console's Reels section. The database's rules are checked by scripts/console-media-check/check.sh. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { REEL_KIND_AUDIENCE } from '../constants/reelKinds';
import { COPY as C } from '../console/copy';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const app = read('console/app.ts'), part = app.slice(app.indexOf('async function reelsTab'), app.indexOf('/** PRO-WEEK-1: Pro weeks started, ended,'));
const run = app.slice(app.indexOf('async function reelRunCard'), app.indexOf('/** A phone that can hand'));

// REEL-LABELS-1 (the operator, 12/19 4:30 AM): board and tier in the title, and no two cards that read the same.
it('every kind there is has its own title, with Free or Pro in it where there is one', () => {
  const t = C.reels.kind, kinds = [...Object.keys(REEL_KIND_AUDIENCE), 'brief_pro', 'brief_free'];   // BRIEF-2: the two briefs have titles too, for the revenue card
  expect(Object.keys(t).sort()).toEqual([...kinds].sort()); expect(new Set(Object.values(t)).size).toBe(kinds.length);
  for (const [b, B] of [['allday', 'All-Day'], ['midday', 'Midday'], ['evening', 'Evening']]) for (const [r, T] of [['free', 'Free'], ['pro', 'Pro']]) expect(t[`${b}_${r}`]).toBe(`${B} ${T}`);
  expect(C.reels.brief).toEqual({ pro: 'Pro brief', free: 'Member brief' }); expect(part).toContain('R.kind[r.kind]');
});
it('the caption is copied as stored: nothing trims or changes it', () => {
  expect(part).toContain('navigator.clipboard.writeText(text)'); expect(part).not.toMatch(/\.trim\(|caption\.replace|caption_pro\.replace/);
});
it('it posts nothing, tells Google nothing, and runs no timer but the button word', () => {
  expect(part).not.toMatch(/facebook|analytics|gtag|fetch\(|setInterval/i); expect(part.match(/setTimeout/g)!.length).toBe(8);   // the look at the teaser's time, the button word on a reel and on a brief, part B's look at a run that is going (its type, an answered and an unanswered look), and the wait before a card's file is fetched (one line, and its type)
  expect([...new Set([...part.matchAll(/api\.(\w+)/g)].map(m => m[1]))].sort()).toEqual(['boardTeaser', 'fileAt', 'reelFile', 'reelMiddayStart', 'reelPosted', 'reelRun', 'reelRunStart', 'reels', 'teaserState']);
});
it('the server takes a day or nothing, and an id with yes or no; captions are never logged', () => {
  const fn = read('supabase/functions/console-pro/index.ts');
  expect(fn).toContain("['console_reels', { p_day: b.day }]"); expect(fn).toContain("typeof b.on === 'boolean' ? ['console_reel_posted'"); expect(fn).not.toMatch(/console\.(log|error|warn)\([^)]*caption/);
});

it('part B: one press asks once; the run is looked at only while it is going and the card is on the screen', () => {
  expect(run).toContain('if (going) nextLook.set(box, setTimeout(again, 30_000));'); expect(run).toContain('if (box.isConnected)'); expect(run.match(/api\.reelRunStart\(/g)!.length).toBe(1); for (const n of ['reelRunStart', 'reelMiddayStart']) expect(run).toMatch(new RegExp(`press\\(\\{[^\\n]*start: \\(\\) => api\\.${n}\\(`)); expect(run.match(/confirmBox\(/g)!.length).toBe(1);   // both ask once, through `press`
  expect(C.reels.run.ask.replace('{n}', '60')).toBe("Assemble today's reels? This takes about 60 minutes.");
});
it('part B: every stage the runner can end in has plain words', () => {
  const ci = read('scripts/assemble/ci.sh'); for (const s of ['dispatch', 'silent', ...[...ci.matchAll(/^\s+stage ([a-z]+)/gm)].map(m => m[1])]) expect([s, typeof C.reels.run.why[s]]).toEqual([s, 'string']);
});
