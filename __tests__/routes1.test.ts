/** ROUTES-1 (Ledger 12/19 1:20 and 1:25 AM ET): one code and one caption per place he really posts to, and the two profile links. */
import fs from 'fs';
import path from 'path';
import { CODE_RE, POST_KINDS, PROFILE_LINKS, placesOf, postCode, profileLines, readCode } from '../lib/social/postLink';
import { placeCaptions } from '../lib/social/placeCaptions';
import { WEB_APP_CAPTION, stripWebApp } from '../lib/social/webAppCaption';
import { lintCaption } from '../lib/social/brandLint';
import { isCommentPrompt } from '../lib/social/commentPrompts';
import { buildReelCaption } from '../scripts/reel-captions';
import { SOCIAL_PRO_URL } from '../constants/proOffer';
import { buildSite } from '../site/build';
import { SRC_JS } from '../site/render';
import { safeSrc } from '../lib/webMember';
import { contentView, readTag } from '../console/content';
import { COPY as C } from '../console/copy';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const DAY = '2026-12-19', REC: any = { days: 30, of: 30, exact: 9, juris: 42, range: 'NOV 18 - DEC 17' };
const fill = (t: string) => t.replace(/\{free_group_url\}/g, 'https://www.facebook.com/groups/3851453614997541').replace(/\{pro_url\}/g, SOCIAL_PRO_URL);
const codes = (t: string) => t.match(/hitmasterzk\.com\/\S+/g) ?? [];

it('his routes, word for word', () => {
  expect(placesOf('allday_free')).toEqual(['public_page']); expect(placesOf('record_public')).toEqual(['free_group', 'youtube', 'instagram']); expect(placesOf('verify_midday')).toEqual(['public_page', 'free_group']);
  for (const k of ['midday_free', 'evening_free', 'verify']) expect([k, placesOf(k)]).toEqual([k, ['free_group']]);
  for (const k of ['allday_pro', 'midday_pro', 'evening_pro', 'verify_pro']) expect([k, placesOf(k)]).toEqual([k, ['pro_group']]);
  for (const k of ['allday_public', 'verify_public']) expect([k, placesOf(k)]).toEqual([k, ['public_page']]); expect(placesOf('new_kind')).toEqual([]);
});
it('each place has its own code, and it reads back to that place', () => {
  const all = POST_KINDS.flatMap(k => placesOf(k.kind).map(r => { const c = postCode(k.kind, DAY, r)!; expect(readCode(c)).toMatchObject({ kind: k.kind, room: r }); expect(readTag(c, DAY)).toEqual({ kind: k.kind, room: r, day: DAY }); return c; }));
  expect(new Set(all).size).toBe(all.length);
  expect([postCode('allday_free', DAY, 'public_page'), postCode('record_public', DAY, 'free_group'), postCode('record_public', DAY, 'youtube'), postCode('record_public', DAY, 'instagram'), postCode('verify_midday', DAY, 'public_page'), postCode('verify_midday', DAY, 'free_group')]).toEqual(['afw1219', 'rx1219', 'rxy1219', 'rxi1219', 'sfw1219', 'sf1219']);
});
it('every code already live keeps its address', () => { for (const c of ['af1219', 'afi1219', 'rx1219', 'rxw1219', 'ap1219', 'awy1219']) expect([c, !!readCode(c)]).toEqual([c, true]); });

describe('the captions', () => {
  const of = (kind: string, day = DAY, rec = REC) => { const said: string[] = []; return { said, at: placeCaptions({ kind, caption: fill(buildReelCaption(kind as any, day, null, null, kind === 'record_public' ? rec : null)), day, proWeek: true, live: true, warn: l => said.push(l) }) }; };
  it('an All-Day Free caption carries the Page code and never a Free group code', () => {
    const { at } = of('allday_free'); expect(at.map(p => p.room)).toEqual(['public_page']); expect(codes(at[0].text)).toEqual(['hitmasterzk.com/afw1219']); expect(at[0].text).not.toMatch(/\/af\d/); expect(isCommentPrompt(at[0].text.trim().split('\n').pop()!)).toBe(true);
  });
  it('one text per place, one code in each, every template, clean at its word list, nothing left out', () => {
    for (const kind of ['record_public', 'verify_midday', 'allday_free']) for (let i = 0; i < 13; i++) for (const rec of [REC, null]) {
      const day = new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10), { at, said } = of(kind, day, rec);
      expect([kind, day, said, at.map(p => p.room)]).toEqual([kind, day, [], placesOf(kind)]);
      for (const p of at) {
        expect([p.room, codes(p.text)]).toEqual([p.room, [`hitmasterzk.com/${postCode(kind, day, p.room)}`]]); expect(p.text.split(WEB_APP_CAPTION.open)).toHaveLength(2);
        expect(p.text.split('\n').filter(l => l === 'Link in profile.')).toHaveLength(p.room === 'youtube' || p.room === 'instagram' ? 1 : 0);
        expect([p.text, lintCaption(p.text, p.room === 'youtube' ? 1 : 2, { webApp: true }).violations.filter(v => v.blocking)]).toEqual([p.text, []]);
        expect(!!p.title).toBe(p.room === 'youtube'); expect(p.text).not.toMatch(/link in bio|where to play/i); expect(stripWebApp(p.text)).not.toMatch(/hitmasterzk|Link in profile/i);
      }
    }
  });
  it('a stored caption gives the same texts again: the PDF cannot differ from the console', () => {
    for (const kind of ['record_public', 'verify_midday', 'allday_free']) { const { at } = of(kind); expect(placeCaptions({ kind, caption: at[0].text, day: DAY, proWeek: true, live: true })).toEqual(at); }
    expect(read('scripts/render-captions-pdf.ts')).toContain('placeCaptions({ kind: r.kind, caption: r.caption, day: dayISO');
  });
  it('the run stores the first place as the caption and the rest beside it', () => {
    const s = read('scripts/publish-reels.ts'); expect(s).toContain('caption: places[0].text,'); expect(s).toContain('places.length > 1 ? { ...meta, places } : meta');
  });
});

describe('the profile links', () => {
  const b = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), samples: true }), lines = b.files['_redirects'].split('\n').filter(Boolean);
  it('open the home page with the tags, once each, first in the file, under the host\'s limit', () => {
    expect(lines.slice(0, 4)).toEqual(profileLines('/')); expect(lines[0]).toBe('/yt /?src=yt&utm_source=youtube&utm_medium=profile&utm_campaign=profile_link&utm_content=yt 302'); expect(lines[2]).toMatch(/^\/ig \/\?src=ig&utm_source=instagram&utm_medium=profile&/);
    expect(lines.length).toBeLessThan(2000); expect(new Set(lines.map(l => l.split(' ')[0])).size).toBe(lines.length);
  });
  it('no page, file or code of ours has that address', () => {
    const taken = [...b.pages.map(p => p.path), ...Object.keys(b.files).map(f => '/' + f), ...Object.keys(b.assets).map(f => '/' + f)].map(p => p.replace(/^\/+/, '').split('/')[0].toLowerCase());
    for (const { code } of PROFILE_LINKS) { expect(taken).not.toContain(code); expect(CODE_RE.test(code)).toBe(false); }
  });
  it('are kept as the first source, by the site and by the app, and read back on the card', () => {
    for (const { code } of PROFILE_LINKS) {
      const kept: Record<string, string> = {}, w: { hmSrc?: string } = {};
      for (const s of [`?src=${code}`, '?src=afw1219']) new Function('window', 'document', 'navigator', 'location', 'localStorage', SRC_JS)(w, { querySelectorAll: () => [] }, {}, { search: s }, { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } });
      expect(w.hmSrc).toBe(code); expect(safeSrc(code)).toBe(code);
    }
    expect(readTag('yt', DAY)).toEqual({ room: 'youtube_profile' }); expect(readTag('ig', DAY)).toEqual({ room: 'instagram_profile' });
  });
});

it('the card: a row for each place, shares counted with their post and said so', () => {
  const t = (tag: string, signups: number) => ({ day: DAY, tag, signups, accounts: 0, weeks: 0 });
  const v = contentView({ from: '2026-12-06', to: DAY, roster_at: null, posts: [{ kind: 'record_public', day: DAY, posted_at: null, target: null }], tags: [t('rx1219', 4), t('rxy1219', 2), t('yt', 3)], paying: [{ day: DAY, n: 3, usd: 1, unknown: 0, sale: 2 }] });
  expect(v.now).toMatchObject({ posts: 1, signups: 9, sale: 2 }); expect(v.posts.filter(p => p.kind.startsWith('brief_')).map(p => [p.kind, p.room, p.day].join()).sort()).toEqual([`brief_free,free_group,${DAY}`, `brief_pro,pro_group,${DAY}`]);   // BRIEF-2: the day's two briefs have rows, and are not "Reels made"
  expect(v.posts.filter(p => !p.kind.startsWith('brief_')).map(p => [p.room, p.signups])).toEqual([['free_group', 4], ['youtube', 2], ['instagram', 0]]);
  expect(v.rooms.map(r => [r.room, r.posts, r.signups])).toEqual([['free_group', 1, 4], ['youtube', 1, 2], ['youtube_profile', 0, 3], ['instagram', 1, 0]]);
  expect(C.content.room).toMatchObject({ public_page: 'Page + group shares', free_group: 'Free group + group shares', youtube_profile: 'YouTube profile', instagram_profile: 'Instagram profile' }); expect(C.content.labels.join(' ')).toContain('the two cannot be split');
});
it('the console: a Copy button for each place, L1 still on any first copy, and only the stored text when it was changed later', () => {
  const a = read('console/app.ts'); expect(a).toContain("r.places[0].text === r.caption ? r.places : null"); expect(a).toContain("copy(R.copyAt.replace('{place}', to(p)), p.text)"); expect(a).toContain("r.kind === 'allday_free' && r.status !== 'archived'");
  for (const k of POST_KINDS) if (placesOf(k.kind).length > 1) for (const r of placesOf(k.kind)) expect(typeof C.reels.place[r]).toBe('string');
});
