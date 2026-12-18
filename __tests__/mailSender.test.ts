/** OPS-14 (Ledger 2026-12-15 8:57 PM, section 3): one sender constant, one reply-to, the daily caps, and nothing of ours touching the sign-in link. */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { LIST_DAY_CAP, LIST_MAIL_HOST, MAIL_DAY_CAP, MAIL_HOST, REPLY_TO, SENDER_NAME, SIGN_IN_RESERVE, SIGN_IN_SENDER, SIGN_IN_SENDER_FALLBACK, isListSender } from '@/constants/mail';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');

it('the ruled values', () => {
  expect([SIGN_IN_SENDER, SENDER_NAME, REPLY_TO]).toEqual(['signin@mail.hitmasterzk.com', 'HitMaster ZK6', 'zerro@hitmasterzk.com']);
  expect(SIGN_IN_SENDER_FALLBACK).toBe('signin@auth.hitmasterzk.com');
  expect([MAIL_DAY_CAP, SIGN_IN_RESERVE, LIST_DAY_CAP]).toEqual([300, 100, 200]);
});
it('a list sender sits on the list subdomain, never on the sign-in one', () => {
  expect(isListSender(`board@${LIST_MAIL_HOST}`)).toBe(true);
  expect([LIST_MAIL_HOST, MAIL_HOST]).toEqual(['news.hitmasterzk.com', 'mail.hitmasterzk.com']);
  for (const a of [SIGN_IN_SENDER, SIGN_IN_SENDER_FALLBACK, REPLY_TO, 'board@news.hitmasterzk.com.example.com', 'x@y@news.hitmasterzk.com', '@news.hitmasterzk.com', '']) expect(isListSender(a)).toBe(false);
});
it('no code file spells a sender: the constants file is the only place', () => {
  const files = execFileSync('git', ['ls-files', '*.ts', '*.tsx', '*.js', '*.mjs'], { cwd: root, maxBuffer: 1 << 26 }).toString().split('\n')
    .filter(f => f && !f.startsWith('__tests__/') && !f.startsWith('HITMASTER5-main/') && fs.existsSync(path.join(root, f)));
  // MAIL-2: the built bundle of lib/listMail.ts carries constants/mail.ts by copy; listMail.test holds it equal to its sources.
  const bad = files.filter(f => f !== 'constants/mail.ts' && f !== 'supabase/functions/_shared/listMail.gen.js' && /signin@|(?:auth|mail|news)\.(?:hitmasterzk|\$\{SEARCH_SITE_HOST\})/.test(read(f)));
  expect(bad).toEqual([]);
});
it('both sign-in emails: the button to our own return page (8c: no sign-in on open), the site in the foot, one hosted mark, nothing else', () => {
  const words: Record<string, string[]> = {
    signup: ['<title>Welcome to HitMaster: confirm your email</title>', 'Confirm your email and your HitMaster account is ready.</div>', '>Welcome to HitMaster</h1>', "Tap below to finish your free account. Then: today's six, every state's results, and your own record.", '>Confirm and sign me in</a>', '>New account</td>'],
    signin: ['<title>Your HitMaster sign-in link</title>', 'One tap and you\'re in. The link works once.</div>', '>Sign in to HitMaster</h1>', 'Welcome back. Tap the button on the phone or computer where you want to sign in.', '>Sign me in</a>', '>Sign in</td>'],
  };
  for (const [f, lines] of Object.entries(words)) {
    const t = read(`docs/${f}_email_template.html`);
    for (const l of lines) expect(t).toContain(l);
    expect(t.match(/href="[^"]*"/g)).toEqual(['href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email"', 'href="https://hitmasterzk.com"']);
    expect(t.match(/src="[^"]*"/g)).toEqual(['src="https://hitmasterzk.com/anchor.jpg"']);
    expect(t).not.toMatch(/ConfirmationURL|utm_|<script|\bPro\b|7 days|unsubscribe/i);
    expect(t).toContain("If it wasn't you, ignore this email and nothing happens.");
    expect(t).toContain(`Need help? Email ${REPLY_TO}`); expect(t).toContain('18+ only.');
    expect(read(`docs/${f}_email_template.txt`)).toContain('{{ .RedirectTo }}#token_hash={{ .TokenHash }}&type=email');
  }
  // the ways back: the 12/17 text, and the service's own link before it
  expect(read('docs/signin_email_template_v2.html')).toContain('{{ .TokenHash }}');
  expect(read('docs/signin_email_template_v1.html').match(/href="[^"]*"/g)).toEqual(['href="{{ .ConfirmationURL }}"']);
});
it('the request for a link adds nothing to the address but our own return page', () => {
  const s = read('lib/memberAuth.ts');
  expect(s.match(/\/auth\/v1\/otp/g)).toHaveLength(1);
  expect(s).toContain('/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`');
});
