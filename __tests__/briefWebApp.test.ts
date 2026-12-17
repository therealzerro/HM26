/** The morning brief captions: the objective is the web app (operator, 2026-12-17). */
import { generateCaption, SURFACE_TIER } from '@/lib/social/captions';
import { briefWebApp, BRIEF_VARIANTS, type BriefRoom } from '@/lib/social/briefWebApp';
import { lintCaption } from '@/lib/social/brandLint';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '@/constants/proOffer';

const rooms: BriefRoom[] = ['free', 'pro', 'public'];
const all = rooms.flatMap(room => [true, false].flatMap(open => Array.from({ length: BRIEF_VARIANTS }, (_, v) =>
  ({ room, open, v, text: generateCaption('brief', room, { dateLabel: '12/17', proWeekOpen: open, freeGroupUrl: 'https://www.facebook.com/groups/3851453614997541', proUrl: SOCIAL_PRO_URL, proPrice: PRO_PRICE_DISPLAY }, v) }))));

test('every text passes its room\'s word check, with nothing even advised against but a session name', () => {
  for (const c of all) {
    const l = lintCaption(c.text, SURFACE_TIER[c.room], { webApp: c.room !== 'public' });
    expect([c.room, c.open, c.v, l.violations.filter(x => x.rule !== 'session-label')]).toEqual([c.room, c.open, c.v, []]);
  }
});
test('the door is line two, above the cut, and there is one link at most', () => {
  for (const c of all) {
    const lines = c.text.split('\n');
    expect(lines[1]).toContain(c.room === 'public' ? 'first comment' : 'hitmasterzk.com');
    expect((c.text.match(/hitmasterzk\.com|https?:\/\//g) ?? []).length).toBe(c.room === 'public' ? 0 : 1);
    expect(lines[0].length).toBeLessThanOrEqual(125);
    expect(c.text.toLowerCase()).toContain('web app');
    expect(c.text).not.toContain('18+');
  }
});
test('the offer shows only while the window is open, never in the Pro room, and no room sees a price', () => {
  for (const c of all) {
    expect([c.room, c.open, /7 days/.test(c.text)]).toEqual([c.room, c.open, c.open && c.room !== 'pro']);
    expect(c.text).not.toMatch(/\$/);
  }
  expect(briefWebApp('free', { dateLabel: '12/17' }, 2, '⚡')).not.toMatch(/7 days/);   // unknown window = closed
});
test('three different texts a room', () => {
  for (const room of rooms) expect(new Set(all.filter(c => c.room === room && c.open).map(c => c.text.split('\n')[0].slice(3))).size).toBe(3);
});
