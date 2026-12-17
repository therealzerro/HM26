/** LAUNCH-1 section 5: the Facebook door, one switch (FB_SITE_LINK_LIVE), off. */
import fs from 'fs';
import path from 'path';
import { FB_SITE_LINK_LIVE, JOIN_HOST, JOIN_LINK_ON, REEL_END_CARD, REEL_OPEN_LINE, SEARCH_SITE_HOST, SEARCH_SITE_ORIGIN, valveHits } from '@/constants/searchSite';
import { SOCIAL_PRO_URL } from '@/constants/proOffer';
import { buildBufferTexts } from '@/lib/social/bufferPlan';
import { loginDoorLine, withoutFreeLink } from '@/lib/social/loginDoor';
import { lintPage, lintWords, readable } from '@/join/lint';
import { loginPage } from '@/join/render';
import { LOGIN } from '@/join/config';
import { webLine, webLineGraph } from '@/scripts/reel-web-line';
import { DOORS, RECORD, doors, said, turnOn } from '@/scripts/launch-switch';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FREE = 'https://www.facebook.com/groups/3851453614997541', PRO = SOCIAL_PRO_URL;

describe('the web app line', () => {
  test('is on (PW8), with its record; off, an assembler gets nothing to add', () => {
    // PW8 2026-12-17: the operator turned both Facebook switches on; these pin the live state.
    expect(FB_SITE_LINK_LIVE).toBe(true); expect(fs.existsSync(RECORD)).toBe(true);
    if (!FB_SITE_LINK_LIVE) expect(webLine(30, 20, 6, 'vid', '/nowhere')).toBeNull();
  });
  test('says exactly the ordered words, and a caption still may not carry the address', () => {
    expect(REEL_OPEN_LINE).toBe(`WEB APP OPEN · ${SEARCH_SITE_HOST.toUpperCase()}`);
    expect(REEL_END_CARD).toEqual({ eyebrow: 'THE WEB APP IS OPEN', host: SEARCH_SITE_HOST, signIn: 'SIGN IN FREE', proWeek: '7 DAYS OF PRO FREE' });
    // REEL-WEB-02: with the switch on, the plain home address passes; with it off, nothing does
    for (const live of [false, true]) expect(valveHits(REEL_OPEN_LINE, live, false).map(h => h.rule)).toEqual(['no-search-site-link']);
    expect(valveHits(REEL_OPEN_LINE, true, true)).toEqual([]);
  });
  test('shows for the first three seconds only (REEL-WEB-02: the end card is no longer drawn over)', () => {
    const g = webLineGraph(7, 'vid', 'wlv');
    expect(g).toContain("enable='lt(t,3)'"); expect(g).not.toContain('gte(t,'); expect(g).not.toContain('[8:v]');
  });
  test('every assembler carries it, and ends on the web app tail', () => {
    for (const f of ['allday-reels', 'verification-reel', 'record-reel']) {
      const s = read(`scripts/assemble-${f}.ts`); expect(s).toContain('wl.inputs'); expect(s).toContain('wl.graph'); expect(s).toContain('wl.out');
      expect(s).toMatch(/\nwebTail\(out, |\n  webTail\(out, /);
    }
  });
});


describe('5a: the Free group link leaves the post; the web app line goes in the first comment', () => {
  const cfg = { freeGroupUrl: FREE, proUrl: PRO };
  const reel = (kind: string) => ({ kind, reel_date: '2026-12-18', caption: 'Six signals, graded the same day.' });
  const build = (kind: string, open: boolean) => buildBufferTexts(reel(kind), cfg, '2026-12-18', open);
  test('off: every text is as before; the default follows the switch', () => {
    expect(buildBufferTexts(reel('allday_free'), cfg, '2026-12-18')).toEqual(build('allday_free', FB_SITE_LINK_LIVE));
    expect(build('allday_free', false).fbCaption).toContain(FREE); expect(build('allday_free', false).firstComment).toContain(FREE);
    expect(withoutFreeLink(`Free group → ${FREE}`, false)).toContain(FREE);
  });
  test('on: one link in the body (REEL-WEB-02: the site\'s home address), one web app link in the comment; the Pro link stays', () => {
    for (const kind of ['allday_free', 'verify', 'verify_midday', 'allday_public']) {
      const t = build(kind, true);
      expect(t.fbCaption).not.toMatch(/https?:/i);
      expect(t.fbCaption.match(/hitmasterzk\.com\S*/gi)).toEqual(['hitmasterzk.com']);
      expect(t.firstComment!.split(JOIN_HOST)).toHaveLength(2); expect(t.firstComment).not.toContain(FREE);
      expect(t.firstComment!.includes(PRO)).toBe(kind.startsWith('verify') && kind !== 'verify_public');
      // With the constant still off, the only thing the lint holds against the comment is the switch itself.
      expect(t.lint.firstComment!.problems.filter(p => !p.startsWith("join-link-not-live"))).toEqual([]);
    }
    expect(build('midday_pro', true)).toEqual(build('midday_pro', false));
    // CAPTION-FIX-1 (Ledger 12/17 11:25 AM): YouTube carries the web app line and the site's address in place of the Free group link.
    const yt = build('allday_public', true).ytDescription!;
    expect(yt).not.toContain(FREE); expect(yt.match(/hitmasterzk\.com\S*/gi)).toEqual(['hitmasterzk.com']);
    expect(build('allday_public', false).ytDescription).toContain(FREE);
  });
  test('the body helper drops a pointer line whole and keeps the sentence of any other', () => {
    expect(withoutFreeLink(`Full reports, free: ${FREE}\n\nThe brief.\n\n👇 ${FREE}`, true)).toBe('The brief.');
    expect(withoutFreeLink(`Graded in public. Free in our group: ${FREE}`, true)).toBe('Graded in public. Free in our group.');
    expect(withoutFreeLink(`Pro: ${PRO}`, true)).toBe(`Pro: ${PRO}`);
  });
  test('5c: the switch opens the join address and nothing else', () => {
    expect(JOIN_LINK_ON).toBe(true);   // PW8 2026-12-17: the operator turned both Facebook switches on; these pin the live state.
    expect(valveHits(loginDoorLine('fb_page', true)!, true)).toEqual([]);
    for (const s of [`https://${SEARCH_SITE_HOST}`, `app.${SEARCH_SITE_HOST}`, 'preview.hitmasterzk-app.pages.dev']) expect(valveHits(s, true)).toHaveLength(1);
    // REEL-WEB-02: with the web app switch on, the site's home address passes; a path, a subdomain or a test host never does
    for (const s of [`https://${SEARCH_SITE_HOST}`, `${SEARCH_SITE_HOST}/`, `www.${SEARCH_SITE_HOST}`, `Open it:\n${SEARCH_SITE_HOST}`]) expect([s, valveHits(s, true, true)]).toEqual([s, []]);
    for (const s of [`${SEARCH_SITE_ORIGIN}/today/`, `app.${SEARCH_SITE_HOST}`, `x.${SEARCH_SITE_HOST}`, 'hitmasterzk dot com', `${SEARCH_SITE_HOST}.evil.io`, 'preview.hitmasterzk-app.pages.dev']) expect([s, valveHits(s, true, true).length]).toEqual([s, 1]);
  });
});

describe('5d, replaced by AUTH-ID-1 (Ledger 12/17): /login/ says it makes a free account, with a sign-in side', () => {
  test('both faces pass the join lint, with and without the offer', () => {
    for (const week of [false, true]) {
      const on = loginPage(false, week);
      for (const w of [LOGIN.h1, LOGIN.h1In, LOGIN.cross, LOGIN.crossIn]) expect(readable(on)).toContain(w);
      expect(readable(on).includes('Get 7 days of everything free')).toBe(week); expect(readable(on)).not.toContain('The wait is over');
      expect(lintPage('login/index.html', on, { index: false })).toEqual([]);
    }
    expect(lintWords('x', 'Pay by card. No card needed.').map(f => f.rule)).toContain('no-payment');
  });
});

describe('5e: the launch check refuses', () => {
  const src = read('constants/searchSite.ts');
  const page = (body: string, status = 200, url = '') => (async () => ({ status, url, text: async () => body })) as unknown as typeof fetch;
  test('until the three addresses answer as ours', async () => {
    expect((await doors(page(DOORS.map(d => d.has).join(' ')))).map(l => l.ok)).toEqual([true, true, true]);
    expect((await doors(page('parked'))).some(l => l.ok)).toBe(false);
    expect((await doors(page(DOORS.map(d => d.has).join(' '), 404))).some(l => l.ok)).toBe(false);
    expect((await doors(page(DOORS.map(d => d.has).join(' '), 200, 'https://elsewhere.example/'))).some(l => l.ok)).toBe(false);
  });
  test('without the link, without a count, or at 150 and over', () => {
    expect(said([]).map(l => l.ok)).toEqual([false, false]);
    expect(said(['--link-arrived', '--sent=149']).map(l => l.ok)).toEqual([true, true]);
    for (const bad of ['--sent=150', '--sent=', '--sent=few']) expect(said(['--link-arrived', bad])[1].ok).toBe(false);
  });
  test('and turns the switch only when every line passed', async () => {
    const good = [...await doors(page(DOORS.map(d => d.has).join(' '))), ...said(['--link-arrived', '--sent=3'])];
    // The source is on since PW8; the refusal is tested on the same source with the switch line set back to off.
    const off = src.replace(/export const FB_SITE_LINK_LIVE: boolean = true;/, 'export const FB_SITE_LINK_LIVE: boolean = false;');
    expect(turnOn(off, good)).toContain('FB_SITE_LINK_LIVE: boolean = true;');
    expect(() => turnOn(off, good.map((l, i) => (i ? l : { ...l, ok: false })))).toThrow('stays off');
    expect(() => turnOn(off, [])).toThrow('stays off');
    expect(() => turnOn(src, good)).toThrow('already on');
  });
  test('the switch is never on without its record', () => {
    if (!FB_SITE_LINK_LIVE) return;
    expect((JSON.parse(fs.readFileSync(RECORD, 'utf8')) as { lines: { ok: boolean }[] }).lines.every(l => l.ok)).toBe(true);
  });
});
