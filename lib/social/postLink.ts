/**
 * CONTENT-LEDGER-1 part B (Ledger 12/18 9:55, 10:05 and 11:45 PM ET): one short link per reel kind, room and day.
 *
 *   hitmasterzk.com/af1219      a = All-Day, f = the Free cut, 12/19 = the day it is posted
 *   app.hitmasterzk.com/ap1219  the Pro room's, on the app's own address (CAPTION-FIX-2)
 *   hitmasterzk.com/afw1219     the same Free reel on the public Page: a third letter only when it is not in the cut's own room
 *
 * The code itself is the source we store (`src`, at most 24 letters and digits, already on list sign-ups and accounts), so nothing new is kept
 * about a person. The short address sends the visitor to the home page with the four tags for our own page counts.
 * A post shared on into a group keeps the link it was posted with: Facebook shares the post, not the text. So a share cannot be told from its post.
 * No imports: read by the caption code, both site builds and the tests.
 */
export interface PostKind { kind: string; code: string; home: Room }
export type Room = 'free_group' | 'pro_group' | 'public_page' | 'cross_post' | 'instagram' | 'youtube';
/** The two letters of each reel kind, and the room it is made for. record_public is the one he cross-posts by itself. */
export const POST_KINDS: readonly PostKind[] = [
  { kind: 'allday_free', code: 'af', home: 'free_group' }, { kind: 'allday_pro', code: 'ap', home: 'pro_group' }, { kind: 'allday_public', code: 'aw', home: 'public_page' },
  { kind: 'midday_free', code: 'mf', home: 'free_group' }, { kind: 'midday_pro', code: 'mp', home: 'pro_group' },
  { kind: 'evening_free', code: 'ef', home: 'free_group' }, { kind: 'evening_pro', code: 'ep', home: 'pro_group' },
  { kind: 'verify', code: 'vf', home: 'free_group' }, { kind: 'verify_pro', code: 'vp', home: 'pro_group' }, { kind: 'verify_public', code: 'vw', home: 'public_page' },
  { kind: 'verify_midday', code: 'sf', home: 'free_group' }, { kind: 'record_public', code: 'rx', home: 'cross_post' },
];
/** The third letter, only away from the cut's own room: Buffer's three channels. */
export const AWAY: Readonly<Partial<Record<Room, string>>> = { public_page: 'w', instagram: 'i', youtube: 'y' };
/** `utm_source` of a room. */
const SOURCE: Partial<Record<Room, string>> = { instagram: 'instagram', youtube: 'youtube' };
export const CODE_RE = /^([amevsr][fpwx])([wiy]?)(\d{2})(\d{2})$/;

export function postCode(kind: string, day: string, room?: Room): string | null {
  const k = POST_KINDS.find(x => x.kind === kind); if (!k || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const away = room && room !== k.home ? AWAY[room] : ''; if (away === undefined) return null;
  return `${k.code}${away}${day.slice(5, 7)}${day.slice(8)}`;
}
export interface PostTag { kind: string; room: Room; mmdd: string }
export function readCode(code: string): PostTag | null {
  const m = CODE_RE.exec(code), k = m && POST_KINDS.find(x => x.code === m[1]); if (!m || !k) return null;
  const room = m[2] ? (Object.keys(AWAY) as Room[]).find(r => AWAY[r] === m[2])! : k.home;
  return m[2] && room === k.home ? null : { kind: k.kind, room, mmdd: `${m[3]}-${m[4]}` };
}
/** The typed address in a caption. `host` is the site's, or the app's for the Pro room. */
export const postLink = (host: string, kind: string, day: string, room?: Room): string => { const c = postCode(kind, day, room); return c ? `${host}/${c}` : host; };

const DAY = 86_400_000, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const tags = (code: string, t: PostTag, day: string) => `src=${code}&utm_source=${SOURCE[t.room] ?? 'facebook'}&utm_medium=${t.room}&utm_campaign=${t.kind}&utm_content=${day}`;
/**
 * The lines of a Cloudflare Pages `_redirects` file, one per code and day (a file may hold 2,000). 302: the address is for one day's post.
 * The site is built again with every import, so its window moves by itself. The app is built rarely: it holds the Pro codes only, for longer.
 */
export function redirectLines(o: { today: string; back: number; ahead: number; pro: boolean; to: string }): string[] {
  const t0 = Date.parse(o.today + 'T12:00:00Z'), out: string[] = [];
  const codes = POST_KINDS.filter(k => (k.home === 'pro_group') === o.pro).flatMap(k => [undefined, ...(o.pro ? [] : (Object.keys(AWAY) as Room[]).filter(r => r !== k.home && !(r === 'youtube' && !/_public$/.test(k.kind))))].map(r => ({ k, r })));
  for (let i = -o.back; i <= o.ahead; i++) { const day = iso(t0 + i * DAY); for (const { k, r } of codes) { const c = postCode(k.kind, day, r)!; out.push(`/${c} ${o.to}?${tags(c, readCode(c)!, day)} 302`); } }
  return out;
}
