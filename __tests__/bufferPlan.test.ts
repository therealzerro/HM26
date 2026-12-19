import {
  BUFFER_FACTS, BUFFER_SLOTS, HASHTAGS, IG_LINK_LINE, YT_TITLE_BANK, YOUTUBE_KINDS,
  bufferEligibility, buildBufferTexts, captionBody, checkPlan, exportFilename,
  lintInstagramCaption, lintYoutubeDescription, lintYoutubeTitle, planBufferDay, youtubeTitle,
} from '@/lib/social/bufferPlan';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '@/constants/proOffer';
import { POSTING_SESSIONS } from '@/constants/postingSchedule';
import { POST_KINDS, placesOf } from '@/lib/social/postLink';

const FREE = 'https://www.facebook.com/groups/0000000000000000';
const cfg = { freeGroupUrl: FREE, proUrl: SOCIAL_PRO_URL, proPrice: PRO_PRICE_DISPLAY };
const DAY = '2026-12-13';
const publicCaption = (body: string) => `Free board every morning: ${FREE}\n\n${body}\n\n${HASHTAGS}`;
const rows = [
  { kind: 'allday_free', reel_date: DAY, caption: "Today's All-Day board is live 🔆 Six signals, every session, coast to coast.", video_path: 'allday_free/20261213/allday_free_20261213.mp4' },
  { kind: 'allday_public', reel_date: DAY, caption: publicCaption("Today's six signals, posted before the draw and checked after it."), video_path: 'allday_public/20261213/allday_public_20261213.mp4' },
  { kind: 'verify', reel_date: '2026-12-12', caption: "Every signal on yesterday's board went up before the draw and got checked after.", video_path: 'verify/20261212/verify_reel_20261212.mp4' },
  { kind: 'record_public', reel_date: DAY, caption: publicCaption('The last thirty days, one strip.'), video_path: null },
];

describe('YouTube titles (E2)', () => {
  it('every bank title passes the title lint', () => {
    for (const [kind, bank] of Object.entries(YT_TITLE_BANK)) {
      for (const t of bank) expect({ kind, t, problems: lintYoutubeTitle(t).problems }).toEqual({ kind, t, problems: [] });
    }
  });
  it('never repeats a title on consecutive days', () => {
    for (const kind of Object.keys(YT_TITLE_BANK)) {
      let prev = '';
      for (let i = 0; i < 40; i++) {
        const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
        const t = youtubeTitle(kind, day) as string;
        expect(t).not.toBe(prev);
        prev = t;
      }
    }
  });
  it('blocks length, links, digits, session words, price and Pro', () => {
    expect(lintYoutubeTitle('x'.repeat(101)).ok).toBe(false);
    expect(lintYoutubeTitle('See hitmaster.com today · HitMaster ZK6').problems).toContain('title carries a link');
    expect(lintYoutubeTitle('Board 417 graded · HitMaster ZK6').problems).toContain('title carries a digit');
    expect(lintYoutubeTitle('The Midday board · HitMaster ZK6').problems).toContain('title names a session');
    expect(lintYoutubeTitle(`Now ${PRO_PRICE_DISPLAY} · HitMaster ZK6`).problems).toContain('title carries a price');
    expect(lintYoutubeTitle('Pro reads first · HitMaster ZK6').problems).toContain('title mentions Pro');
  });
});

describe('YouTube description', () => {
  it('is the public body + the free link + #Shorts + the two tags, and passes tier 1', () => {
    const t = buildBufferTexts(rows[1], cfg, DAY, false);
    expect(t.ytDescription).toBe(`Today's six signals, posted before the draw and checked after it.\n\nFree board every morning: ${FREE}\n\n#Shorts ${HASHTAGS}`);
    expect(t.lint.ytDescription).toEqual({ ok: true, problems: [] });
  });
  it('blocks a price, Pro, a second link, a session word and a pick-formatted number', () => {
    const base = `Body.\n\nFree board every morning: ${FREE}`;
    expect(lintYoutubeDescription(`${base}\n${PRO_PRICE_DISPLAY}`, FREE).ok).toBe(false);
    expect(lintYoutubeDescription(`${base}\nPro reads first`, FREE).problems).toContain('description mentions Pro');
    expect(lintYoutubeDescription(`${base}\n${SOCIAL_PRO_URL}`, FREE).problems).toContain('description carries a link that is not the free group link');
    expect(lintYoutubeDescription(`${base}\nThe Evening board`, FREE).problems).toContain('description names a session');
    expect(lintYoutubeDescription(`${base}\n4-1-7 came in`, FREE).ok).toBe(false);
    expect(lintYoutubeDescription('Body only.', FREE).problems).toContain('description is missing the free group link');
  });
});

describe('Instagram caption', () => {
  it('swaps the link line for the bio line and carries no URL', () => {
    const t = buildBufferTexts(rows[1], cfg, DAY, false);
    expect(t.igCaption.startsWith(IG_LINK_LINE)).toBe(true);
    expect(t.igCaption).not.toMatch(/https?:/);
    expect(t.igCaption.endsWith(HASHTAGS)).toBe(true);
    expect(t.lint.ig).toEqual({ ok: true, problems: [] });
  });
  it('blocks a link, a missing bio line and an over-long caption', () => {
    expect(lintInstagramCaption(`${IG_LINK_LINE}\nSee ${FREE}`).problems).toContain('caption carries a link (not clickable on Instagram)');
    expect(lintInstagramCaption('Body only.').problems).toContain('caption is missing the "link in bio" line');
    expect(lintInstagramCaption(`${IG_LINK_LINE}\n${'a '.repeat(1200)}`).ok).toBe(false);
  });
});

describe('Facebook caption and first comment', () => {
  it('puts the free link on line 1 and the tags last; the free first comment carries the free link', () => {
    const t = buildBufferTexts(rows[0], cfg, DAY, false);   // the switch-off texts (PW8 turned it on; the on texts: facebookDoor.test.ts)
    expect(t.fbCaption.split('\n')[0]).toBe(`Free board every morning: ${FREE}`);
    expect(t.fbCaption.split('\n\n').slice(-2)[0].endsWith(HASHTAGS)).toBe(true);   // then the day's comment prompt (FB-PLAN-1)
    expect(t.firstComment).toBe(`Free board every morning 👇 ${FREE}`);
    expect(t.ytTitle).toBeNull();
    expect(t.ok).toBe(true);
  });
  it('gives verify reels the Pro first comment, price and link from config', () => {
    const t = buildBufferTexts(rows[2], cfg, DAY, false);   // the switch-off texts (PW8 turned it on; the on texts: facebookDoor.test.ts)
    expect(t.firstComment).toBe(`Pro reads every board first — ${PRO_PRICE_DISPLAY} 👇 ${SOCIAL_PRO_URL}`);
    expect(t.lint.firstComment?.ok).toBe(true);
  });
  it('does not double a link line or tag line the stored caption already has', () => {
    expect(captionBody(rows[1].caption)).toBe("Today's six signals, posted before the draw and checked after it.");
    const t = buildBufferTexts(rows[1], cfg, DAY, false);   // the switch-off texts
    expect(t.fbCaption.match(/Free board every morning:/g)).toHaveLength(1);
    expect(t.fbCaption.match(/#DataAnalysis/g)).toHaveLength(1);
  });
  it('names the export file in lowercase', () => {
    expect(exportFilename(rows[2])).toBe('verify_reel_20261212.mp4');
    expect(exportFilename(rows[3])).toBe('record_public_20261213.mp4');
  });
});

describe('eligibility (Section C)', () => {
  const at = (day: string, h: number, min = 0) => ({ day, minutes: h * 60 + min });
  it('only covered cuts are ever YouTube-eligible', () => {
    for (const kind of ['allday_pro', 'midday_pro', 'evening_pro', 'allday_free', 'midday_free', 'evening_free', 'verify', 'verify_midday']) {
      expect(bufferEligibility(kind, DAY, at('2026-12-20', 12)).yt).toBe(false);
    }
    for (const kind of YOUTUBE_KINDS) expect(bufferEligibility(kind, DAY, at(DAY, 9)).yt).toBe(true);
  });
  it('holds a Pro cut off Page/IG until its release time', () => {
    expect(bufferEligibility('midday_pro', DAY, at(DAY, 16, 29))).toMatchObject({ fb: false, ig: false, yt: false });
    expect(bufferEligibility('midday_pro', DAY, at(DAY, 16, 30))).toMatchObject({ fb: true, ig: true, yt: false });
    expect(bufferEligibility('allday_pro', DAY, at(DAY, 23, 59)).fb).toBe(false);
    expect(bufferEligibility('evening_pro', DAY, at('2026-12-14', 8, 29)).fb).toBe(false);
    expect(bufferEligibility('evening_pro', DAY, at('2026-12-14', 8, 30)).fb).toBe(true);
    expect(bufferEligibility('allday_pro', DAY, at(DAY, 10)).releasesAt).toBe('12-14 8:30 AM ET');
  });
  it('marks verify kinds and boards as same-day only, and holds the same-day verify until 4:30 PM', () => {
    expect(bufferEligibility('verify', '2026-12-12', at(DAY, 9))).toMatchObject({ fb: true, ig: true, yt: false, sameDayOnly: true });
    expect(bufferEligibility('verify_public', '2026-12-12', at(DAY, 9)).sameDayOnly).toBe(true);
    expect(bufferEligibility('allday_free', DAY, at(DAY, 9)).sameDayOnly).toBe(true);
    expect(bufferEligibility('verify_midday', DAY, at(DAY, 15)).fb).toBe(false);
    expect(bufferEligibility('verify_midday', DAY, at(DAY, 16, 30)).fb).toBe(true);
  });
});

describe('the day plan (Section D)', () => {
  it('follows his routes: Free All-Day on the Page, the track record on Instagram and YouTube', () => {
    const plan = planBufferDay(rows, cfg, DAY), key = plan.posts.map(p => `${p.slot.id}:${p.channel}:${p.reel.kind}`);
    expect(key).toEqual(['morning:fb:allday_free', 'afternoon:ig:record_public', 'afternoon:yt:record_public']);
    expect(planBufferDay(rows, cfg, '2026-12-14').posts).toHaveLength(3); expect(plan.warnings).toEqual([]);
    expect(plan.posts.filter(p => p.channel === 'yt').length).toBeLessThanOrEqual(BUFFER_FACTS.dailyCap.yt);
  });
  it('the Page takes the public match reel and the same-day reel when they were built', () => {
    const more = [...rows, { kind: 'verify_public', reel_date: '2026-12-12', caption: publicCaption('Checked the next morning.'), video_path: null }, { kind: 'verify_midday', reel_date: DAY, caption: 'The same-day check.', video_path: null }];
    expect(planBufferDay(more, cfg, DAY).posts.filter(p => p.channel === 'fb').map(p => p.reel.kind)).toEqual(['allday_free', 'verify_public', 'verify_midday']);
  });
  it('no slot and no session sends a reel where he does not post it (lib/social/postLink.ts is the map)', () => {
    const room = { fb: 'public_page', ig: 'instagram', yt: 'youtube' } as const;
    for (const s of BUFFER_SLOTS) for (const ch of ['fb', 'ig', 'yt'] as const) for (const k of s[ch]) expect([k, ch, placesOf(k).includes(room[ch])]).toEqual([k, ch, true]);
    const said = POSTING_SESSIONS.flatMap(s => s.kinds.map(k => [k, s.title] as const)), by = (k: string) => said.filter(x => x[0] === k).map(x => x[1]).join();
    expect(by('allday_free')).toMatch(/Page/); expect(by('record_public')).toMatch(/Free group/); expect(by('verify_midday')).toMatch(/Page and\/or Free group/);
    expect(said.map(x => x[0]).sort()).toEqual(POST_KINDS.map(k => k.kind).filter(k => k !== 'verify_pro' && !k.startsWith('brief_')).sort());   // every reel once; the two briefs are pictures, not reels
  });
  it('keeps every slot 90 minutes apart and no Pro cut or YouTube post in the optional slot', () => {
    expect(checkPlan(BUFFER_SLOTS.flatMap(slot => (['fb', 'ig'] as const).map(channel => ({ slot, channel }))))).toEqual([]);
    expect(BUFFER_SLOTS.flatMap(s => [...s.fb, ...s.ig, ...s.yt]).filter(k => /_pro$/.test(k))).toEqual([]);
    expect(BUFFER_SLOTS.find(s => s.id === 'sameday')?.yt).toEqual([]);
  });
  it('flags posts closer than 90 minutes and a third Short', () => {
    const s = (minutes: number) => ({ minutes, time: '' });
    expect(checkPlan([{ slot: s(570), channel: 'fb' }, { slot: s(600), channel: 'fb' }])).toHaveLength(1);
    expect(checkPlan([{ slot: s(100), channel: 'yt' }, { slot: s(300), channel: 'yt' }, { slot: s(500), channel: 'yt' }]).some(w => w.startsWith('YouTube'))).toBe(true);
  });
  it('warns when a required reel is missing', () => {
    expect(planBufferDay([rows[0]], cfg, DAY).warnings).toEqual(['1:00 PM: no record_public reel was built — nothing for Instagram in this slot.', '1:00 PM: no record_public reel was built — nothing for YouTube in this slot.']);
  });
});
