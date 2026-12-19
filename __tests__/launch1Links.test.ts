/** LAUNCH-1 sections 0 and 2 (Ledger 2026-12-15 11:57 PM): living inside 300 emails a day. */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { LOGIN } from '../join/config';
import { onRequestPost } from '../join/functions/login-link';
import { lintWords } from '../join/lint';
import { loginPage } from '../join/render';
import { MEMBER_COPY } from '../constants/memberCopy';
import { COPY as CONSOLE_COPY } from '../console/copy';
import { sampleApi } from '../console/sample';

const root = join(__dirname, '..');
const read = (f: string) => readFileSync(join(root, f), 'utf8');
const sql = read('supabase/migrations/2026_12_16_launch1_sign_in_links.sql').replace(/^--.*$/gm, '');

describe('the join host log-in page', () => {
  const env = { AUTH_ENDPOINT: 'https://auth.example.test/auth/v1/otp', AUTH_PUBLIC_KEY: 'pk', LOGIN_RETURN: 'https://back.example.test/x', LEAD_ENDPOINT: 'https://lead.example.test', LEAD_PROXY_SECRET: 'made-up' };
  const ask = async (status: number, full: unknown) => {
    const seen: string[] = []; const was = global.fetch;
    global.fetch = (async (u: string) => { seen.push(String(u)); return String(u).includes('sign_in_links_full') ? new Response(JSON.stringify(full)) : new Response('{}', { status }); }) as typeof fetch;
    try {
      const r = await onRequestPost({ request: new Request('https://join.example.test/login-link', { method: 'POST', body: JSON.stringify({ email: 'a@b.co', token: 't' }) }), env });
      return { status: r.status, body: await r.json(), seen };
    } finally { global.fetch = was; }
  };
  it('tells the hourly limit, the full day and any other fault apart', async () => {
    expect((await ask(429, true)).body).toEqual({ error: 'many' });
    expect((await ask(500, true)).body).toEqual({ error: 'day' });
    expect((await ask(500, false)).body).toEqual({ error: 'try_again' });
    expect((await ask(400, true)).body).toEqual({ error: 'try_again' });
    const good = await ask(200, true); expect(good.body).toEqual({ ok: true }); expect(good.seen).toHaveLength(1);
  });
  it('carries the ruled lines, the same as the app, and they pass the join word law', () => {
    expect(LOGIN.many).toBe("We can't send another link right now. Check your inbox for one already sent, or try again in an hour.");
    expect(LOGIN.day).toBe("Today's sign-in links are all sent. Yours will work tomorrow morning.");
    expect([LOGIN.many, LOGIN.day]).toEqual([MEMBER_COPY.tooMany, MEMBER_COPY.dayFull]);
    expect(lintWords('login', `${LOGIN.many} \n ${LOGIN.day}`)).toEqual([]);
    const html = loginPage(false);
    for (const w of ['data-many=', 'data-day=', "many:'data-many'", "day:'data-day'"]) expect(html).toContain(w);
  });
});

it('a signed-in browser is never sent a second link: the form checks before every send, and a used link goes in', () => {
  const page = read('app/sign-in.tsx');
  expect(page.indexOf('if (await goInIfSignedIn()) return;')).toBeGreaterThan(0);
  expect(page.indexOf('if (await goInIfSignedIn()) return;')).toBeLessThan(page.indexOf('await requestSignInLink('));
  expect(read('lib/memberSignedIn.ts')).toMatch(/const here = await getSession\(\)[\s\S]*if \(here && live\(\)\) router\.replace/);   // 8c: moved from auth-callback
  expect(read('app/auth-callback.tsx')).toContain('inIfSignedIn(live)');
});

// MAIL-2 (Ledger 12/17 9:50 PM ET): was "no server function can send an email". Now: only ONE can, list-mail, and only list mail —
// from the news. sender, to a consented address, with the foot complete. Those three are held in __tests__/listMail.test.ts.
it('2b, 2d: only list-mail can send an email, and only list email; the sign-in service is the only sender of sign-in mail', () => {
  const files: string[] = []; const walk = (d: string) => { for (const n of readdirSync(join(root, d))) { const p = `${d}/${n}`; if (n === 'node_modules' || n === 'dist') continue; if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.(ts|tsx|sql|js)$/.test(n)) files.push(p); } };
  ['supabase/functions', 'join', 'app', 'lib', 'site'].forEach(walk);
  expect(files.length).toBeGreaterThan(100);
  const sender = /api\.(brevo|sendinblue|resend|sendgrid|mailgun|postmarkapp)\b|smtp-relay|email\.[a-z0-9-]+\.amazonaws|nodemailer|SendEmailCommand|smtps?:\/\//i;
  expect(files.filter(f => sender.test(readFileSync(join(root, f), 'utf8')))).toEqual(['supabase/functions/list-mail/index.ts']);
  const fn = readFileSync(join(root, 'supabase/functions/list-mail/index.ts'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  expect(fn.match(/await send\((?!alertBody\()/g)).toHaveLength(fn.match(/await send\(sendBody\(/g)!.length); expect(fn.match(/await send\(alertBody\(/g)).toHaveLength(2);   // OPS-ALERTS-1's two go to the operator alone (listMail.test.ts)
    // every send goes through the checked body: list sender, one address, foot, one-click headers
  expect(fn).not.toMatch(/signin@|SIGN_IN_SENDER|MAIL_HOST\b/);
});

it('2e: the count holds an hour and a number, is closed to browsers, and the open question answers only yes or no', () => {
  const table = /CREATE TABLE IF NOT EXISTS public\.sign_in_link_hours \(([\s\S]*?)\n\);/.exec(sql)![1];
  expect(table.trim().split('\n').map(l => l.trim().split(/\s+/)[0])).toEqual(['hour', 'n']);
  expect(sql.match(/^GRANT .*$/gm)).toEqual(['GRANT EXECUTE ON FUNCTION public.sign_in_links_full() TO anon, authenticated;', 'GRANT EXECUTE ON FUNCTION public.console_links(uuid) TO service_role;']);
  expect(sql).toMatch(/sign_in_links_full\(\) RETURNS boolean/);
  expect(sql).toMatch(/EXCEPTION WHEN OTHERS THEN NULL;/);
  expect(sql).toMatch(/console_links[\s\S]*?BEGIN\n  PERFORM public\.console_require_operator\(p_operator\);/);
});
it('2e: the console shows today against 300, and says plainly when nothing is counted', async () => {
  const k = (await sampleApi(Date.parse('2026-12-15T15:00:00Z')).links())!;
  expect(k.cap).toBe(300); expect(k.by_day).toHaveLength(7); expect(k.by_day[0].n).toBe(k.today);
  expect(CONSOLE_COPY.members.links).toBe('Sign-in links sent today: {n} of {cap}');
  expect(CONSOLE_COPY.members.linksOff).toContain('not counted yet');
});
it('the console still builds: its own guard on names is run here, since no other test ran it', () => {
  const { execFileSync } = require('child_process') as typeof import('child_process');
  expect(execFileSync('npx', ['tsx', 'console/build.ts', '--sample'], { cwd: root }).toString()).toContain('console build (SAMPLE)');
}, 60000);
