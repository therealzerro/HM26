/** 12/18: every reel stopped at its last step, because a shared file had begun to load the app's sign-in file, which needs the phone app. */
import { execFileSync } from 'child_process';
import { join } from 'path';

it('the reel tools load under plain Node', () => {
  const root = join(__dirname, '..');
  for (const f of ['reel-web-board', 'reel-web-line'])
    expect(execFileSync('npx', ['tsx', '-e', `import('./scripts/${f}').then(() => console.log('loaded'))`], { cwd: root, encoding: 'utf8' }).trim()).toMatch(/loaded$/);
}, 60_000);
