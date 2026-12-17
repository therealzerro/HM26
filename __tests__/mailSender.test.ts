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
  const bad = files.filter(f => f !== 'constants/mail.ts' && /signin@|(?:auth|mail|news)\.(?:hitmasterzk|\$\{SEARCH_SITE_HOST\})/.test(read(f)));
  expect(bad).toEqual([]);
});
it('the sign-in template carries one link, to our own return page (8c: no sign-in on open), with no picture and no other link', () => {
  const t = read('docs/signin_email_template.html');
  expect(t.match(/href="[^"]*"/g)).toEqual(['href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email"']);
  // the way back keeps the service's own link
  expect(read('docs/signin_email_template_v1.html').match(/href="[^"]*"/g)).toEqual(['href="{{ .ConfirmationURL }}"']);
  expect(t).not.toMatch(/<img|https?:\/\/|utm_|src=/i);
  expect(t).toContain(`Need help? Email ${REPLY_TO}`);
});
it('the request for a link adds nothing to the address but our own return page', () => {
  const s = read('lib/memberAuth.ts');
  expect(s.match(/\/auth\/v1\/otp/g)).toHaveLength(1);
  expect(s).toContain('/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`');
});
