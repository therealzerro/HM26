/** SYSMAIL-PREVIEW-1 (Ledger 12/18 5:10 and 5:12 PM): what an inbox shows beside the subject, for every email we send that is not list mail. List mail has the same test in mail1.test.ts (item 13). */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
const read = (p: string) => readFileSync(p, 'utf8');
/** The text part a mail company makes from the HTML: a picture and a link become their address in [brackets]. Entities as characters; spaces squeezed. */
const asText = (html: string) => html.slice(html.indexOf('<body')).replace(/<img[^>]*src="([^"]*)"[^>]*>/g, ' [$1] ').replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, ' $2 [$1] ').replace(/<[^>]+>/g, ' ')
  .replace(/&#847;|&zwnj;|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const MAILS = [['signin', "One tap and you're in. The link works once."], ['signup', 'Confirm your email and your HitMaster account is ready.']] as const;

describe.each(MAILS)('%s email', (f, line) => {
  const t = read(`docs/${f}_email_template.html`), body = t.slice(t.indexOf('<body'));
  it('the set line is the first thing in the body, hidden, then at least 100 blanks', () => {
    const m = /^<body[^>]*>\s*<div style="(display:none;[^"]*)">([^<]+)<\/div>\s*<div aria-hidden="true" style="(display:none;[^"]*)">((?:&#847;&zwnj;&nbsp;)+)<\/div>/.exec(body)!;
    expect(m[2]).toBe(line); for (const s of [m[1], m[3]]) expect(s).toMatch(/max-height:0;.*mso-hide:all;/); expect(m[4].length / 18).toBeGreaterThanOrEqual(100);
  });
  it('even with the blanks squeezed out, no link, bracket, code or token in the first 180 characters', () => {
    const start = asText(t).slice(0, 180);
    expect(start.startsWith(line)).toBe(true); expect(start).not.toMatch(/https?:|\[|\{\{|Token/);
  });
  it('no link and no picture stands before the first paragraph', () => {
    const top = body.slice(0, body.indexOf('</p>')); expect(top).not.toMatch(/<a |<img |https?:/);
  });
  it('the text copy starts with the same line', () => expect(read(`docs/${f}_email_template.txt`).startsWith(line + '\n')).toBe(true));
  it('no length of time is promised (the link lasts 24 hours, set in the sign-in service)', () => expect(t).not.toMatch(/one hour|an hour|60 minutes/i));
});

it('the check sees the fault he saw: the template before this one breaks it', () => {
  expect(asText(read('docs/signin_email_template_before_preview.html')).slice(0, 60)).toContain('One tap and you are in. [https://');
});
it('nothing else in the code sends an email: one list mail function, and the sign-in service asked from four places', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return n === 'node_modules' || n === 'dist' ? [] : statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []; });
  const all = ['supabase/functions', 'lib', 'app', 'components', 'hooks', 'join', 'site', 'console'].flatMap(files);
  const having = (re: RegExp) => all.filter(p => re.test(read(p))).sort();
  expect(having(/api\.brevo\.com|sendgrid|api\.resend\.com|sesv2|SendEmailCommand|nodemailer/)).toEqual(['supabase/functions/list-mail/index.ts']);
  expect(having(/auth\/v1\/(otp|magiclink|recover|invite|signup|resend)\b|[`'"]\/(otp|magiclink|recover|invite|resend)\?|AUTH_ENDPOINT\}\?redirect_to/)).toEqual(['console/live.ts', 'join/functions/login-link.ts', 'lib/memberAuth.ts', 'supabase/functions/console-pro/index.ts']);
});
