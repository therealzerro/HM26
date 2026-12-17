/**
 * BUG-191 and BUG-192 (2026-12-17): after "Sign me in" the page went blank, and every sign-in forgot where it was sending the member.
 * The browser proof is scripts/tap-check.ts (a built copy, both engines). This holds the three rules that keep it so.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { FIRST_JS } from '@/scripts/member-first-view';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const HASH = 'pkce_0123456789abcdef0123456789abcdef0123456789abcdef01234567';

/** Run the page's early script at an address; answer what the router would read next, and what was set aside. */
function early(href: string) {
  const u = new URL(href); const at = { pathname: u.pathname, search: u.search, href: u.href, replace: jest.fn() };
  const w: any = { location: at }; const seen: string[] = [];
  const el = { remove: () => seen.push('removed'), setAttribute: () => undefined, querySelector: () => ({ addEventListener: () => undefined }) };
  vm.runInNewContext(FIRST_JS, { window: w, document: { getElementById: () => el }, location: at, URLSearchParams, localStorage: { getItem: () => '' }, history: { replaceState: (_a: unknown, _b: string, p: string) => { at.href = u.origin + p; } }, encodeURIComponent });
  return { href: at.href, kept: w.__hmr as string | undefined, seen };
}

describe('the sign-in return page', () => {
  it('takes the one-time code out of the address before the router can read it, claim and all', () => {
    const from = `https://app.example/auth-callback?claim=0123456789abcdef01234567#token_hash=${HASH}&type=email`;
    expect(early(from)).toEqual({ href: 'https://app.example/auth-callback', kept: from, seen: ['removed'] });
  });
  it('leaves the old link form and an error answer for the page to read', () => {
    for (const x of ['#access_token=a.b.c&refresh_token=r', '#error=access_denied']) expect(early(`https://app.example/auth-callback${x}`)).toMatchObject({ href: `https://app.example/auth-callback${x}`, kept: undefined });
  });
  it('never replaces or changes its own route to clear the address', () => {
    const c = code('app/auth-callback.tsx') + code('lib/memberReturn.ts');
    expect(c).not.toMatch(/router\.(replace|push|navigate|setParams)\(\s*['"`]?(\/auth-callback|\{)/);
  });
});

describe('the gate', () => {
  it('draws one navigator: no outlet of its own beside the app\'s stack', () => {
    expect(code('components/member/MemberGate.tsx')).not.toMatch(/\bSlot\b/);
  });
});
