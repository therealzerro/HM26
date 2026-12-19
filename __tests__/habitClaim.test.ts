/**
 * Ledger 12/17 11:40 AM: "before the draw" is said of today's board only, never of every day. The site, the join page and the emails
 * pass it in their own lints (site/lint.ts); this is the web app, whose words have no lint of their own.
 */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { HABIT_BEFORE_DRAW, NO_MORNING_NO_START } from '@/lib/social/brandLint';
import { lintText } from '@/site/lint';

const root = path.join(__dirname, '..');
it('the web app never says every day\'s board is there before the draw, every morning, or since a date', () => {
  const files = execSync("git ls-files 'constants/member*.ts' 'constants/plainLines.ts' 'constants/lead*.ts' 'constants/bestBoardCopy.ts' 'constants/homeGradedCopy.ts' 'constants/myStatesCopy.ts' 'constants/openTimes.ts' 'components/member/*.tsx' 'app/(member)/*.tsx' app/sign-in.tsx app/auth-callback.tsx", { cwd: root }).toString().trim().split('\n');
  expect(files.length).toBeGreaterThan(20);
  for (const f of files) {
    const words = [...fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map(m => m[1] ?? m[2] ?? m[3] ?? m[4]);
    for (const w of words) for (const { re } of [HABIT_BEFORE_DRAW, NO_MORNING_NO_START]) { re.lastIndex = 0; expect([f, re.exec(w)?.[0] ?? null]).toEqual([f, null]); }
  }
});
it('the site\'s lint stops it, and lets today\'s board through', () => {
  expect(lintText('/', 'body', 'Every board, every morning, before the draw.').map(f => f.rule)).toContain('no-habit-before-draw');
  for (const t of ['We post six every morning.', 'In your inbox each morning.', 'On the record since Apr 9, 2026']) expect(lintText('/', 'body', t).map(f => f.rule)).toContain('no-morning-no-start-date');
  // a count must say which draws it covers: the state pages' two sentences stay (the rule stopped the live site build on 12/19)
  for (const t of ['Since April 9, 2026, in any order: 65 of the 90 doubles and 4 of the 10 triples have been drawn.', '482 was drawn on Dec 2. It is not on record here before that, in any order, since April 9, 2026.']) expect(lintText('/', 'body', t)).toEqual([]);
  expect(lintText('/', 'body', "Today's board was posted before the draw.")).toEqual([]);
});

it('BRIEF-2: the app, the emails and the site\'s questions name no start date (his word: "the full history")', () => {
  const { readFileSync, readdirSync } = jest.requireActual('fs') as typeof import('fs'), { join } = jest.requireActual('path') as typeof import('path'), root = join(__dirname, '..');
  const walk = (d: string): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const said = ['app', 'components', 'constants', 'lib', 'site', 'join'].flatMap(walk).filter(f => /\b(?:April|Apr\.?) 9\b/.test(readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, '')));
  expect(said).toEqual([]);
});
