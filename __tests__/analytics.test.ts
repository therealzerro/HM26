/**
 * GA-1 (Ledger 12/17 11:35 AM). What Google's own file really sends is read in a browser: scripts/ga-check.ts. This holds our side:
 * where the tag is and is not, that nothing loads on the return page, what address leaves, and the two browser signals.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { ANALYTICS_PRIVACY, GA_EVENTS, GA_ID, TAG_FILE, TAG_JS, TAG_LINE, TAG_PAGE_COST_MAX, TAG_STATIC_JS } from '@/constants/analytics';
import { buildJoin } from '@/join/build';
import { lintCode } from '@/join/lint';
import { buildSite } from '@/site/build';
import { lintPage } from '@/site/lint';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const TAG = /googletagmanager|G-[A-Z0-9]{10}/;

/** Run our tag at an address; `pass()` lets the timers run and Google's file load. */
function at(href: string, o: { gpc?: boolean; dnt?: string; referrer?: string } = {}) {
  const u = new URL(href), timers: (() => void)[] = [], scripts: any[] = [];
  const location: any = { hostname: u.hostname, pathname: u.pathname, search: u.search, origin: u.origin, href };
  const document: any = { readyState: 'complete', referrer: o.referrer ?? '', title: 'T', createElement: () => ({}), head: { appendChild: (s: any) => scripts.push(s) }, addEventListener: () => undefined };
  const w: any = { location, document, navigator: { globalPrivacyControl: o.gpc, doNotTrack: o.dnt }, URLSearchParams, URL, setTimeout: (f: () => void) => { timers.push(f); }, addEventListener: () => undefined };
  w.window = w; vm.createContext(w); vm.runInContext(TAG_JS, w);
  const pass = () => { for (let i = 0; i < 20; i++) { while (timers.length) timers.shift()!(); for (const s of scripts) if (s.onload) { const f = s.onload; s.onload = null; f(); } } };
  const events = () => [...(w.dataLayer ?? [])].map((a: any) => [...a]).filter((a: any[]) => a[0] === 'event').map((a: any[]) => ({ name: a[1], ...a[2] }));
  return { w, location, scripts, pass, events };
}

describe('where the tag is', () => {
  const fixtures = path.join(root, 'site', 'fixtures', 'sample.json');
  it('the id is written in one file only', () => {
    expect(GA_ID).toBe('G-LL3MX5M9BM');
    const { execSync } = require('child_process');
    const files = execSync(`git grep -lF ${GA_ID} -- '*.ts' '*.tsx' '*.js' '*.yml' '*.sh' ':(exclude)__tests__' ':(exclude)scripts/ga-check.ts'`, { cwd: root }).toString().trim().split('\n');
    expect(files).toEqual(['constants/analytics.ts']);
  });
  it('off by default: no page of the site or the join host carries it, and the pages say what they said', () => {
    for (const f of Object.values(buildJoin().files)) expect(f).not.toMatch(TAG);
    for (const p of buildSite({ fixtures }).pages) expect(p.html).not.toMatch(TAG);
  });
  it('on: every page has it once, the builds stay clean, and both privacy pages say so', () => {
    const j = buildJoin({ analytics: true }), s = buildSite({ fixtures, analytics: true });
    expect(j.findings).toEqual([]); expect(s.findings).toEqual([]);
    for (const f of ['index.html', 'login/index.html', 'privacy/index.html']) expect(j.files[f].split(TAG_STATIC_JS).length).toBe(2);
    // SITE-SIZE-1: the site carries one line a page; the tag itself is one shared file
    for (const p of s.pages) expect([p.path, p.html.split(TAG_LINE).length, p.html.includes(TAG_STATIC_JS.slice(0, 80))]).toEqual([p.path, 2, false]);
    expect(s.files[TAG_FILE]).toBe(TAG_STATIC_JS + '\n'); expect(s.files['_headers']).toContain(`/${TAG_FILE}\n  Cache-Control: public, max-age=86400`);
    expect(TAG_LINE).toMatch(/^<script defer src="\/hmv\.js\?v=[0-9a-f]{6,8}"><\/script>$/);   // BUG-196: the address changes with the file
    expect(buildSite({ fixtures }).files[TAG_FILE]).toBeUndefined();
    for (const h of [j.files['privacy/index.html'], s.pages.find(p => p.path === '/privacy/')!.html]) { expect(h).toContain(ANALYTICS_PRIVACY[0]); expect(h).toContain('rough location'); expect(h).not.toMatch(/set no cookies|carries no tracking code|sets no other cookie/); }
  });
  it('SITE-SIZE-1: the switch adds one line to a site page, never the tag; and no page is over the mark with it on', () => {
    // 12/17 11:05 PM: the first build with the switch on put 2.4 KB in every page, two state pages crossed 60 KB, nothing was published.
    const off = buildSite({ fixtures }), on = buildSite({ fixtures, analytics: true });
    expect(on.pages.length).toBe(off.pages.length);
    for (const p of on.pages) {
      const added = Buffer.byteLength(p.html) - Buffer.byteLength(off.pages.find(q => q.path === p.path)!.html);
      if (p.path !== '/privacy/') expect([p.path, added <= TAG_PAGE_COST_MAX, added > 0]).toEqual([p.path, true, true]);
      expect([p.path, Buffer.byteLength(p.html) <= 60 * 1024]).toEqual([p.path, true]);
    }
    expect(TAG_PAGE_COST_MAX).toBeLessThan(Buffer.byteLength(TAG_STATIC_JS) / 8);
    // the sample rows open no state, so the state pages come from the build's own sample pages
    const heaviest = buildSite({ fixtures, samples: true, analytics: true }).pages.filter(p => p.type === 'state').sort((a, b) => Buffer.byteLength(b.html) - Buffer.byteLength(a.html))[0];
    expect(heaviest).toBeDefined(); expect(Buffer.byteLength(heaviest.html)).toBeLessThanOrEqual(60 * 1024);
    // the site's rule lets our own file in by its exact line, once, and nothing else
    const page = on.pages[0];
    expect(lintPage(page.path, page.html.replace(TAG_LINE, '<script defer src="/other.js"></script>')).map(f => f.rule)).toContain('no-client-script');
    expect(lintPage(page.path, page.html.replace(TAG_LINE, TAG_LINE + TAG_LINE)).map(f => f.rule)).toContain('one-own-script');
    expect(lintPage(page.path, page.html.replace(TAG_LINE, '<script defer src="https://example.com/hmv.js"></script>')).map(f => f.rule)).toContain('no-client-script');
  });
  it('as CI does: the site and join commands read ANALYTICS_LIVE, the member build reads it too, and the site job runs this file first', () => {
    expect(read('site/build.ts')).toContain("analytics: process.env.ANALYTICS_LIVE === '1' && !has('empty') && !has('fixtures')");
    expect(read('join/build.ts')).toContain("analytics: process.env.ANALYTICS_LIVE === '1'");
    for (const [f, line] of [['site-deploy', 'ANALYTICS_LIVE: ${{ vars.ANALYTICS_LIVE }}'], ['join-deploy', 'ANALYTICS_LIVE: ${{ vars.ANALYTICS_LIVE }}'], ['member-deploy', 'EXPO_PUBLIC_ANALYTICS_LIVE: ${{ vars.ANALYTICS_LIVE }}']] as const) expect([f, read(`.github/workflows/${f}.yml`).includes(line)]).toEqual([f, true]);
    expect(read('.github/workflows/site-deploy.yml')).toMatch(/npx jest [^\n]*__tests__\/analytics\.test\.ts/);
    const j = buildJoin({ analytics: true }); expect(j.findings).toEqual([]);
  });
  it('the join host allows our tag to the letter and nothing else', () => {
    expect(lintCode('index.html', `<script>${TAG_STATIC_JS}</script>`).map(f => f.rule)).toEqual([]);
    expect(lintCode('index.html', `<script>${TAG_STATIC_JS.replace(GA_ID, 'G-AAAAAAAAAA')}</script>`).map(f => f.rule)).toContain('no-pixel-no-sdk');
    expect(buildJoin().files['_headers']).not.toMatch(/google/);
  });
  it('never in the console: its build stops if the tag reaches it', () => {
    expect(read('console/build.ts')).toMatch(/'googletagmanager', 'google-analytics'/);
    for (const f of fs.readdirSync(path.join(root, 'console')).filter(x => x.endsWith('.ts') && x !== 'build.ts')) {
      // Growth, Visits (Ledger 12/18): one plain link out to the report and its label. Nothing else may carry the word, and no part of the tag at all.
      const text = read(`console/${f}`).replace(/cloudflare/gi, '').replace("href: 'https://analytics.google.com/analytics/web/#/p570856155/reports/intelligenthome'", '').replace('the Google Analytics app', '').replace(/^ *\/\/ CONSOLE-GA-APP:.*$/m, '').replace("open: 'Open Google Analytics'", '');
      expect([f, /analytics|googletag|gtag|dataLayer|G-[A-Z0-9]{8,}/i.test(text)]).toEqual([f, false]);
    }
  });
  it('one switch, the operator\'s: unset means no tag, on all three', () => {
    for (const f of ['site', 'join']) expect(read(`.github/workflows/${f}-deploy.yml`)).toContain('ANALYTICS_LIVE: ${{ vars.ANALYTICS_LIVE }}');
    expect(read('.github/workflows/member-deploy.yml')).toContain('EXPO_PUBLIC_ANALYTICS_LIVE: ${{ vars.ANALYTICS_LIVE }}');
    expect(read('lib/visitCount.tsx')).toContain("WEB_MEMBER && process.env.EXPO_PUBLIC_ANALYTICS_LIVE === '1'");
  });
});

describe('the sign-in return page', () => {
  it('loads nothing there, whatever is called; the count waits and goes out from the next page', () => {
    const t = at('https://app.hitmasterzk.com/auth-callback#token_hash=secret');
    t.w.hmv('page_view'); t.w.hmv('sign_in_complete'); t.pass();
    expect(t.scripts).toEqual([]); expect(t.w.dataLayer).toBeUndefined();
    Object.assign(t.location, { pathname: '/home', href: 'https://app.hitmasterzk.com/home' });
    t.w.hmv('page_view'); t.pass();
    expect(t.scripts.length).toBe(1);
    expect(t.events().map(e => [e.name, e.page_location])).toEqual([['sign_in_complete', 'https://app.hitmasterzk.com/home'], ['page_view', 'https://app.hitmasterzk.com/home']]);
    expect(JSON.stringify(t.w.dataLayer)).not.toMatch(/secret|auth-callback/);
  });
});

describe('what leaves', () => {
  const sent = (href: string, o = {}) => { const t = at(href, o); t.w.hmv('page_view'); t.pass(); return t.events()[0]; };
  it('the address without its # part and without any value but the campaign tags', () => {
    expect(sent('https://hitmasterzk.com/today/?utm_source=x&k=abc&email=a%40b.com&n=123#frag').page_location).toBe('https://hitmasterzk.com/today/?utm_source=x');
    expect(sent('https://app.hitmasterzk.com/number?date=2026-12-17&board=allday&n=2').page_location).toBe('https://app.hitmasterzk.com/number');
    expect(sent('https://app.hitmasterzk.com/results/florida').page_location).toBe('https://app.hitmasterzk.com/results/state');
    expect(sent('https://join.hitmasterzk.com/?src=fb_page').page_location).toContain('utm_source=facebook');
    expect(sent('https://hitmasterzk.com/', { referrer: 'https://l.facebook.com/l.php?u=secret' }).page_referrer).toBe('https://l.facebook.com/l.php');
  });
  it('names only: the twelve events; a plain one carries no value', () => {
    expect([...GA_EVENTS]).toEqual(['join_submit', 'join_account_click', 'sign_in_complete', 'pro_offer_click', 'record_view', 'record_join_click', 'join_proof_record_click', 'record_open', 'yesterday_open', 'zk30_explainer_open', 'zk30_explainer_cta', 'best_get_pro', 'board_open_view']);
    expect(Object.keys(sent('https://hitmasterzk.com/')).sort()).toEqual(['name', 'page_location', 'page_referrer', 'page_title']);
  });
  it("Google's own hits are held off except during our call", () => {
    const t = at('https://hitmasterzk.com/'); t.w.hmv('page_view'); t.pass();
    expect(t.w[`ga-disable-${GA_ID}`]).toBe(true);
  });
  it('Global Privacy Control, Do Not Track and any host but ours: nothing loads', () => {
    for (const [href, o] of [['https://hitmasterzk.com/', { gpc: true }], ['https://hitmasterzk.com/', { dnt: '1' }], ['https://preview.example.pages.dev/', {}], ['http://localhost/', {}]] as const) {
      const t = at(href, o); t.w.hmv('page_view'); t.w.hmv('join_submit'); t.pass(); expect([href, t.scripts.length, t.w.dataLayer]).toEqual([href, 0, undefined]);
    }
  });
});
