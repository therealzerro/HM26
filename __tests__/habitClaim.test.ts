/**
 * Ledger 12/17 11:40 AM: "before the draw" is said of today's board only, never of every day. The site, the join page and the emails
 * pass it in their own lints (site/lint.ts); this is the web app, whose words have no lint of their own.
 */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { HABIT_BEFORE_DRAW } from '@/lib/social/brandLint';
import { lintText } from '@/site/lint';

const root = path.join(__dirname, '..');
it('the web app never says every day\'s board is there before the draw', () => {
  const files = execSync("git ls-files 'constants/member*.ts' 'constants/plainLines.ts' 'components/member/*.tsx' 'app/(member)/*.tsx' app/sign-in.tsx app/auth-callback.tsx", { cwd: root }).toString().trim().split('\n');
  expect(files.length).toBeGreaterThan(20);
  for (const f of files) {
    const words = [...fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map(m => m[1] ?? m[2] ?? m[3] ?? m[4]);
    for (const w of words) { HABIT_BEFORE_DRAW.re.lastIndex = 0; expect([f, HABIT_BEFORE_DRAW.re.exec(w)?.[0] ?? null]).toEqual([f, null]); }
  }
});
it('the site\'s lint stops it, and lets today\'s board through', () => {
  expect(lintText('/', 'body', 'Every board, every morning, before the draw.').map(f => f.rule)).toContain('no-habit-before-draw');
  expect(lintText('/', 'body', "Today's board was posted before the draw.")).toEqual([]);
});
