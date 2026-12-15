// MKT-110 — the welcome email, ruled design (Ledger 2026-12-15 12:47 PM, Part A). Built, never sent.
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { EMAIL_COPY, renderLeadEmail, withSrc, type LeadEmailInput } from '../lib/leadEmail';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../constants/proOffer';
import { lintText } from '../site/lint';
import { CROP, sourcePath, stillPath } from '../scripts/email-board-still';

const root = join(__dirname, '..');
const base: LeadEmailInput = {
  date: '2026-12-15', today: '2026-12-15', numbers: ['681', '094', '640', '034', '843', '854'], setAt: '8:23 AM', setBeforeDraws: true, graded: true, imageUrl: 'https://img.example/board.jpg',
  webAppUrl: `https://app.${SEARCH_SITE_HOST}/sign-in`, freeGroupUrl: 'https://www.facebook.com/groups/3851453614997541', proFacebookUrl: SOCIAL_PRO_URL, gradedUrl: 'https://site.example/today/',
  unsubscribeUrl: 'https://site.example/u/abc', postalAddress: '100 Sample Street, Sample City, ST 00000',
};
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));

describe('the welcome email (Ledger 12:47 PM order, Part A)', () => {
  const m = renderLeadEmail(base);
  it("A2: today's board reads as today's", () => {
    expect(m.isToday).toBe(true);
    expect(m.subject).toBe("Today's six numbers: Tuesday, December 15");
    expect(m.html).toContain(">Today's board</h1>");
    expect(m.html).toContain("These six are posted for all of today's draws, Midday and Evening. We grade them after the draws and keep every match and every miss.");
    expect(m.html).toContain('>See how they graded</a>');
  });
  it('A2: an older board goes out under ITS OWN date, never as today', () => {
    const o = renderLeadEmail({ ...base, today: '2026-12-16' });
    expect(o.isToday).toBe(false);
    expect(o.subject).toBe('Six numbers for Tuesday, December 15');
    expect(o.html).toContain('>The board for Tuesday, December 15</h1>');
    expect(o.html).toContain("all of that day's draws, Midday and Evening.");
    expect(o.html + o.text).not.toMatch(/Today's|today's/);
    expect(() => renderLeadEmail({ ...base, date: '2026-12-16' })).toThrow(/after today/);
  });
  it('A2: a day with no posted board is never sent as a board', () => {
    expect(() => renderLeadEmail({ ...base, numbers: [] })).toThrow(/never sent as a board/);
    expect(() => renderLeadEmail({ ...base, numbers: ['681', '094', '640', '034', '843'] })).toThrow(/six/);
  });
  it('A4: the "Set … Eastern" line shows only when the board passed the late-board test', () => {
    expect(m.html).toContain("Set 8:23 AM Eastern, before the day's draws.");
    for (const v of [{ setBeforeDraws: false }, { setBeforeDraws: undefined }, { setAt: undefined }]) {
      const x = renderLeadEmail({ ...base, ...v });
      expect(x.html + x.text).not.toMatch(/Set .* Eastern/);
    }
  });
  it('A5: the picture is the reel still, cut under the "GENERATED" label, with the numbers as its alt text', () => {
    expect(sourcePath('2026-12-15')).toBe('assets/marketing/allday_reels/ui_allday_20261215.mp4');
    expect(stillPath('2026-12-15')).toBe('assets/marketing/email/board_allday_2026-12-15.jpg');
    expect(CROP).toEqual({ w: 1080, h: 794, x: 0, y: 166 });
    expect(m.html).toContain(`<img src="https://img.example/board.jpg" width="560" alt="Today's six numbers, in posted order: 681, 094, 640, 034, 843, 854."`);
    expect(m.html).toContain('<a href="https://site.example/today/?src=email"><img');
    expect(m.text).toContain('681   094   640   034   843   854');
  });
  // MKT-111 (Ledger 2026-12-15): no picture of an open board; the grid carries the reel look and the ENERGY line.
  it('a picture is refused unless the day is fully graded; an open board goes out as the tile grid in the reel look', () => {
    expect(() => renderLeadEmail({ ...base, graded: false })).toThrow(/only for a fully graded board/);
    expect(() => renderLeadEmail({ ...base, graded: undefined })).toThrow(/only for a fully graded board/);
    const g = renderLeadEmail({ ...base, graded: false, imageUrl: undefined, energies: [95, 93, 97, 91, 90, 88] });
    expect(g.hasPicture).toBe(false);
    expect(g.html).not.toContain('<img');
    expect((g.html.match(/background:#14102B;border:1px solid #5B2333/g) ?? []).length).toBe(6);
    expect((g.html.match(/color:#FF5A4F/g) ?? []).length).toBe(6);
    expect([...g.html.matchAll(/>ENERGY (\d+)<\/div>/g)].map(m => +m[1])).toEqual([95, 93, 97, 91, 90, 88]);
    expect(renderLeadEmail({ ...base, imageUrl: undefined }).html).not.toContain('ENERGY');   // no values given: no line
    expect(() => renderLeadEmail({ ...base, imageUrl: undefined, energies: [1, 2, 3] })).toThrow(/six values/);
  });
  it('A6: with no hosted picture the six-tile grid is drawn, in posted order, and the alt text stays', () => {
    const g = renderLeadEmail({ ...base, imageUrl: undefined });
    expect(g.hasPicture).toBe(false);
    expect(g.html).not.toContain('<img');
    expect(g.html).toContain(`aria-label="Today's six numbers, in posted order: 681, 094, 640, 034, 843, 854."`);
    const order = base.numbers.map(n => g.html.indexOf(`>${n}</div>`));
    expect(order.every(x => x > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const p of EMAIL_COPY.posted) expect(g.html).toContain(` &middot; ${p}</span></div>`);
    expect(renderLeadEmail({ ...base, imageUrl: '' }).hasPicture).toBe(false);
  });
  it('A7: two doors, the web app first and gold, the free group second and outlined', () => {
    expect(m.html).toContain('>Two ways to get the board every morning</h2>');
    expect(m.html.indexOf('Log in to the HitMaster web app')).toBeLessThan(m.html.indexOf('Join the free group on Facebook'));
    expect((m.html.match(/bgcolor="#FBBF24"/g) ?? []).length).toBe(1);
    expect(m.html).toMatch(/bgcolor="#FBBF24"[^>]*><a href="https:\/\/app\.[a-z.]+\/sign-in\?src=email"/);
    expect(m.html).toContain(`${SEARCH_SITE_HOST} · Use this email. We send a one-time link, no password.`);
    expect(m.html).toContain('>Free either way. Same six numbers.</p>');
  });
  it('A8: the Pro line is one light line under the doors, site link only when that door exists, price from the one constant', () => {
    expect(m.html.indexOf('Join the free group on Facebook')).toBeLessThan(m.html.indexOf('Pro gets all 18 numbers'));
    expect(m.html).toContain(`Midday, Evening and All-Day. ${PRO_PRICE_DISPLAY}.`);
    expect(m.html).not.toContain(EMAIL_COPY.proSite);
    expect(m.html).not.toMatch(/soon/i);
    const open = renderLeadEmail({ ...base, proSiteUrl: 'https://site.example/pro' });
    expect(open.html).toMatch(/Go Pro on the site<\/a> &middot; <a [^>]*>Go Pro on Facebook<\/a>/);
    expect(renderLeadEmail({ ...base, proFacebookUrl: '' }).html).not.toContain('Pro gets all 18');
  });
  it('A9: every link carries src=email, and no link holds an address', () => {
    for (const x of [m, renderLeadEmail({ ...base, proSiteUrl: 'https://site.example/pro?plan=month', imageUrl: undefined })]) {
      const all = hrefs(x.html);
      expect(all.length).toBeGreaterThanOrEqual(5);
      for (const h of all) { expect(h).toMatch(/[?&]src=email(&|#|$)/); expect(h).not.toMatch(/@|%40/i); }
      for (const u of x.text.match(/https:\/\/\S+/g) ?? []) expect(u).toMatch(/[?&]src=email/);
    }
    expect(withSrc('https://a.example/x')).toBe('https://a.example/x?src=email');
    expect(withSrc('https://a.example/x?y=1#z')).toBe('https://a.example/x?y=1&src=email#z');
    expect(withSrc('https://a.example/x?src=fb_group')).toBe('https://a.example/x?src=fb_group');
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: 'https://site.example/u?e=someone@example.com' })).toThrow(/holds an address/);
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: 'https://site.example/u?e=someone%40example.com' })).toThrow(/holds an address/);
  });
  it('A10: REFUSES to build without an unsubscribe link, a postal address, or a web app address on the real domain', () => {
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: '' })).toThrow(/unsubscribe/);
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: 'http://not-secure.example/u' })).toThrow(/unsubscribe/);
    expect(() => renderLeadEmail({ ...base, postalAddress: '' })).toThrow(/postal/);
    for (const bad of ['', 'https://hitmasterzk-app.pages.dev/sign-in', 'https://preview.hitmasterzk-app.pages.dev/sign-in', `https://not${SEARCH_SITE_HOST}/sign-in`, `http://${SEARCH_SITE_HOST}/sign-in`]) {
      expect(() => renderLeadEmail({ ...base, webAppUrl: bad })).toThrow(/real domain/);
    }
    expect(() => renderLeadEmail({ ...base, webAppUrl: `https://${SEARCH_SITE_HOST}/sign-in` })).not.toThrow();
    expect(m.html).toContain('<a href="https://site.example/u/abc?src=email"');
    expect(m.html).toContain('100 Sample Street');
  });
  it("its words pass the public site's copy law", () => {
    const words = Object.values(EMAIL_COPY).flat().join(' \n ').replace(EMAIL_COPY.definition, '');
    expect(lintText('email', 'copy', words)).toEqual([]);
  });
  it('loads nothing but the one picture: no script, no tracker, no outside style', () => {
    expect(m.html).not.toMatch(/<script|<link|@import|<iframe|pixel|utm_/i);
    expect((m.html.match(/<img/g) ?? []).length).toBe(1);
  });
  it('NOTHING in the repo sends it', () => {
    const files = execSync('git ls-files -co --exclude-standard -- app components lib hooks scripts supabase/functions site join', { cwd: root }).toString().split('\n').filter(f => /\.(ts|tsx|js|mjs)$/.test(f));
    const users = files.filter(f => { try { return /renderLeadEmail|lib\/leadEmail/.test(readFileSync(join(root, f), 'utf8')); } catch { return false; } }).sort();
    expect(users.filter(f => f !== 'lib/leadEmail.ts')).toEqual(['scripts/email-preview.ts']);
    expect(readFileSync(join(root, 'scripts/email-preview.ts'), 'utf8')).not.toMatch(/fetch\(|ses|smtp|sendEmail/i);
    expect(readFileSync(join(root, 'supabase/functions/web-lead/index.ts'), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')).not.toMatch(/leadEmail|sendEmail|amazonaws/i);
  });
});
