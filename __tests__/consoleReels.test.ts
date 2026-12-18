/** CONSOLE-REELS-1 part A (Ledger 12/18 10:45 AM): the console's Reels section. The database's rules are checked by scripts/console-media-check/check.sh. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { REEL_KIND_AUDIENCE } from '../constants/reelKinds';
import { COPY as C } from '../console/copy';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const app = read('console/app.ts'), part = app.slice(app.indexOf('async function reelsTab'), app.indexOf('/** PRO-WEEK-1: Pro weeks started, ended,'));

it('every kind there is has a name and its room', () => {
  const room = (kind: string) => (kind.endsWith('_pro') ? 'pro' : kind.endsWith('_public') ? 'public' : 'free');
  expect(app).toContain("kind.endsWith('_pro') ? 'pro' : kind.endsWith('_public') ? 'public' : 'free'");
  for (const [kind, who] of Object.entries(REEL_KIND_AUDIENCE)) { expect([kind, room(kind)]).toEqual([kind, who]); expect([kind, typeof C.reels.kind[kind]]).toEqual([kind, 'string']); }
});
it('the caption is copied as stored: nothing trims or changes it', () => {
  expect(part).toContain('navigator.clipboard.writeText(text)'); expect(part).not.toMatch(/\.trim\(|caption\.replace|caption_pro\.replace/);
});
it('it posts nothing, tells Google nothing, and runs no timer but the button word', () => {
  expect(part).not.toMatch(/facebook|analytics|gtag|fetch\(|setInterval/i); expect((part.match(/setTimeout/g) ?? []).length).toBe(1);
  expect([...new Set([...part.matchAll(/api\.(\w+)/g)].map(m => m[1]))].sort()).toEqual(['reelFile', 'reelPosted', 'reels']);
});
it('the server takes a day or nothing, and an id with yes or no; captions are never logged', () => {
  const fn = read('supabase/functions/console-pro/index.ts');
  expect(fn).toContain("['console_reels', { p_day: b.day }]"); expect(fn).toContain("typeof b.on === 'boolean' ? ['console_reel_posted'"); expect(fn).not.toMatch(/console\.(log|error|warn)\([^)]*caption/);
});
