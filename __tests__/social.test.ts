/** MKT-114 (Ledger 2026-12-15 8:06 PM, section 3): the video list, the player, the accounts. */
process.env.SITE_TURNSTILE_SITE_KEY = 'test-site-key-0000000000';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PRO_SHEET_VIDEO_ID, SOCIAL, YOUTUBE_CHANNEL_ID, YOUTUBE_SUBSCRIBE_URL, accountsFor, isStale, isVideoEntry, playerUrl, publicAccounts } from '../constants/social';
import { PRO_ROOM_URL } from '../constants/proOffer';
import { buildSite } from '../site/build';
import { VIDEO_JS, fetchVideos, latestJson, parseFeed } from '../site/videos';

const entry = (id: string, title: string, at: string) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${at}</published></entry>`;
const FEED = `<feed><title>x</title>${[
  entry('aaaaaaaaaa1', 'Yesterday&#39;s Receipts', '2026-12-12T20:25:34+00:00'), entry('aaaaaaaaaa2', 'Our winning picks', '2026-12-15T20:00:00+00:00'),
  entry('aaaaaaaaaa3', 'December 14, 2026', '2026-12-14T12:00:00+00:00'), entry('bad id', 'September', '2026-12-14T12:00:00+00:00'),
  ...['4', '5', '6', '7'].map(n => entry('aaaaaaaaaa' + n, 'September 12, 2026', `2026-11-0${n}T12:00:00+00:00`))].join('')}</feed>`;
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(4000)]);
const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hm-v-'));
const res = (body: string | Buffer, ok = true) => ({ ok, text: async () => String(body), arrayBuffer: async () => { const b = body as Buffer; return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });

describe('the list', () => {
  it('newest first, at most five, titles through the site word rules, odd ids dropped', () => {
    expect(parseFeed(FEED).map(e => e.id)).toEqual(['aaaaaaaaaa3', 'aaaaaaaaaa1', 'aaaaaaaaaa7', 'aaaaaaaaaa6', 'aaaaaaaaaa5']);
    expect(parseFeed('not xml')).toEqual([]);
  });
  it('the file holds the id and the published date only', () => {
    const l = JSON.parse(latestJson([{ id: 'aaaaaaaaaa1', published: '2026-12-12T20:25:34+00:00', cover: '/x' } as never]));
    expect(Object.keys(l[0])).toEqual(['id', 'published']);
  });
  it('a failed, refused or thrown read gives an empty list; an entry with no cover of ours is left out', async () => {
    expect(await fetchVideos(dir(), (async () => { throw new Error('timeout'); }) as never)).toEqual([]);
    expect(await fetchVideos(dir(), (async () => res('', false)) as never)).toEqual([]);
    const got = await fetchVideos(dir(), (async (u: string) => (u.includes('feeds') ? res(FEED) : res(jpg, !u.includes('aaaaaaaaaa3')))) as never);
    expect(got.map(v => v.id)).toEqual(['aaaaaaaaaa1', 'aaaaaaaaaa7', 'aaaaaaaaaa6', 'aaaaaaaaaa5']);
    expect(fs.existsSync(got[0].cover)).toBe(true);
  });
  it('older than 14 days is stale', () => {
    const at = Date.parse('2026-12-01T12:00:00Z'), e = { id: 'aaaaaaaaaa1', published: '2026-12-01T12:00:00Z' };
    expect(isStale(e, at + 14 * 86_400_000)).toBe(false);
    expect(isStale(e, at + 14 * 86_400_000 + 1)).toBe(true);
    expect(isVideoEntry({ id: '"><script>', published: e.published })).toBe(false);
  });
});

describe('the site', () => {
  const built = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), now: new Date('2026-12-13T15:00:00Z') } as never);
  const home = built.files['index.html'];
  it('writes the list even when there is none, for the app host only, with a short cache time', () => {
    expect(built.findings).toEqual([]);
    expect(built.files['v/latest.json']).toBe('[]\n');
    const h = built.files['_headers'].split('\n\n').find(b => b.startsWith('/v/*'))!;
    expect(h).toMatch(/Cache-Control: public, max-age=300/);
    expect(h).toMatch(/Access-Control-Allow-Origin: https:\/\/[a-z.-]+/);
    expect(h).not.toContain('Origin: *');
  });
  it('no page names the player, an outside picture or a video before the list is read', () => {
    for (const [f, html] of Object.entries(built.files).filter(([k]) => k.endsWith('.html'))) {
      const marks = html.replace(/<script data-hm>[\s\S]*?<\/script>/g, '');
      expect(`${f} ${/<iframe|youtube-nocookie|ytimg/.test(marks)}`).toBe(`${f} false`);
      if (/data-vid=/.test(html)) expect(`${f} ${/class="vid" data-vid="[a-z]+" hidden/.test(html)}`).toBe(`${f} true`);
    }
  });
  it('P1 asks for the list only after an email or on a member device on the home page', () => {
    expect(VIDEO_JS).not.toMatch(/hmVid\(\)\}?\)?;?$/);   // it never starts itself
    for (const p of built.pages) expect(`${p.path} ${/<div class="vid"/.test(p.html)}`).toBe(`${p.path} ${['/', '/today/', '/free/'].includes(p.path)}`);
    expect(VIDEO_JS).toContain("!(just||b.getAttribute('data-vid')==='home')");
    expect(home).toContain('data-vid="home"');
    expect(built.files['hm.js']).toContain('window.hmVid(just)');   // SEO-2 step 1: in the shared file the page loads
    expect(home).toMatch(/<script defer src="\/hm\.js\?v=[0-9a-f]{8}"><\/script>/);
  });
  it('S3: every footer has the row, /about/ names the accounts, the home markup lists the three profiles, the Pro room is nowhere', () => {
    for (const p of built.pages) { expect(`${p.path} ${p.html.includes('<nav class="soc"')}`).toBe(`${p.path} true`); expect(p.html).not.toContain(PRO_ROOM_URL); }
    for (const a of publicAccounts()) expect(built.files['about/index.html']).toContain(`>${a.name}</a>`);
    expect(home).toContain(`"sameAs":${JSON.stringify(SOCIAL.filter(a => a.profile).map(a => a.url))}`);
    for (const m of home.matchAll(/<a [^>]*href="https:\/\/www\.(youtube|instagram)[^>]*>/g)) expect(m[0]).toMatch(/target="_blank" rel="noopener"/);
  });
});

describe('the accounts and the player', () => {
  it('one file; the Pro room for Pro only', () => {
    expect(publicAccounts().map(a => a.name)).toEqual(['YouTube', 'Facebook', 'Instagram', 'Free group']);
    expect(accountsFor(false).some(a => a.url === PRO_ROOM_URL)).toBe(false);
    expect(accountsFor(true).some(a => a.url === PRO_ROOM_URL)).toBe(true);
    expect(YOUTUBE_SUBSCRIBE_URL).toContain(YOUTUBE_CHANNEL_ID);
    expect(playerUrl('aaaaaaaaaa1')).toBe('https://www.youtube-nocookie.com/embed/aaaaaaaaaa1?rel=0&playsinline=1&autoplay=1');
  });
  it('app placements: Home (and its More menu), Learn, Account, Record, Results (WEB-2 section 1) and the empty Pro slot, nowhere else', () => {
    expect(PRO_SHEET_VIDEO_ID).toBeNull();
    const uses = fs.readdirSync(path.join(__dirname, '..', 'components/member')).filter(f => f !== 'Social.tsx' && /from '@\/components\/member\/Social'/.test(read('components/member/' + f)));
    expect(uses.sort()).toEqual(['MemberAccount.tsx', 'MemberHome.tsx', 'MemberLearn.tsx', 'MemberRecord.tsx', 'MemberResultsAll.tsx', 'ProCovered.tsx']);
    const src = read('components/member/Social.tsx');
    expect(src).toContain('if (playing && Platform.OS');   // the frame exists only after a tap
    expect(src).toMatch(/window\.open\(url, '_blank', 'noopener'\)/);
    expect(src).not.toMatch(/setInterval|setTimeout|facebook\.net|platform\.js/);
  });
  it('the join host is untouched', () => {
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'join')).filter(x => x.endsWith('.ts'))) expect(read('join/' + f)).not.toMatch(/constants\/social/);
  });
});
