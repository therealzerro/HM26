// MKT-109 (Ledger order 2026-12-15) — the rules of one sign-up to the web lead list.
import { readFileSync } from 'fs';
import { join } from 'path';
import { CONSENT_TEXT, CONSENT_VERSION, CONSENTS, LIST_MAIL_LIVE, LIMITS, checkLead, cleanEmail, cleanSourceTag, originAllowed } from '../supabase/functions/_shared/webLead';
import { STREAMS } from '../site/streams';

const root = join(__dirname, '..');
const fn = readFileSync(join(root, 'supabase/functions/web-lead/index.ts'), 'utf8');
const sql = readFileSync(join(root, 'supabase/migrations/2026_12_15_mkt109_web_leads.sql'), 'utf8');
const slugs = STREAMS.map(s => s.slug);

describe('one sign-up', () => {
  it('accepts a plain address, lower-cases it, refuses the rest', () => {
    expect(cleanEmail('  Sam.Reader+hm@Example.COM ')).toBe('sam.reader+hm@example.com');
    for (const bad of [null, 5, '', 'a@b', 'no-at.example.com', 'two@@example.com', 'a b@example.com', 'a@exa mple.com', 'a@example', 'a@.com', 'a@example..com', 'a..b@example.com', '<x>@example.com', 'a@example.c0m', 'x'.repeat(250) + '@example.com']) expect(cleanEmail(bad)).toBeNull();
  });
  it('?src= keeps letters, digits and underscore, 24 at most; anything else is dropped', () => {
    for (const ok of ['fb_group', 'fb_page', 'yt', 'lp_ad', 'newsletter', 'A1_b2', 'x'.repeat(24)]) expect(cleanSourceTag(ok)).toBe(ok);
    for (const bad of ['', 'fb-group', 'fb group', 'x'.repeat(25), '<script>', 'a.b', 'é', null, 7]) expect(cleanSourceTag(bad)).toBeNull();
  });
  it('a form is accepted only from a known page and with the consent sentence shown today', () => {
    const ok = { email: 'a@example.com', page: 'join', consent: CONSENT_VERSION, stream: 'florida', src: 'fb_group' };
    expect(checkLead(ok, slugs)).toEqual({ ok: true, lead: { email: 'a@example.com', stream: 'florida', source_page: 'join', source_tag: 'fb_group', consent_text_version: CONSENT_VERSION } });
    expect(checkLead({ ...ok, stream: 'atlantis', src: 'bad tag' }, slugs)).toEqual({ ok: true, lead: { email: 'a@example.com', stream: null, source_page: 'join', source_tag: null, consent_text_version: CONSENT_VERSION } });
    expect(checkLead({ ...ok, page: 'elsewhere' }, slugs)).toEqual({ ok: false, error: 'bad_request' });
    expect(checkLead({ ...ok, consent: 'old' }, slugs)).toEqual({ ok: false, error: 'bad_request' });
    expect(checkLead({ ...ok, email: 'nope' }, slugs)).toEqual({ ok: false, error: 'email' });
    expect(checkLead(null, slugs)).toEqual({ ok: false, error: 'bad_request' });
    expect(CONSENT_TEXT).toBe("We'll send you one scored board, then write when the daily email starts. Free. Unsubscribe any time. 18 and over.");
  });
  it('only a listed origin may call from a browser; no wildcard', () => {
    expect(originAllowed('https://a.example', ['https://a.example'])).toBe(true);
    for (const o of [null, '', 'https://a.example.evil.test', 'http://a.example']) expect(originAllowed(o, ['https://a.example'])).toBe(false);
    expect(fn).not.toMatch(/Allow-Origin': '\*'/);
  });
});

describe('the function and the table', () => {
  it("the function's state list is the site's", () => {
    expect(/LEAD_STREAMS = '([^']+)'/.exec(fn)![1].split(',')).toEqual(slugs);
  });
  it('the function checks the bot check before the database, sends no email, and never logs an address', () => {
    expect(fn.indexOf('turnstile/v0/siteverify')).toBeGreaterThan(0);
    expect(fn.indexOf('turnstile/v0/siteverify')).toBeLessThan(fn.indexOf('rpc/web_lead_add'));
    expect(fn).toMatch(/!TURNSTILE_SECRET\) return json\(503/); // no secret set = every call refused
    const code = fn.split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    expect(code).not.toMatch(/sendEmail|smtp|resend|mailgun|amazonaws|\/auth\/v1\/otp/i);
    expect(code.match(/fetch\(/g)).toHaveLength(2); // Cloudflare's bot check and our own database, nothing else
    for (const line of fn.split('\n').filter(l => /console\./.test(l))) expect(line).not.toMatch(/email|\bip\b/);
    // MKT-111: one success answer for a new and a repeat address alike; it now also carries the device token when the operator has set its secret.
    expect((fn.match(/return json\(200,/g) ?? []).length).toBe(1);
    expect(fn).toContain("// 'added' and 'already' answer alike, token included (MKT-111)");
    expect(fn).toContain('return json(200, { ok: true, ...(MEMBER_SECRET.length >= MIN_MEMBER_SECRET ? { token: await mintMemberToken(MEMBER_SECRET, Date.now()) } : {}) });');
  });
  it('the table is closed to the public key and to members; one function writes it; limits match', () => {
    expect(sql).toMatch(/revoke all on public\.web_leads, public\.web_lead_attempts from public, anon, authenticated;/);
    expect(sql).toMatch(/enable row level security;[\s\S]*enable row level security;/);
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).toMatch(/revoke all on function public\.web_lead_add\([^)]*\) from public, anon, authenticated;/);
    expect(sql).toMatch(/revoke all on function public\.web_leads_summary\(int\) from public, anon, authenticated;/);
    expect(sql).toContain(`if n_addr >= ${LIMITS.perAddressPerHour} or n_net >= ${LIMITS.perNetworkPerHour} then return 'limited'`);
    expect(sql.match(/insert into web_leads/g)).toHaveLength(1);
    for (const col of ['email', 'stream', 'source_page', 'source_tag', 'consent_text_version', 'created_at', 'confirmed_at', 'unsubscribed_at']) expect(sql).toMatch(new RegExp(`\\n  ${col}\\s`));
  });
  it('nothing else in the repo writes or reads the table', () => {
    const { execSync } = require('child_process');
    const files = execSync("git ls-files -co --exclude-standard -- app components lib hooks scripts supabase/functions site join", { cwd: root }).toString().split('\n').filter((f: string) => /\.(ts|tsx|js|mjs)$/.test(f) && f !== 'supabase/functions/web-lead/index.ts' && f !== 'join/functions/lead.ts');
    for (const f of files) { const src = (() => { try { return readFileSync(join(root, f), 'utf8'); } catch { return ''; } })(); expect([f, /rest\/v1\/web_leads|from\('web_leads'\)|rpc\/web_lead_add/.test(src)]).toEqual([f, false]); }
  });
});

// MKT-110 C2 (Ledger 2026-12-15): the "starts soon" lines are redrafted and wait behind one switch.
describe('the redrafted list lines (drafts, switch off)', () => {
  const { LEAD_COPY_NEXT } = require('../constants/leadCopyNext');
  const { leadPrivacy } = require('../site/render');
  const { privacyParas, COPY } = require('../join/config');
  const { lintDailyEmail, lintText } = require('../site/lint');
  const { lintWords } = require('../join/lint');
  const STALE = /starts soon|once it starts|No email is sent yet|will carry/i;
  it('the switch is OFF: the pages and the consent read as they did', () => {
    expect(LIST_MAIL_LIVE).toBe(false);
    expect(CONSENT_VERSION).toBe('site-2026-12-18a');
    expect(lintDailyEmail('/', CONSENTS['2026-12-15a']).map((x: { rule: string }) => x.rule)).toEqual(['no-daily-email-yet']);   // Ledger 12/17 2:55 PM
    expect([...lintDailyEmail('/', CONSENT_TEXT), ...lintText('/', 'body', CONSENT_TEXT)]).toEqual([]);
    expect(COPY.done).toBe("You're on the list. One scored board is coming to your email, and we'll write when the daily email starts.");
    // CONSENT-WORDS-1: true of what happens today, on both pages. Opens and taps ARE recorded by the mail service (its event record, read 12/18).
    const join = privacyParas().map((p: [string, string]) => p[1]).join(' ');
    for (const t of [leadPrivacy(), join]) {
      for (const line of ['to send you the board by email.', 'Our email is delivered by Brevo, which handles your address to deliver it.', 'records whether an email is opened and which links are tapped.', 'When you open a link in an email, we note the day and the network address it came from.', 'Every email carries an Unsubscribe link.']) expect(t).toContain(line);
      expect(t).not.toMatch(/No email is sent yet|once it starts|will carry|Amazon|anyone\./);
    }
    expect(privacyParas().length).toBe(6);
  });
  it('the old consent sentence is kept word for word, and the new wording is a new version', () => {
    expect(CONSENTS['2026-12-15a']).toBe('One email a day. Free. Unsubscribe any time. 18 and over.');
    expect(Object.keys(CONSENTS)).toEqual(['2026-12-15a', '2026-12-15b', 'login-2026-12-15a', 'join-2026-12-17a', 'site-2026-12-17a', 'login-2026-12-17a', 'site-2026-12-18a', 'join-2026-12-18a']);
    expect(CONSENTS['site-2026-12-17a']).toBe("We'll write when the daily board email starts. Free. Unsubscribe any time. 18 and over.");
    expect(CONSENTS['2026-12-15b']).not.toBe(CONSENTS['2026-12-15a']);
  });
  it('the function takes either known version and keeps the one the page showed; anything else is refused', () => {
    const f = { email: 'a@example.com', page: 'join' };
    for (const v of ['2026-12-15a', '2026-12-15b', 'join-2026-12-17a', 'site-2026-12-17a', 'site-2026-12-18a', 'join-2026-12-18a']) expect(checkLead({ ...f, consent: v }, [])).toMatchObject({ ok: true, lead: { consent_text_version: v } });
    for (const v of ['2026-12-15c', '', 'toString', '__proto__', undefined, 7]) expect(checkLead({ ...f, consent: v }, [])).toEqual({ ok: false, error: 'bad_request' });
  });
  it('no draft says email has not started, and every draft passes both word lists', () => {
    const drafts = [...Object.values(LEAD_COPY_NEXT) as string[], CONSENTS['2026-12-15b'], leadPrivacy(true), ...privacyParas(true).flat()];
    for (const d of drafts) { expect(d).not.toMatch(STALE); expect(lintText('draft', 'copy', d)).toEqual([]); expect(lintWords('draft', d)).toEqual([]); }
    expect(privacyParas(true).map((p: [string, string]) => p[0])).toEqual(['What this page collects', 'Why', 'The email', 'The log-in page', 'The bot check', 'How to be removed']);
    expect(leadPrivacy(true)).toContain('Every email carries an Unsubscribe link.');
  });
});
