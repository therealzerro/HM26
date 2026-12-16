/** OPS-13 — the console's upload job (Ledger 2026-12-16 10:31 AM, item 4). */
import fs from 'fs';
import path from 'path';

const job = fs.readFileSync(path.join(__dirname, '../.github/workflows/console-deploy.yml'), 'utf8');
const yaml = job.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');

it('started by hand only, and it never makes a project or uploads to a second address', () => {
  expect(yaml).toContain('workflow_dispatch:');
  expect(yaml).not.toMatch(/schedule:|cron|\bpush:|pull_request|project create|preview/);
  expect(yaml).toContain('vars.CONSOLE_PAGES_PROJECT');
  expect(job).not.toMatch(/pages\.dev|https?:\/\//);          // the console's address is not written in a public repo
});
it('tests, build and checks come before the upload; no private key is handed in', () => {
  const at = ['npx jest', 'console:build', 'check-member-build.sh console/dist', 'pages deploy console/dist'].map(x => yaml.indexOf(x));
  expect(at.every(i => i > 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at);
  for (const t of yaml.match(/__tests__\/\w+\.test\.ts/g)!) expect(`${t} ${fs.existsSync(path.join(__dirname, '..', t))}`).toBe(`${t} true`);
  expect([...new Set(yaml.match(/secrets\.\w+/g))].sort()).toEqual(['secrets.CLOUDFLARE_ACCOUNT_ID', 'secrets.CLOUDFLARE_API_TOKEN', 'secrets.REEL_SUPABASE_ANON_KEY', 'secrets.REEL_SUPABASE_URL']);
});

it('the sign-in request carries the bot-check token and the return address, and a half-done set-up is cleared', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), live = read('console/live.ts'), app = read('console/app.ts'), build = read('console/build.ts');
  expect(live).toContain('/otp?redirect_to=${encodeURIComponent('); expect(live).toContain('gotrue_meta_security: { captcha_token: token }'); expect(live).not.toContain('email_redirect_to');
  expect(live).toContain("x.status !== 'verified'"); expect(app).toContain('live.dropUnfinished(s0, factors).then(() => live.enrol(s0))');
  expect(app).toContain('id: BOT_CHECK_ELEMENT_ID');
  expect(build).toContain("if (!sample && !bot)"); expect(build).toContain('frame-src https://challenges.cloudflare.com');
  expect(yaml).toContain('EXPO_PUBLIC_TURNSTILE_SITE_KEY: ${{ vars.TURNSTILE_SITE_KEY }}');
});
