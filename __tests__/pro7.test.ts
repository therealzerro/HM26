/** PRO7-1 (Ledger 12/19 11:00 AM ET): "Pro free for 7 days". The database's own rules are checked by scripts/pro7/check.sh. */
import fs from 'fs';
import path from 'path';
import { buildJoin } from '../join/build';
import { onRequestGet } from '../join/functions/offer';
import { onRequestPost } from '../join/functions/login-link';
import { PRO7_APP, PRO7_PAGE } from '@/constants/pro7Copy';
import { offerFromUrl, pro7Address, pro7DaysLeft, pro7Ends } from '@/lib/pro7';
import { isProWeekFirstDay, isProWeekLastDay, proWeekHeader } from '@/lib/proWeek';
import { composeT1, T1_SWITCH, TEST_KINDS } from '@/lib/listMail';
import { composeAlert } from '@/lib/opsAlerts';
import { offerLines, profileLines } from '@/lib/social/postLink';
import { lintText } from '../site/lint';
import { launchChecks, SWITCHES } from '../supabase/functions/_shared/switches';
import { rosterPage } from '../supabase/functions/_shared/leadLink';
import { readTag } from '../console/content';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ENDS = '2026-12-26T20:05:00Z';   // Saturday 3:05 PM ET
const POSTAL = 'HitMaster, PO Box 1, Anytown FL 00000', LINKS = { unsubscribe: 'https://x.test/u?t=R.1', settings: 'https://x.test/u?t=R.1&p=settings', go: (d: string) => `https://x.test/u?go=${d}` };
const joined = (n: number) => [{ day: '2026-12-18', price: null, n }];

describe('the offer page', () => {
  const built = buildJoin({ index: true, analytics: true }), html = built.files['pro7/index.html'];
  it('is built clean, with the order\'s words', () => {
    expect(built.findings).toEqual([]);
    for (const t of ['Pro free for 7 days', 'All 18 signals (Midday, Evening, All-Day) at 8:30 AM ET', 'Start my 7 days']) expect(html).toContain(t);
    expect(html).toContain('tel:'); expect(html).toContain('data-pf='); expect(html).toContain('/record/?src=join'); expect(html).toContain('og-pro7.png');
    expect(html).not.toMatch(/risk-free|no catch|guarantee/i); expect(html.match(/<form/g)).toHaveLength(1);
  });
  it('the page for an ended offer is in it, word for word', () => { for (const t of ['This offer has ended', PRO7_PAGE.offLine]) expect(html).toContain(`data-off="${t.replace(/"/g, '&quot;')}"`); });
  it('every word passes the site\'s law', () => { for (const t of [...Object.values(PRO7_PAGE), ...Object.values(PRO7_APP)]) expect([t, lintText('x', 'x', t)]).toEqual([t, []]); });
  const run = (o: { on: boolean | null; search: string }) => {   // the page's own script, in a small stand-in page
    const js = html.slice(html.lastIndexOf(";(function(){var d=document,r=d.querySelector('[data-pro7]')")).split('</script>')[0];
    const asked: string[] = [], form = { attrs: { 'data-offer': 'pro7' } as Record<string, string>, removeAttribute(n: string) { delete this.attrs[n]; } }, h1 = { textContent: 'Pro free for 7 days', getAttribute: () => 'This offer has ended' };
    const page = { querySelectorAll: () => [h1] }, doc = { querySelector: (q: string) => (q === 'form' ? form : page) };
    const get = (u: string) => { asked.push(u); return Promise.resolve({ ok: o.on !== null, json: () => Promise.resolve({ on: o.on }) }); };
    new Function('document', 'location', 'window', 'fetch', js)(doc, { search: o.search }, { fetch: get }, get);
    return new Promise<{ asked: string[]; offer: boolean; head: string }>(r => setTimeout(() => r({ asked, offer: 'data-offer' in form.attrs, head: h1.textContent }), 5));
  };
  it('on: the offer stays; the visit carries its link', async () => { expect(await run({ on: true, search: '?src=ig' })).toEqual({ asked: ['/offer?src=ig'], offer: true, head: 'Pro free for 7 days' }); });
  it('off: the ended words, and the form no longer carries the offer', async () => { expect(await run({ on: false, search: '' })).toEqual({ asked: ['/offer?src=pro7'], offer: false, head: 'This offer has ended' }); });
  it('no answer: the offer stands, and the server decides', async () => { expect((await run({ on: null, search: '?src=<b>' })).offer).toBe(true); });
});

describe('its two servers', () => {
  const real = globalThis.fetch; afterEach(() => { globalThis.fetch = real; });
  const E = { AUTH_ENDPOINT: 'https://a.test/otp', AUTH_PUBLIC_KEY: 'k', LOGIN_RETURN: 'https://app.test/auth-callback', LEAD_ENDPOINT: 'https://b.test/functions/v1/web-lead' };
  const ask = async (b: Record<string, unknown>) => {
    const seen: { url: string; body: { data?: unknown } }[] = []; globalThis.fetch = (async (u: string, i: { body: string }) => { seen.push({ url: String(u), body: JSON.parse(i.body) }); return new Response('{}'); }) as never;
    const r = await onRequestPost({ request: new Request('https://j.test/login-link', { method: 'POST', body: JSON.stringify({ email: 'a@example.com', token: 't', ...b }) }), env: E }); expect(r.status).toBe(200);
    return { back: new URL(seen[0].url).searchParams.get('redirect_to'), data: seen[0].body.data };
  };
  it('the sign-in link carries the offer and the channel, for a new account and an old one', async () => {
    expect(await ask({ offer: 'pro7', src: 'pro7' })).toEqual({ back: 'https://app.test/auth-callback?offer=pro7', data: { src: 'pro7', offer: 'pro7' } });
    expect(await ask({ offer: 'pro7', src: 'ig' })).toEqual({ back: 'https://app.test/auth-callback?offer=pro7_ig', data: { src: 'ig', offer: 'pro7' } });
    expect(await ask({ src: 'ig' })).toEqual({ back: 'https://app.test/auth-callback', data: { src: 'ig' } }); expect((await ask({ offer: 'x&y' })).back).toBe('https://app.test/auth-callback');
  });
  it('/offer passes one question on, and nothing about the person', async () => {
    const seen: unknown[][] = []; globalThis.fetch = (async (...a: unknown[]) => { seen.push(a); return new Response('{"on":true}'); }) as never;
    const r = await onRequestGet({ request: new Request('https://j.test/offer?src=yt', { headers: { cookie: 'c=1' } }), env: E });
    expect(await r.json()).toEqual({ on: true }); expect(r.headers.get('Cache-Control')).toBe('no-store'); expect(seen).toEqual([['https://b.test/functions/v1/site-board?offer=pro7&src=yt']]);
    expect((await onRequestGet({ request: new Request('https://j.test/offer'), env: {} })).status).toBe(404);
  });
});

describe('the app', () => {
  it('reads the mark out of the return address, with the code behind it', () => {
    expect(offerFromUrl('https://a/auth-callback?offer=pro7#token_hash=abc&type=email')).toBe('pro7'); expect(offerFromUrl('https://a/auth-callback?offer=pro7_yt#x')).toBe('yt');
    for (const u of ['https://a/auth-callback', 'https://a/?offer=pro71', 'https://a/?offer=pro7_fb', 'https://a/?xoffer=pro7']) expect(offerFromUrl(u)).toBeNull(); expect(pro7Address('ig')).toBe('/pro7?from=ig');
  });
  it('says the end as a date and a time, Eastern', () => { expect(pro7Ends(ENDS)).toBe('They end Saturday, Dec 26, 3:05 PM ET.'); });
  it('the slim line counts days for this offer only', () => {
    const at = (h: number) => Date.parse(ENDS) - h * 3_600_000;
    expect([168, 167, 25, 24, 1].map(h => pro7DaysLeft(ENDS, at(h)))).toEqual(['Pro week: 7 days left', 'Pro week: 7 days left', 'Pro week: 2 days left', 'Pro week: 1 day left', 'Pro week: 1 day left']); expect(pro7DaysLeft(ENDS, at(0))).toBeNull();
    expect(proWeekHeader({ until: ENDS, offer: 'pro7' }, at(60))).toBe('Pro week: 3 days left'); expect(proWeekHeader({ until: ENDS }, at(60))).toBe('Pro week: ends Saturday, Dec 26.');
    expect(isProWeekFirstDay({ until: ENDS, offer: 'pro7' }, '2026-12-20')).toBe(false); expect(isProWeekLastDay({ until: ENDS, offer: 'pro7' }, '2026-12-25')).toBe(true);
  });
  it('the screen asks the server and gives nothing itself', () => { const t = read('components/member/MemberPro7.tsx'); expect(t).toContain("'member_pro7_claim'"); expect(t).not.toMatch(/setItem|isPro\s*=/); });
});

describe('the short links', () => {
  const page = 'https://join.example/pro7/';
  it('on: /pro7, /ig and /yt open the offer, each with its own code', () => {
    const on = offerLines(page, true, '/'); expect(on).toHaveLength(6); expect(on.every(l => l.includes(` ${page}?src=`) && l.endsWith(' 302'))).toBe(true);
    expect(on.find(l => l.startsWith('/ig '))).toContain('?src=ig&utm_source=instagram'); expect(on.find(l => l.startsWith('/yt/ '))).toContain('?src=yt&utm_source=youtube'); expect(on[0]).toContain('/pro7 https://join.example/pro7/?src=pro7&utm_source=facebook');
  });
  it('off: the profile links go home again; /pro7 still opens its page', () => { const off = offerLines(page, false, '/'); expect(off.slice(2)).toEqual(profileLines('/')); expect(off[0]).toContain(page); });
  it('the console reads the code back', () => { expect(readTag('pro7', '2026-12-20')).toEqual({ room: 'pro7_offer' }); });
});

describe('T1', () => {
  const make = (day: string, n: number) => composeT1(day, ENDS, joined(n), LINKS as never, POSTAL);
  it('the day before, with the order\'s sentences, the stop link and the spots left', () => {
    const r = make('2026-12-25', 2); if ('refusal' in r) throw new Error(r.refusal);
    expect(r.mail.subject).toBe('Your Pro week ends tomorrow'); for (const t of ['Keep Pro: subscribe on our Facebook Page ($4.99/mo) with the same email. Pro turns on by itself.', 'Flash sale: $2.49/mo while spots last. 3 spots left.', 'Saturday, Dec 26', LINKS.unsubscribe, POSTAL, 'facebook.com/HitMasterapp/subscribe']) expect(r.mail.text).toContain(t);
    expect(r.mail.text.startsWith(r.mail.preheader)).toBe(true); expect(r.mail.html).toContain('display:none'); expect(r.mail.text).not.toMatch(/\b\d-\d-\d\b/);
  });
  it('no spots, or the sale is over: no flash line', () => {
    const none = make('2026-12-25', 5); expect('mail' in none && none.mail.text).not.toMatch(/flash/i);
    const late = composeT1('2027-01-18', '2027-01-19T18:00:00Z', [], LINKS as never, POSTAL); expect('mail' in late && late.mail.text).not.toMatch(/flash/i);
  });
  it('never on another day', () => { expect(make('2026-12-24', 0)).toHaveProperty('refusal'); expect(make('2026-12-26', 0)).toHaveProperty('refusal'); });
  it('its switch asks for his own test first, and the stop page does not speak of a subscription', async () => {
    expect(T1_SWITCH).toBe('mail_t1'); expect(TEST_KINDS).toContain('T1');
    const facts = { linksToday: 0, linkArrived: true, catalogSize: 0, importProofDays: 0, listMailOn: true };
    expect((await launchChecks('mail_t1', facts, fetch)).map(l => l.ok)).toEqual([false, true]); expect((await launchChecks('mail_t1', { ...facts, mailTested: { T1: true } }, fetch)).every(l => l.ok)).toBe(true);
    expect(rosterPage('ask', 'R.x.y', 'T1')).not.toContain('Pro subscription');
  });
  it('is sent from the two presses only, never by a timer', () => { const f = read('supabase/functions/list-mail/index.ts'); expect(f.match(/after\(sendT1\(day\)\)/g)).toHaveLength(2); expect(read('supabase/migrations/2026_12_19_pro7.sql')).not.toMatch(/cron\./); });
});

it('the two switches: the offer, and T1', async () => {
  const s = SWITCHES.find(x => x.key === 'pro7')!; expect(s.once).toBeUndefined(); expect(read('supabase/migrations/2026_12_19_pro7.sql')).toContain("('pro7', true), ('mail_t1', false)");
  const get = (ok: boolean) => (async () => new Response(ok ? '<div data-pro7>' : 'gone', { status: ok ? 200 : 404 })) as never;
  const facts = { linksToday: 0, linkArrived: true, catalogSize: 0, importProofDays: 0 }; expect((await launchChecks('pro7', facts, get(true)))[0].ok).toBe(true); expect((await launchChecks('pro7', facts, get(false)))[0].ok).toBe(false);
});
it('a paying Pro who had the 7 days first: the alert and the evening summary say so', () => {
  const at = '2026-12-24T15:00:00Z', one = { at, email: 'x@example.com', source: 'facebook', states: ['FL'], joined_days: joined(1) };
  const m = composeAlert('pro', [{ ...one, offer: 'pro7' }], null, { console: 'https://c.test' })!; expect(m.subject).toMatch(/ · pro7$/); expect(m.text).toContain('Source: pro7: had the 7 free days first');
  expect(composeAlert('pro', [one], null, { console: 'https://c.test' })!.text).not.toContain('pro7');
});
