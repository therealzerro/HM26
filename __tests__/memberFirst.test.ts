/** SPEED-01 step A — the first view in the page: same words, same keys, same wall as the app. */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { MEMBER_COPY as C } from '@/constants/memberCopy';
import { FIRST_JS, firstView } from '@/scripts/member-first-view';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** Runs the page's small script against a pretend page. */
function open(url: string, store: Record<string, string> = {}) {
  const u = new URL(url, 'https://app.example');
  const attrs: Record<string, string> = {}; let removed = false, went: string | null = null;
  const on: Record<string, Record<string, (e: any) => void>> = {};
  const child = (k: string) => ({ addEventListener: (t: string, fn: any) => { (on[k] ??= {})[t] = fn; } });
  const el = { setAttribute: (k: string, v: string) => { attrs[k] = v; }, getAttribute: (k: string) => attrs[k] ?? null, removeAttribute: (k: string) => { delete attrs[k]; }, remove: () => { removed = true; }, querySelector: child };
  vm.runInNewContext(FIRST_JS, { document: { getElementById: () => el }, location: { pathname: u.pathname, search: u.search, replace: (x: string) => { went = x; } }, localStorage: { getItem: (k: string) => store[k] ?? null }, URLSearchParams, encodeURIComponent });
  return { attrs, on, get removed() { return removed; }, get went() { return went; } };
}
const IN = { 'hm:member-session': '{"access_token":"x"}' };

test('it carries the sign-in page word for word', () => {
  const html = firstView('/h.webp');
  const text = html.replace(/<style>.*?<\/style>|<script>.*?<\/script>/gs, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const w of [C.canonical, ...C.inside, C.createTitle, C.createSub, C.createWhat, C.signInTitle, C.signInSub, C.emailLabel, C.createButton, C.sendButton, C.finePrint, C.haveAccountLead, C.haveAccount, C.newHereLead, C.newHere, C.signedOut]) expect(text).toContain(w);
});

test('the keys it reads are the app\'s own', () => {
  expect(read('lib/memberAuth.ts')).toContain("'hm:member-session'");
  expect(read('lib/webMember.ts')).toContain("'hm_member_seen'");
  expect(FIRST_JS).toContain("'hm:member-session'"); expect(FIRST_JS).toContain("'hm_member_seen'");
});

test('signed out: a closed address goes to sign-in, and the address asked for is kept', () => {
  expect(open('/').went).toBe('/sign-in');
  expect(open('/results?d=1').went).toBe('/sign-in?next=%2Fresults%3Fd%3D1');
  expect(open('/sign-in').went).toBeNull();
});

test('signed in: the frame only; the link\'s return page shows nothing early', () => {
  const home = open('/home', IN);
  expect(home.attrs['data-in']).toBe('1'); expect(home.went).toBeNull();
  expect(open('/auth-callback').removed).toBe(true);
});

test('it opens on the face the app would open on', () => {
  expect(open('/sign-in').attrs['data-mode']).toBe('create');
  expect(open('/sign-in', { hm_member_seen: '1' }).attrs['data-mode']).toBe('signin');
  expect(open('/sign-in?mode=create', { hm_member_seen: '1' }).attrs['data-mode']).toBe('create');
  const out = open('/sign-in?out=1'); expect(out.attrs['data-mode']).toBe('signin'); expect(out.attrs['data-out']).toBe('1');
});

test('a press is remembered, never sent from here; typing after it takes it back', () => {
  const p = open('/sign-in'); let stopped = false;
  p.on.form.submit({ preventDefault: () => { stopped = true; } });
  expect(stopped).toBe(true); expect(p.attrs['data-send']).toBe('1');
  p.on.input.input({}); expect(p.attrs['data-send']).toBeUndefined();
  expect(FIRST_JS).not.toMatch(/fetch|XMLHttp|supabase/);
});

test('the app takes the early view away in every case: sign-in, a signed-in screen, an error', () => {
  for (const f of ['app/sign-in.tsx', 'components/member/MemberGate.tsx', 'components/ErrorBoundary.tsx', 'app/_layout.tsx']) expect(read(f)).toContain('takeFirstView(');
  expect(read('scripts/build-member-web.sh')).toContain('scripts/member-first-view.ts');
});
