// Ledger queued order 2026-12-15 12:47 PM, Part B — the log-in page on the join host. Built; nothing deployed, applied or linked.
import { readFileSync } from 'fs';
import { join } from 'path';
import { buildJoin } from '../join/build';
import { loginPage } from '../join/render';
import { COPY, LOGIN, JOIN, privacyParas } from '../join/config';
import { lintPage, lintWords, readable } from '../join/lint';
import { LOGIN_BOX_CONSENT } from '../join/functions/login-link';
import { CONSENTS, LOGIN_CONSENT_TEXT, LOGIN_CONSENT_VERSION, SOURCE_PAGES, checkLead } from '../supabase/functions/_shared/webLead';
import { lintCaption } from '../lib/social/brandLint';
import { LOGIN_DOOR_TEXT, loginDoorLine, loginDoorUrl } from '../lib/social/loginDoor';
import { JOIN_HOST, JOIN_LINK_LIVE, valveHits } from '../constants/searchSite';

const root = join(__dirname, '..');
const r = buildJoin();
const html = r.files['login/index.html'];
const fn = readFileSync(join(root, 'join/functions/login-link.ts'), 'utf8');
const lead = readFileSync(join(root, 'supabase/functions/web-lead/index.ts'), 'utf8');
const sql = readFileSync(join(root, 'supabase/migrations/2026_12_15_mkt110_b5_login_source.sql'), 'utf8');

describe('B1/B2: the log-in page', () => {
  it('builds lint clean, noindex, under 40 KB, with the join page untouched beside it', () => {
    expect(r.findings).toEqual([]);
    expect(Object.keys(r.files)).toEqual(expect.arrayContaining(['index.html', 'login/index.html', 'privacy/index.html']));
    expect(Buffer.byteLength(html)).toBeLessThan(JOIN.budgetBytes);
    expect(r.loginBytes).toBe(Buffer.byteLength(html));
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(lintPage('login/index.html', buildJoin({ index: true }).files['login/index.html'], { index: true })).toEqual([]);
  });
  it("carries Ledger's copy, word for word", () => {
    expect(html).toContain('<title>HitMaster ZK6: create your free account</title>');
    // AUTH-ID-1 (Ledger 12/17 11:20 AM): the web app's own words for the same job, on both faces.
    expect(html).toContain('<span class="cr">Create your free HitMaster account</span><span class="si">Welcome back. Sign in to HitMaster.</span>');
    expect(html).toContain("Today's six, every state's results, and your own record. We email you a sign-in link. No password.");
    expect(html).toContain('Enter your email. We send you a sign-in link. No password.');
    expect(html).toContain('<label for="e">Email address</label>');
    expect(html).toContain('<button type="submit"><span class="cr">Create my free account</span><span class="si">Email me a sign-in link</span></button>');
    expect(html).toContain('Tell me when the daily board email starts.</label>');
    expect(html).toContain('<span class="cr">Check your email to finish your account</span><span class="si">Check your email to sign in</span></p>');
    expect(html).toContain(`<p class="below">${COPY.below}</p>`);
    expect(html).toContain(`<footer><p>${COPY.footer}</p><p><a href="/privacy/">Privacy</a></p></footer>`);
    expect(html).toContain(`data-bad="${COPY.bad.replace(/'/g, "'")}"`);
    expect(html).toContain(`data-fail="${COPY.fail}"`);
    expect(lintWords('login', Object.values(LOGIN).join(' \n '))).toEqual([]);
  });
  it('the box is NOT ticked, and its label is its own consent with its own version', () => {
    expect(html).toContain('<input id="a" name="also" type="checkbox">');
    expect(html).not.toMatch(/type="checkbox"[^>]*checked/);
    expect(LOGIN.also).toBe(CONSENTS[LOGIN_CONSENT_VERSION]);
    expect(LOGIN_CONSENT_TEXT).toBe('Tell me when the daily board email starts.');
    expect(html).toContain(`data-consent="${LOGIN_CONSENT_VERSION}"`);
  });
  it('names and links nothing but its own host: its wordmark and Privacy, no site, no app, no free group', () => {
    expect([...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map(m => m[1])).toEqual(['/', '/privacy/']);
    expect(JOIN.origin ? html.split(JOIN.origin).join('') : html).not.toMatch(/hitmasterzk|pages\.dev|facebook\.com|auth-callback|\/sign-in/i);
    expect(readable(html)).not.toMatch(/\bPro\b|\$|member/);
  });
  it('loads nothing from outside with the page, posts to its own host, reads ?src= with the same cleaning', () => {
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|<iframe/);
    expect(html).toContain('data-ep="/login-link"');
    expect(html).toContain("/^[A-Za-z0-9_]{1,24}$/.test(q)?q:''");
    expect(html).toContain("inp.addEventListener('focus',load)");
  });
  it("the page's scripts run: each one parses, and the cross link only changes the words", () => {
    for (const f of Object.values(r.files)) for (const m of f.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(() => new Function(m[1])).not.toThrow();
    expect((html.match(/fetch\(/g) ?? []).length).toBe(1);   // one request, whichever face
  });
  it('has its own share tags and its own share image', () => {
    expect(html).toContain('<meta property="og:title" content="HitMaster ZK6: create your free account">');
    expect(html).toMatch(/<meta property="og:image" content="[^"]*\/og-login\.png">/);
    expect(r.files['index.html']).toMatch(/<meta property="og:image" content="[^"]*\/og\.png">/);
    expect(r.assets['og-login.png']).toBeTruthy();
  });
  it('a log-in bot-check key of the wrong length stops the build', () => {
    process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY = 'short';
    try { expect(() => buildJoin()).toThrow(/JOIN_LOGIN_TURNSTILE_SITE_KEY/); } finally { delete process.env.JOIN_LOGIN_TURNSTILE_SITE_KEY; }
  });
  it('the privacy page says what the log-in page keeps (draft)', () => {
    for (const live of [false, true]) expect(privacyParas(live).map(p => p[0])).toContain('The log-in page');
    expect(r.files['privacy/index.html']).toContain('<h2>The log-in page</h2>');
  });
});

describe('B3/B4/B5: the page\'s own server function', () => {
  const code = fn.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  it('names no address of ours and no backend, stores nothing, logs nothing', () => {
    expect(fn).not.toMatch(/hitmasterzk|supabase|pages\.dev|console\.|auth-callback/i);
    expect(code).toContain('origin !== new URL(request.url).origin');
  });
  it('the return address comes only from the project settings, and without them every call is refused', () => {
    expect(code).toContain('redirect_to=${encodeURIComponent(back)}');
    expect(code).toContain("const back = env.LOGIN_RETURN + (typeof b.k === 'string' && KEY.test(b.k) ? `?claim=${b.k}` : '');");
    expect(code).toMatch(/!env\.AUTH_ENDPOINT \|\| !env\.AUTH_PUBLIC_KEY \|\| !env\.LOGIN_RETURN\) return answer\(503/);
  });
  it('asks for the link first; the list is touched only after that worked, and only when the box was ticked', () => {
    const ask = code.indexOf('env.AUTH_ENDPOINT}?redirect_to'); const ok = code.indexOf('if (!sent.ok) return'); const list = code.indexOf('fetch(env.LEAD_ENDPOINT');
    expect(ask).toBeGreaterThan(0); expect(ok).toBeGreaterThan(ask); expect(list).toBeGreaterThan(ok);
    expect(code).toContain('b.also === true && b.consent === LOGIN_BOX_CONSENT');
    expect(code).toContain("'x-lead-checked': 'login'");
    expect(LOGIN_BOX_CONSENT).toBe(LOGIN_CONSENT_VERSION);
  });
  it('sends the cleaned source tag with the sign-in request, for a new account', () => {
    expect(code).toContain('...(src ? { data: { src } } : {})');
    expect(code).toContain('TAG.test(b.src) ? b.src : null');
  });
  it('the sign-up rules: the log-in page and its consent go together, and only together', () => {
    expect(SOURCE_PAGES).toContain('join_login');
    const f = { email: 'a@example.com' };
    expect(checkLead({ ...f, page: 'join_login', consent: LOGIN_CONSENT_VERSION, src: 'fb_page' }, [])).toMatchObject({ ok: true, lead: { source_page: 'join_login', source_tag: 'fb_page', consent_text_version: LOGIN_CONSENT_VERSION } });
    // a page still open from before 12/17 sends the old box's version: kept as shown, not refused
    expect(checkLead({ ...f, page: 'join_login', consent: 'login-2026-12-15a' }, [])).toMatchObject({ ok: true, lead: { consent_text_version: 'login-2026-12-15a' } });
    expect(checkLead({ ...f, page: 'join_login', consent: '2026-12-15a' }, [])).toEqual({ ok: false, error: 'bad_request' });
    expect(checkLead({ ...f, page: 'join', consent: LOGIN_CONSENT_VERSION }, [])).toEqual({ ok: false, error: 'bad_request' });
  });
  it('the sign-up function skips its own bot check ONLY for the log-in page AND the proxy secret; a browser can never claim it', () => {
    expect(lead).toContain("const checkedUpstream = viaProxy && checked.lead.source_page === LOGIN_PAGE && req.headers.get('x-lead-checked') === 'login';");
    expect(lead).toContain("if (checked.lead.source_page === LOGIN_PAGE && !checkedUpstream) return json(403, { error: 'try_again' });");
    expect(lead.indexOf('if (!checkedUpstream) {')).toBeLessThan(lead.indexOf('turnstile/v0/siteverify'));
  });
});

describe('B5: the migration draft', () => {
  const body = sql.replace(/^\s*--.*$/gm, '');
  it('is marked applied and says which shape was chosen', () => {
    expect(sql).toContain('STATUS: APPLIED 2026-12-15');
    expect(sql).toContain('SHAPE CHOSEN: its own small table, filled by a trigger');
  });
  it('the table is closed to the public key and to members; the tag is cleaned the same way', () => {
    expect(body).toContain('revoke all on public.member_signup_source from public, anon, authenticated;');
    expect((body.match(/\^\[A-Za-z0-9_\]\{1,24\}\$/g) ?? []).length).toBe(2);
    expect(body).toContain("'join','join_login'");
  });
  it('the trigger can never block a sign-up', () => {
    expect(body).toMatch(/exception when others then\s+null;/);
    expect(body).toContain('after insert on auth.users');
  });
});

describe('B6/B7: the Facebook line', () => {
  it("is Ledger's words, passes the tier-1 lint, and links only the join host's /login/", () => {
    expect(LOGIN_DOOR_TEXT).toBe('See the HitMaster Web App. Log in now.');
    expect(lintCaption(LOGIN_DOOR_TEXT, 1).violations.filter(v => v.blocking)).toEqual([]);
    expect(loginDoorUrl('fb_group')).toBe(`https://${JOIN_HOST}/login/?src=fb_group`);
    expect(loginDoorUrl('fb_page')).toBe(`https://${JOIN_HOST}/login/?src=fb_page`);
  });
  it('no new exception: with the switch off there is no line, and the valve still blocks the address', () => {
    expect(JOIN_LINK_LIVE).toBe(true); // PW8 2026-12-17: the operator turned both Facebook switches on.
    expect(loginDoorLine('fb_group', false)).toBeNull();
    const line = loginDoorLine('fb_group', true)!;
    expect(line).toBe(`See the HitMaster Web App. Log in now. https://${JOIN_HOST}/login/?src=fb_group`);
    expect(valveHits(line, false).map(h => h.rule)).toEqual(['join-link-not-live']);
    expect(valveHits(line, true)).toEqual([]);
    expect(lintCaption(line, 1).violations.filter(v => v.blocking)).toEqual([]);   // on (PW8): the join line passes the caption lint
  });
});
