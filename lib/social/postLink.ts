/**
 * CONTENT-LEDGER-1 part B (Ledger 12/18 9:55, 10:05 and 11:45 PM ET): one short link per reel kind, place and day.
 * ROUTES-1 (Ledger 12/19 1:20 and 1:25 AM ET): the places are where he really posts each reel (`places` below, the one map), not the cut's assumed room.
 *
 *   hitmasterzk.com/af1219      a = All-Day, f = the Free cut, 12/19 = the day it is posted
 *   app.hitmasterzk.com/ap1219  the Pro room's, on the app's own address (CAPTION-FIX-2)
 *   hitmasterzk.com/afw1219     the same Free reel on the public Page: a third letter (w Page, i Instagram, y YouTube) only away from the cut's own room
 *   hitmasterzk.com/bp1219, /bf1219   BRIEF-2: the two framed daily briefs (b), printed on the picture and typed in its caption. The Pro one is the
 *                               only Pro code the site answers too: its picture prints the site's address.
 *   hitmasterzk.com/yt, /ig     our channel's profile link; no date, for good (PROFILE_LINKS)
 *
 * The code itself is the source we store (`src`, at most 24 letters and digits, already on list sign-ups and accounts), so nothing new is kept
 * about a person. The short address sends the visitor to the home page with the four tags for our own page counts.
 * A post shared on into a group keeps the link it was posted with: Facebook shares the post, not the text. So a share cannot be told from its post.
 * No imports: read by the caption code, both site builds and the tests.
 */
/** `home` = the room the two letters alone mean. `places` = where he posts it, when that is not just `home`; the first one's text is the stored caption. */
/** `only` = posted in its own room and nowhere else, so it has no third-letter codes. */
export interface PostKind { kind: string; code: string; home: Room; places?: readonly Room[]; only?: true }
export type Room = 'free_group' | 'pro_group' | 'public_page' | 'instagram' | 'youtube';
/** The two letters of each reel kind, and the one map of kinds to places. From the Page and the Free group he shares on into about 90 groups. */
export const POST_KINDS: readonly PostKind[] = [
  { kind: 'allday_free', code: 'af', home: 'free_group', places: ['public_page'] }, { kind: 'allday_pro', code: 'ap', home: 'pro_group' }, { kind: 'allday_public', code: 'aw', home: 'public_page' },
  { kind: 'midday_free', code: 'mf', home: 'free_group' }, { kind: 'midday_pro', code: 'mp', home: 'pro_group' },
  { kind: 'evening_free', code: 'ef', home: 'free_group' }, { kind: 'evening_pro', code: 'ep', home: 'pro_group' },
  { kind: 'verify', code: 'vf', home: 'free_group' }, { kind: 'verify_pro', code: 'vp', home: 'pro_group' }, { kind: 'verify_public', code: 'vw', home: 'public_page' },
  { kind: 'verify_midday', code: 'sf', home: 'free_group', places: ['public_page', 'free_group'] }, { kind: 'record_public', code: 'rx', home: 'free_group', places: ['free_group', 'youtube', 'instagram'] },
  { kind: 'brief_pro', code: 'bp', home: 'pro_group', only: true }, { kind: 'brief_free', code: 'bf', home: 'free_group', only: true },
];
/** Where a reel kind is posted, the first place first. Empty for a kind we do not know. */
export const placesOf = (kind: string): readonly Room[] => { const k = POST_KINDS.find(x => x.kind === kind); return k ? k.places ?? [k.home] : []; };
/** The third letter, only away from the cut's own room: Buffer's three channels. */
export const AWAY: Readonly<Partial<Record<Room, string>>> = { public_page: 'w', instagram: 'i', youtube: 'y' };
/** `utm_source` of a room. */
const SOURCE: Partial<Record<Room, string>> = { instagram: 'instagram', youtube: 'youtube' };
export const CODE_RE = /^([abemvsr][fpwx])([wiy]?)(\d{2})(\d{2})$/;

export function postCode(kind: string, day: string, room?: Room): string | null {
  const k = POST_KINDS.find(x => x.kind === kind); if (!k || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const away = room && room !== k.home ? (k.only ? undefined : AWAY[room]) : ''; if (away === undefined) return null;
  return `${k.code}${away}${day.slice(5, 7)}${day.slice(8)}`;
}
export interface PostTag { kind: string; room: Room; mmdd: string }
export function readCode(code: string): PostTag | null {
  const m = CODE_RE.exec(code), k = m && POST_KINDS.find(x => x.code === m[1]); if (!m || !k) return null;
  const room = m[2] ? (Object.keys(AWAY) as Room[]).find(r => AWAY[r] === m[2])! : k.home;
  return m[2] && (k.only || room === k.home) ? null : { kind: k.kind, room, mmdd: `${m[3]}-${m[4]}` };
}
/** The typed address in a caption. `host` is the site's, or the app's for the Pro room. */
export const postLink = (host: string, kind: string, day: string, room?: Room): string => { const c = postCode(kind, day, room); return c ? `${host}/${c}` : host; };

/** The two permanent profile links: the only address people can tap on YouTube Shorts and Instagram. The code is stored as the first source like any other. */
export const PROFILE_LINKS = [{ code: 'yt', source: 'youtube' }, { code: 'ig', source: 'instagram' }] as const;
/** With and without the closing slash: the host treats them as two addresses. */
/**
 * PRO7-1: /pro7 always opens the offer page (it says itself when the offer has ended). While the offer is on at the site's build, the two profile links open it too, with
 * their own code and source. Off: they go to the home page again at the next publish. `page` = the offer page's whole address.
 */
export const offerLines = (page: string, on: boolean, home: string): string[] => [
  ...['', '/'].map(end => `/pro7${end} ${page}?src=pro7&utm_source=facebook&utm_medium=offer&utm_campaign=pro7&utm_content=pro7 302`), ...profileLines(on ? page : home)];
export const profileLines = (to: string): string[] => PROFILE_LINKS.flatMap(p => ['', '/'].map(end => `/${p.code}${end} ${to}?src=${p.code}&utm_source=${p.source}&utm_medium=profile&utm_campaign=profile_link&utm_content=${p.code} 302`));

const DAY = 86_400_000, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const tags = (code: string, t: PostTag, day: string) => `src=${code}&utm_source=${SOURCE[t.room] ?? 'facebook'}&utm_medium=${t.room}&utm_campaign=${t.kind}&utm_content=${day}`;
/**
 * The lines of a Cloudflare Pages `_redirects` file, one per code and day (a file may hold 2,000). 302: the address is for one day's post.
 * The site is built again with every import, so its window moves by itself. The app is built rarely: it holds the Pro codes only, for longer.
 * The Pro brief's code is in both: its picture prints the site's address (Ledger 12/19 2:45 AM ET).
 */
export function redirectLines(o: { today: string; back: number; ahead: number; pro: boolean; to: string }): string[] {
  const t0 = Date.parse(o.today + 'T12:00:00Z'), out: string[] = [];
  const codes = POST_KINDS.filter(k => (k.home === 'pro_group') === o.pro || (!o.pro && k.kind === 'brief_pro')).flatMap(k => [undefined, ...(o.pro || k.only ? [] : (Object.keys(AWAY) as Room[]).filter(r => r !== k.home && !(r === 'youtube' && !/_public$/.test(k.kind))))].map(r => ({ k, r })));
  for (let i = -o.back; i <= o.ahead; i++) { const day = iso(t0 + i * DAY); for (const { k, r } of codes) { const c = postCode(k.kind, day, r)!; out.push(`/${c} ${o.to}?${tags(c, readCode(c)!, day)} 302`); } }
  return out;
}
