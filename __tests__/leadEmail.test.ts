// MKT-110 (operator 2026-12-15) — the sign-up email: board picture, free ask, light Pro line. Built, never sent.
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { EMAIL_COPY, renderLeadEmail, type LeadEmailInput } from '../lib/leadEmail';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../constants/proOffer';
import { lintText } from '../site/lint';
import { CROP, sourcePath, stillPath } from '../scripts/email-board-still';

const root = join(__dirname, '..');
const base: LeadEmailInput = {
  date: '2026-12-15', numbers: ['681', '094', '640', '034', '843', '854'], setAt: '8:23 AM', imageUrl: 'https://img.example/board.jpg',
  freeGroupUrl: 'https://www.facebook.com/groups/3851453614997541', proFacebookUrl: SOCIAL_PRO_URL, todayUrl: 'https://site.example/today/',
  unsubscribeUrl: 'https://site.example/u/abc', postalAddress: '100 Sample Street, Sample City, ST 00000',
};

describe('the sign-up email', () => {
  const m = renderLeadEmail(base);
  it('carries the board picture with the six numbers as its alt text, linked to today', () => {
    expect(m.subject).toBe("Today's six numbers: Tuesday, December 15");
    expect(m.html).toContain('<img src="https://img.example/board.jpg" width="560" alt="Today&#39;s six numbers, in posted order: 681, 094, 640, 034, 843, 854."'.replace('&#39;', "'"));
    expect(m.html).toContain('<a href="https://site.example/today/"><img');
    expect(m.text).toContain('681   094   640   034   843   854');
  });
  it('free ask first and as the one button; Pro is one light line below it', () => {
    expect(m.html.indexOf(EMAIL_COPY.freeGroup)).toBeLessThan(m.html.indexOf('Pro gets all 18 numbers'));
    expect((m.html.match(/bgcolor="#FBBF24"/g) ?? []).length).toBe(1);
    expect(m.html).toContain(`Midday, Evening and All-Day. ${PRO_PRICE_DISPLAY}.`);
    expect(m.html).toContain(`<a href="${SOCIAL_PRO_URL}"`);
  });
  it('a door that is not open is left out, never shown as coming', () => {
    expect(m.html).not.toContain(EMAIL_COPY.freeAccount);
    expect(m.html).not.toContain(EMAIL_COPY.proSite);
    expect(m.html).not.toMatch(/soon/i);
    const open = renderLeadEmail({ ...base, freeAccountUrl: 'https://site.example/join', proSiteUrl: 'https://site.example/pro' });
    expect(open.html).toContain('<a href="https://site.example/join"');
    expect(open.html).toContain(EMAIL_COPY.proSite);
    const noPro = renderLeadEmail({ ...base, proFacebookUrl: '' });
    expect(noPro.html).not.toContain('Pro gets all 18');
  });
  it('REFUSES to build without an unsubscribe link or a postal address', () => {
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: '' })).toThrow(/unsubscribe/);
    expect(() => renderLeadEmail({ ...base, unsubscribeUrl: 'http://not-secure.example/u' })).toThrow(/unsubscribe/);
    expect(() => renderLeadEmail({ ...base, postalAddress: '' })).toThrow(/postal/);
    expect(() => renderLeadEmail({ ...base, numbers: ['681'] })).toThrow(/six/);
    expect(m.html).toContain('<a href="https://site.example/u/abc"');
    expect(m.html).toContain('100 Sample Street');
  });
  it("its words pass the public site's copy law", () => {
    const words = Object.values(EMAIL_COPY).join(' \n ').replace(EMAIL_COPY.definition, '');
    expect(lintText('email', 'copy', words)).toEqual([]);
  });
  it('loads nothing but the one picture: no script, no tracker, no outside style', () => {
    expect(m.html).not.toMatch(/<script|<link|@import|<iframe|pixel|utm_/i);
    expect((m.html.match(/<img/g) ?? []).length).toBe(1);
  });
  it('the picture comes from the reel capture, cut to the grid', () => {
    expect(sourcePath('2026-12-15')).toBe('assets/marketing/allday_reels/ui_allday_20261215.mp4');
    expect(stillPath('2026-12-15')).toBe('assets/marketing/email/board_allday_2026-12-15.jpg');
    expect(CROP).toEqual({ w: 1080, h: 840, x: 0, y: 120 });
  });
  it('NOTHING in the repo sends it', () => {
    const files = execSync('git ls-files -co --exclude-standard -- app components lib hooks scripts supabase/functions site join', { cwd: root }).toString().split('\n').filter(f => /\.(ts|tsx|js|mjs)$/.test(f));
    const users = files.filter(f => { try { return /renderLeadEmail|lib\/leadEmail/.test(readFileSync(join(root, f), 'utf8')); } catch { return false; } }).sort();
    expect(users.filter(f => f !== 'lib/leadEmail.ts')).toEqual(['scripts/email-preview.ts']);
    expect(readFileSync(join(root, 'scripts/email-preview.ts'), 'utf8')).not.toMatch(/fetch\(|ses|smtp|sendEmail/i);
    expect(readFileSync(join(root, 'supabase/functions/web-lead/index.ts'), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')).not.toMatch(/leadEmail|sendEmail|amazonaws/i);
  });
});
