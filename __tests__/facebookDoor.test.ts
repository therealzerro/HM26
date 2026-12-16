/** LAUNCH-1 section 5: the Facebook door, one switch (FB_SITE_LINK_LIVE), off. */
import fs from 'fs';
import path from 'path';
import { FB_SITE_LINK_LIVE, JOIN_HOST, JOIN_LINK_ON, REEL_CARD_LINES, REEL_OPEN_LINE, SEARCH_SITE_HOST, valveHits } from '@/constants/searchSite';
import { SOCIAL_PRO_URL } from '@/constants/proOffer';
import { buildBufferTexts } from '@/lib/social/bufferPlan';
import { loginDoorLine, withoutFreeLink } from '@/lib/social/loginDoor';
import { lintPage, lintWords, readable } from '@/join/lint';
import { loginPage } from '@/join/render';
import { webLine, webLineGraph } from '@/scripts/reel-web-line';
import { DOORS, RECORD, doors, said, turnOn } from '@/scripts/launch-switch';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FREE = 'https://www.facebook.com/groups/3851453614997541', PRO = SOCIAL_PRO_URL;

describe('the web app line', () => {
  test('is off, and then an assembler gets nothing to add', () => {
    expect(FB_SITE_LINK_LIVE).toBe(false); expect(webLine(30, 20, 6, 'vid', '/nowhere')).toBeNull();
  });
  test('says exactly the ordered words, and a caption still may not carry the address', () => {
    expect(REEL_OPEN_LINE).toBe(`WEB APP OPEN · ${SEARCH_SITE_HOST.toUpperCase()}`);
    expect([...REEL_CARD_LINES]).toEqual(['THE WEB APP IS OPEN', SEARCH_SITE_HOST.toUpperCase(), 'LOG IN FREE']);
    for (const live of [false, true]) expect(valveHits(REEL_OPEN_LINE, live).map(h => h.rule)).toEqual(['no-search-site-link']);
  });
  test('shows for the first three seconds and on the end card, and refuses a card too short for it', () => {
    const g = webLineGraph(7, 'vid', 'wlv', 30, 23.5);
    expect(g).toContain("enable='lt(t,3)'"); expect(g).toContain("enable='gte(t,26.1)'"); expect(g).toContain('[8:v]');
    expect(() => webLineGraph(7, 'vid', 'wlv', 30, 27)).toThrow('too short');
  });
  test('every assembler carries it', () => {
    for (const f of ['allday-reels', 'verification-reel', 'record-reel']) { const s = read(`scripts/assemble-${f}.ts`); expect(s).toContain('wl.inputs'); expect(s).toContain('wl.graph'); expect(s).toContain('wl.out'); }
  });
});


describe('5a: the Free group link leaves the post; the web app line goes in the first comment', () => {
  const cfg = { freeGroupUrl: FREE, proUrl: PRO };
  const reel = (kind: string) => ({ kind, reel_date: '2026-12-18', caption: 'Six signals, graded the same day.' });
  const build = (kind: string, open: boolean) => buildBufferTexts(reel(kind), cfg, '2026-12-18', open);
  test('off: every text is as before', () => {
    expect(FB_SITE_LINK_LIVE).toBe(false);
    expect(buildBufferTexts(reel('allday_free'), cfg, '2026-12-18')).toEqual(build('allday_free', false));
    expect(build('allday_free', false).fbCaption).toContain(FREE); expect(build('allday_free', false).firstComment).toContain(FREE);
    expect(withoutFreeLink(`Free group → ${FREE}`)).toContain(FREE);
  });
  test('on: no link in the body, one web app link in the comment; the Pro link stays', () => {
    for (const kind of ['allday_free', 'verify', 'verify_midday', 'allday_public']) {
      const t = build(kind, true);
      expect(t.fbCaption).not.toMatch(/https?:|hitmasterzk\.com/i);
      expect(t.firstComment!.split(JOIN_HOST)).toHaveLength(2); expect(t.firstComment).not.toContain(FREE);
      expect(t.firstComment!.includes(PRO)).toBe(kind.startsWith('verify') && kind !== 'verify_public');
      // With the constant still off, the only thing the lint holds against the comment is the switch itself.
      expect(t.lint.firstComment!.problems.filter(p => !p.startsWith("join-link-not-live"))).toEqual([]);
    }
    expect(build('midday_pro', true)).toEqual(build('midday_pro', false));
    expect(build('allday_public', true).ytDescription).toBe(build('allday_public', false).ytDescription);
  });
  test('the body helper drops a pointer line whole and keeps the sentence of any other', () => {
    expect(withoutFreeLink(`Full reports, free: ${FREE}\n\nThe brief.\n\n👇 ${FREE}`, true)).toBe('The brief.');
    expect(withoutFreeLink(`Graded in public. Free in our group: ${FREE}`, true)).toBe('Graded in public. Free in our group.');
    expect(withoutFreeLink(`Pro: ${PRO}`, true)).toBe(`Pro: ${PRO}`);
  });
  test('5c: the switch opens the join address and nothing else', () => {
    expect(JOIN_LINK_ON).toBe(false);
    expect(valveHits(loginDoorLine('fb_page', true)!, true)).toEqual([]);
    for (const s of [`https://${SEARCH_SITE_HOST}`, `app.${SEARCH_SITE_HOST}`, 'preview.hitmasterzk-app.pages.dev']) expect(valveHits(s, true)).toHaveLength(1);
  });
});

describe('5d: /login/ once the switch is on', () => {
  test('carries the ruled words and passes the join lint; off, it is as before', () => {
    const on = loginPage(false, true);
    expect(readable(on)).toContain('The wait is over. The HitMaster web app is open.'); expect(readable(on)).toContain('Log in free. No card.');
    expect(lintPage('login/index.html', on, { index: false })).toEqual([]);
    expect(loginPage(false)).toBe(loginPage(false, false)); expect(loginPage(false)).not.toContain('The wait is over');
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
    expect(turnOn(src, good)).toContain('FB_SITE_LINK_LIVE: boolean = true;');
    expect(() => turnOn(src, good.map((l, i) => (i ? l : { ...l, ok: false })))).toThrow('stays off');
    expect(() => turnOn(src, [])).toThrow('stays off');
  });
  test('the switch is never on without its record', () => {
    if (!FB_SITE_LINK_LIVE) return;
    expect((JSON.parse(fs.readFileSync(RECORD, 'utf8')) as { lines: { ok: boolean }[] }).lines.every(l => l.ok)).toBe(true);
  });
});
