/**
 * ORDER 8c, the scanner fix (Ledger 12/16 11:57 PM; plan docs/ops14_link_scanner_plan.md v2).
 * A mail scanner that opens the sign-in link must spend nothing; only a tap (or the typed code) signs in.
 * Words: page heading "Tap to sign in", button "Sign me in", email line "Or type this code: {code}", code box label "Sign-in code".
 */
import fs from 'fs';
import path from 'path';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { COPY as CONSOLE_COPY } from '@/console/copy';
import { claimKeyFromUrl, sessionFromCode, sessionFromTokenHash, sessionFromUrl, tokenHashFromUrl, MemberAuthError, type Deps } from '@/lib/memberAuth';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HASH = 'pkce_0123456789abcdef0123456789abcdef0123456789abcdef01234567';

function deps(answer: { status: number; body?: unknown } | 'down') {
  const calls: { url: string; body: any }[] = [];
  const d = {
    url: 'https://example.invalid', anonKey: 'anon', now: () => 1_800_000_000_000,
    storage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
    fetch: (async (url: string, init: any) => {
      calls.push({ url, body: JSON.parse(init.body) });
      if (answer === 'down') throw new Error('offline');
      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status });
    }) as unknown as typeof fetch,
  } as unknown as Deps;
  return { d, calls };
}
const SESSION = { access_token: 'a.b.c', refresh_token: 'r', expires_in: 3600, expires_at: 1_800_003_600, user: { id: 'u1', email: 'x@example.com' } };

describe('8c: the words', () => {
  it('are Ledger\'s, in the app, the console and the email', () => {
    expect([C.tapTitle, C.tapButton, C.codeLabel]).toEqual(['Tap to sign in', 'Sign me in', 'Sign-in code']);
    expect([CONSOLE_COPY.gate.tapTitle, CONSOLE_COPY.gate.tapButton]).toEqual(['Tap to sign in', 'Sign me in']);
    expect(read('docs/signin_email_template.html')).toContain('Or type this code: <strong style="font-size:20px;letter-spacing:2px;">{{ .Token }}</strong>');
  });
});

describe('8c: reading the link', () => {
  it('finds the token hash after the #, with or without a claim in the query; nothing else is a hash', () => {
    expect(tokenHashFromUrl(`https://app.example/auth-callback#token_hash=${HASH}&type=email`)).toBe(HASH);
    const claimed = `https://app.example/auth-callback?claim=0123456789abcdef01234567#token_hash=${HASH}&type=email`;
    expect(tokenHashFromUrl(claimed)).toBe(HASH);
    expect(claimKeyFromUrl(claimed)).toBe('0123456789abcdef01234567');
    expect(tokenHashFromUrl('https://app.example/auth-callback#access_token=a.b.c&refresh_token=r')).toBeNull();
    expect(tokenHashFromUrl('https://app.example/auth-callback#token_hash=<script>')).toBeNull();
    // the old form still reads (emails already sent keep working), and a hash link carries no session by itself
    expect(sessionFromUrl(`https://app.example/auth-callback#token_hash=${HASH}&type=email`, 0)).toBeNull();
  });
});

describe('8c: spending it', () => {
  it('the tap: one POST to /auth/v1/verify with the hash; the answer becomes the session', async () => {
    const { d, calls } = deps({ status: 200, body: SESSION });
    const s = await sessionFromTokenHash(HASH, d);
    expect(calls).toEqual([{ url: 'https://example.invalid/auth/v1/verify', body: { type: 'email', token_hash: HASH } }]);
    expect(s).toEqual({ access_token: 'a.b.c', refresh_token: 'r', expires_at: 1_800_003_600, user_id: 'u1', email: 'x@example.com' });
  });
  it('the typed code: the email and the digits, spaces taken out', async () => {
    const { d, calls } = deps({ status: 200, body: SESSION });
    await sessionFromCode(' X@Example.com ', '123 456', d);
    expect(calls[0].body).toEqual({ type: 'email', email: 'x@example.com', token: '123456' });
  });
  it('refusals say the right thing, and a bad code is never sent', async () => {
    await expect(sessionFromTokenHash(HASH, deps({ status: 403, body: { error_code: 'otp_expired' } }).d)).rejects.toThrow(C.expired);
    await expect(sessionFromCode('x@example.com', '123456', deps({ status: 403 }).d)).rejects.toThrow(C.codeWrong);
    await expect(sessionFromTokenHash(HASH, deps({ status: 429 }).d)).rejects.toThrow(C.tooManyTries);
    await expect(sessionFromTokenHash(HASH, deps({ status: 502 }).d)).rejects.toThrow(C.tapFailed);
    await expect(sessionFromTokenHash(HASH, deps('down').d)).rejects.toThrow(C.tapFailed);
    await expect(sessionFromTokenHash(HASH, deps({ status: 200, body: { access_token: 'x' } }).d)).rejects.toBeInstanceOf(MemberAuthError);
    const none = deps({ status: 200, body: SESSION });
    await expect(sessionFromCode('x@example.com', '12ab', none.d)).rejects.toThrow(C.codeWrong);
    await expect(sessionFromCode('not-an-email', '123456', none.d)).rejects.toThrow(C.codeWrong);
    expect(none.calls).toEqual([]);
  });
});

describe('8c: a scanner that opens the page spends nothing', () => {
  const cb = read('app/auth-callback.tsx');
  it('the return page: the hash is cleared from the address before anything, and verify runs only in the tap handler', () => {
    const effect = cb.slice(cb.indexOf('useEffect('), cb.indexOf('const onTap'));
    expect(effect).not.toContain('sessionFromTokenHash');
    // BUG-191: the page's early script takes it out before the router loads (__tests__/signInReturn.test.ts runs that script);
    // the page only reads what was set aside, and shows the button. It no longer replaces its own route: that looped after the tap.
    expect(effect.indexOf('takeReturnCode();')).toBeGreaterThan(-1);
    expect(effect.indexOf('takeReturnCode();')).toBeLessThan(effect.indexOf('setTap(waiting)'));
    const tap = cb.slice(cb.indexOf('const onTap'));
    expect(tap).toContain('await sessionFromTokenHash(tap.hash)');
    expect(cb).toMatch(/onPress=\{\(\) => \{ void onTap\(\); \}\}[\s\S]{0,120}\{C\.tapButton\}/);
    // the old link form keeps working
    expect(effect).toContain('sessionFromUrl(window.location.href, Date.now())');
  });
  it('the console: the same, and the email form is not shown over a waiting tap', () => {
    const live = read('console/live.ts'), app = read('console/app.ts');
    expect(live).toMatch(/takeTokenHashFromAddress[\s\S]{0,400}history\.replaceState\(null, '', location\.pathname\);\s*return t;/);
    const start = app.slice(app.indexOf('async function start()'));
    expect(start.indexOf('live.takeTokenHashFromAddress()')).toBeLessThan(start.indexOf('live.takeSessionFromAddress()'));
    expect(start).toContain('if (!ses && !tapHash) {');
    // spent only in the submit handler, which is set up after codeStep exists
    expect(start.indexOf('live.spendTokenHash(tapHash)')).toBeGreaterThan(start.indexOf('const codeStep'));
    expect(start).toMatch(/addEventListener\('submit', async ev => \{[^}]*\}?[\s\S]{0,200}live\.spendTokenHash\(tapHash\)/);
  });
  it('the sign-in page: the code box under "Check your email", Sign me in', () => {
    const si = read('app/sign-in.tsx');
    const sentBlock = si.slice(si.indexOf('{sent ? ('), si.indexOf(') : (', si.indexOf('{sent ? (')));
    expect(sentBlock).toContain('{C.codeLabel}');
    expect(sentBlock).toContain('autoComplete="one-time-code"');
    expect(sentBlock).toMatch(/onPress=\{\(\) => \{ void signInWithCode\(\); \}\}[\s\S]{0,140}\{C\.tapButton\}/);
    expect(si).toContain('await finishSignIn(await sessionFromCode(sent, code), null)');
  });
});

describe('8c: the email', () => {
  const t = read('docs/signin_email_template.html');
  it('no ConfirmationURL (that signs in on open); one link to our page with the hash after the #; the code; the way back kept', () => {
    expect(t).not.toContain('ConfirmationURL');
    expect(t.match(/href="[^"]*"/g)).toEqual(['href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email"', 'href="https://hitmasterzk.com"']);   // AUTH-ID-1 adds the site in the foot
    expect(t).toContain('{{ .Token }}');
    expect(t).not.toMatch(/<\/html>\s*\S/);   // nothing after the document
    expect(read('docs/signin_email_template_v1.html')).toContain('{{ .ConfirmationURL }}');
  });
});
