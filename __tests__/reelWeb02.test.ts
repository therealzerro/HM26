/** REEL-WEB-02 (Ledger 12/17 2:35 AM ET): every reel caption says the web app is open, with one link; every reel ends on the web app. */
import fs from 'fs';
import path from 'path';
import { buildReelCaption } from '@/scripts/reel-captions';
import { WEB_APP_CAPTION, stripWebApp, webAppBlock, withWebApp, withoutLinks } from '@/lib/social/webAppCaption';
import { buildBufferTexts } from '@/lib/social/bufferPlan';
import { lintCaption } from '@/lib/social/brandLint';
import { SOCIAL_PRO_URL } from '@/constants/proOffer';

const FREE = 'https://www.facebook.com/groups/3851453614997541';
const fill = (t: string) => t.replace(/\{free_group_url\}/g, FREE).replace(/\{pro_url\}/g, SOCIAL_PRO_URL);
const receipts: any = { date: '2026-12-15', totalSignals: 6, verifiedCount: 2, straightJx: ['FL'], boxJx: ['NJ'], verified30d: 40 };
const KINDS: [string, 1 | 2 | 4][] = [['allday_pro', 4], ['allday_free', 2], ['allday_public', 1], ['verify', 2], ['verify_pro', 4], ['verify_public', 1], ['midday_pro', 4], ['evening_pro', 4], ['midday_free', 2], ['evening_free', 2]];
const links = (t: string) => t.match(/https?:\/\/\S+|\b[a-z0-9.-]+\.(?:com|net|dev|io)\b\S*/gi) ?? [];

describe('captions: the web app block, one link', () => {
  it('the ordered words', () => {
    expect(WEB_APP_CAPTION.open).toBe("The HitMaster web app is open. Sign in free: today's six, every state's results, and your own record.");
    expect(WEB_APP_CAPTION.proWeek).toBe('7 days of Pro free. No card. Ends by itself.');
    expect(WEB_APP_CAPTION.link).toBe('hitmasterzk.com');
  });
  it.each(KINDS)('%s: one link (the site), the block last before the tags, no 18+ line, and lint clean at its tier', (kind, tier) => {
    for (const day of ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']) for (const proWeek of [true, false]) {
      const c = withWebApp(fill(buildReelCaption(kind as any, day, receipts)), { kind, proWeek, live: true });
      expect([kind, links(c)]).toEqual([kind, [tier === 4 ? 'app.hitmasterzk.com' : 'hitmasterzk.com']]);
      expect(c).not.toContain('18+');
      expect(c.includes(WEB_APP_CAPTION.proWeek)).toBe(proWeek && tier !== 4);   // the Pro room is Pro already
      expect([kind, lintCaption(c, tier, { webApp: true }).violations.filter(v => v.blocking).map(v => v.rule)]).toEqual([kind, []]);
    }
  });
  it('off: unchanged', () => {
    const t = `Six signals.\n\nFree board every morning: ${FREE}`;
    expect(withWebApp(t, { kind: 'allday_free', proWeek: true, live: false })).toBe(t);
  });
  it('a pointer line goes whole; a sentence keeps its words', () => {
    expect(withoutLinks(`Join the Pro room: ${SOCIAL_PRO_URL}\nSix signals.`)).toBe('Six signals.');
    expect(withoutLinks(`Free board every morning: ${FREE}\n\nGraded.`)).toBe('Graded.');
    expect(withoutLinks(`👇 ${FREE}`)).toBe('');
  });
  it('the hashtags stay last', () => {
    expect(withWebApp('Body.\n\n#DataAnalysis #PatternAnalysis', { kind: 'allday_public', proWeek: false, live: true }))
      .toBe(`Body.\n\n${webAppBlock({ proRoom: false, proWeek: false })}\n\n#DataAnalysis #PatternAnalysis`);
  });
  it('publish-reels puts every caption through it, with the window the site reads', () => {
    const s = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'publish-reels.ts'), 'utf8');
    expect(s).toContain('const week = FB_SITE_LINK_LIVE ? await proWeekNow() : null;');
    expect((s.match(/withWebApp\(/g) ?? []).length).toBe(1); expect((s.match(/placeCaptions\(/g) ?? []).length).toBe(1);   // ROUTES-1: verify's Pro draft, and every other text by place
  });
});

describe('Buffer: the Page caption, Instagram and YouTube all carry the web app line (CAPTION-FIX-1)', () => {
  it('builds clean texts from a caption with the block', () => {
    for (const kind of ['allday_public', 'verify_public']) {
      const caption = withWebApp('Six signals, graded the same day.\n\n#DataAnalysis #PatternAnalysis', { kind, proWeek: true, live: true });
      const t = buildBufferTexts({ kind, reel_date: '2026-12-18', caption }, { freeGroupUrl: FREE, proUrl: SOCIAL_PRO_URL, proWeekOpen: true }, '2026-12-18', true);
      expect(t.fbCaption).toContain(WEB_APP_CAPTION.open); const c = kind === 'allday_public' ? 'aw' : 'vw'; expect(t.fbCaption).toContain(`\nhitmasterzk.com/${c}1218\n`);
      for (const [x, ch] of [[t.igCaption, 'i'], [t.ytDescription ?? '', 'y']]) { expect(x.split(WEB_APP_CAPTION.open)).toHaveLength(2); expect(links(x)).toEqual([`hitmasterzk.com/${c}${ch}1218`]); expect(x).not.toMatch(/link in bio|https?:/i); }
      expect(t.ytDescription).not.toMatch(/Pro|\$/);   // tier 1
      expect([kind, t.lint]).toEqual([kind, expect.objectContaining({ fb: { ok: true, problems: [] }, ig: { ok: true, problems: [] }, ytDescription: { ok: true, problems: [] } })]);
      expect(t.ok).toBe(true);
    }
    expect(stripWebApp(withWebApp('Body.', { kind: 'allday_free', proWeek: true, live: true }))).toBe('Body.');
  });
  it('the strict rule still holds for YouTube, Instagram and any lint not told it is a Facebook caption', () => {
    expect(lintCaption('See hitmasterzk.com', 1).ok).toBe(false);
    expect(lintCaption('See hitmasterzk.com', 1, { webApp: true }).ok).toBe(true);
    expect(lintCaption('See hitmasterzk.com/today/', 1, { webApp: true }).ok).toBe(false);
  });
});

describe('the tail: the real web app, then the last card', () => {
  const t = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'reel-web-tail.ts'), 'utf8');
  it('films the built web app with the day\'s rows, crops to the rows, never rewrites the screen', () => {
    expect(t).toContain("await asMember(ctx, day, isoDate, now);");
    expect(t).toContain('/results');
    expect(t).toContain("if (/reel@example\\.com/i.test(text))");
    expect(t).not.toMatch(/textContent\s*=/);
  });
  it('no offer line on the Pro room cuts', () => {
    const { isProRoomReel } = require('../scripts/reel-web-tail');
    expect(['allday_pro_20261216.mp4', '/x/midday_pro_20261216_webline_preview.mp4', 'evening_pro_1.mp4'].map(isProRoomReel)).toEqual([true, true, true]);
    expect(['allday_free_20261216.mp4', 'verify_reel_20261215.mp4', 'allday_public_1.mp4', 'record_public_1.mp4'].map(isProRoomReel)).toEqual([false, false, false, false]);
  });
  it('keeps the reel\'s tags and checks the new length before replacing the file', () => {
    expect(t).toContain('-map_metadata 0');
    expect(t).toContain('The reel is unchanged.');
  });
});

test('BUG-REELWEB-DL-01: the Reels screen never locks a reel for its own web app block, and other platforms never get the address', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'components/admin/ReelsView.tsx'), 'utf8');
  expect(src).toContain('lintCaption(caption, tier, { webApp: FB_SITE_LINK_LIVE })');
  expect(src).toContain('platformCaption(p, stripWebApp(caption), {');
  const { lintCaption } = require('@/lib/social/brandLint'); const { withWebApp, stripWebApp } = require('@/lib/social/webAppCaption');
  for (const [kind, tier] of [['midday_free', 2], ['midday_pro', 4], ['verify_public', 3]] as const) {
    const c = withWebApp('Six signals, posted this morning.', { kind, proWeek: true, live: true });
    expect([kind, lintCaption(c, tier, { webApp: true }).ok]).toEqual([kind, true]);
    expect(lintCaption(stripWebApp(c), 1).ok).toBe(true);
  }
});
