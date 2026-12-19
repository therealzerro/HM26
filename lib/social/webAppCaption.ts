/**
 * REEL-WEB-02 (Ledger 12/17 2:35 AM ET): every reel caption says the web app is open.
 *
 * While FB_SITE_LINK_LIVE is on, a caption ends with the web app block and carries ONE link: the site's home address.
 * Every other link in it (the Free group, the Pro subscribe link, the join host) leaves, and a line that only pointed
 * at one goes whole. Off: the caption is unchanged.
 *
 *   Free and public reels: the web app line, the Pro week line while the launch offer is open, the address.
 *   Pro room reels (already Pro): how to sign in, and the app's own address. No offer line.
 *
 * No 18+ line in any caption (operator, 2026-12-17; replaces the 18+ line in Ledger's order of 2:35 AM).
 */
import { FB_SITE_LINK_LIVE, MEMBER_APP_HOST, SEARCH_SITE_HOST } from '../../constants/searchSite';
import { placesOf, postLink, type Room } from './postLink';
import { isCommentPrompt, isWeekCloses, withCommentPrompt } from './commentPrompts';

export const WEB_APP_CAPTION = {
  open: "The HitMaster web app is open. Sign in free: today's six, every state's results, and your own record.",
  /** CAPTION-FIX-2 (Ledger 12/18 7:40 AM ET, on the operator's word that Pro reels tell the roster to sign in). */
  pro: 'Your Pro is on in the HitMaster app. Sign in with the email on your Facebook subscription and Pro turns on by itself. If you see Free, tap "I subscribed on Facebook" in your account and we match it by hand.',
  proWeek: '7 days of Pro free. No card. Ends by itself.',
  link: SEARCH_SITE_HOST,
  /** ROUTES-1 (Ledger 12/19 1:25 AM ET): Instagram and YouTube captions only. No link in those captions can be tapped. */
  profile: 'Link in profile.',
  /** The Pro room's one link: the app itself. The lint lets it through at tier 4 only. */
  proLink: MEMBER_APP_HOST,
  /** The Pro line until 2026-12-18. Kept so stripWebApp still clears it from older saved captions. */
  oldPro: "The HitMaster web app is open. Sign in with the email you subscribed with: today's boards, every state's results, and your own record.",
  /** Removed from every caption on the operator's word, 2026-12-17. Kept so stripWebApp still clears it from older saved captions. */
  age: '18+ only.',
} as const;

/** Keeps the prompts of one day's Page posts apart. 0 = the morning brief; 6 and 7 = the two Page reels that have a public cut beside them. */
export const promptOffset = (kind: string): number => kind === 'allday_free' ? 6 : kind === 'verify_midday' ? 7 : 1 + ['allday', 'verify', 'record', 'midday', 'evening'].indexOf(kind.split('_')[0]);

/** The reel kinds posted in the Pro room. Their readers are Pro already. */
export const PRO_ROOM_KINDS: ReadonlySet<string> = new Set(['allday_pro', 'midday_pro', 'evening_pro', 'verify_pro']);

/** `post`: with it the address carries that post's own short code (CONTENT-LEDGER-1 part B); without it, the plain address. */
export interface PostOf { kind: string; day: string; room?: Room }
export const blockLink = (proRoom: boolean, post?: PostOf): string => { const host = proRoom ? WEB_APP_CAPTION.proLink : WEB_APP_CAPTION.link; return post ? postLink(host, post.kind, post.day, post.room) : host; };
export function webAppBlock(o: { proRoom: boolean; proWeek: boolean; post?: PostOf }): string {
  return (o.proRoom ? [WEB_APP_CAPTION.pro, blockLink(true, o.post)] : [WEB_APP_CAPTION.open, ...(o.proWeek ? [WEB_APP_CAPTION.proWeek] : []), blockLink(false, o.post)]).join('\n');
}

const URL_RE = /(?:https?:\/\/|www\.)[^\s)]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|dev|app|io)(?:\/[^\s)]*)?/gi;
const HASHTAGS = /^(?:\s*#\w+)+\s*$/;

/** The caption with every link taken out: a line that was only a pointer goes whole. Pure: tested. */
export function withoutLinks(text: string): string {
  return text.split('\n').flatMap(l => {
    if (!l.match(URL_RE)) return [l];
    const rest = l.replace(URL_RE, '').replace(/[\s:→👇👉.,-]+$/u, '').trim();
    // nothing left, or only a lead-in that ended in a colon or an arrow ("Join the Pro room:", "Free board every morning:")
    if (!rest || /[:→👇👉]\s*$/u.test(l.replace(URL_RE, '').trim()) && !/[.!?]\s*\S/.test(rest)) return [];
    return [l.replace(new RegExp(`[\\s:→👇👉]*${URL_RE.source}`, 'giu'), '').replace(/\s+$/, '').replace(/([^.!?])$/, '$1.')];
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The caption without the web app block (lib/social/bufferPlan.ts adds it back channel by channel). Pure: tested. */
export function stripWebApp(text: string): string {
  const ours = new Set<string>(Object.values(WEB_APP_CAPTION));
  return text.split('\n').filter(l => !ours.has(l.trim().replace(/\/[a-z]{2,3}\d{4}$/, '')) && !isCommentPrompt(l) && !isWeekCloses(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The caption the operator posts. Off (or a YouTube text): unchanged. `room` = where it is posted, else the kind's first place (postLink.ts).
 *  `day` = the post day; with it the address carries the post's own code, and a text for the Page ends with its comment prompt. */
export function withWebApp(text: string, o: { kind: string; proWeek: boolean; day?: string; live?: boolean; room?: Room }): string {
  if (!(o.live ?? FB_SITE_LINK_LIVE)) return text;
  const room = o.room ?? placesOf(o.kind)[0];
  const lines = withoutLinks(text).split('\n');
  const tags = lines.length && HASHTAGS.test(lines[lines.length - 1]) ? lines.pop()! : null;
  const body = lines.join('\n').trim();
  const all = [body, webAppBlock({ proRoom: PRO_ROOM_KINDS.has(o.kind), proWeek: o.proWeek, post: o.day ? { kind: o.kind, day: o.day, room } : undefined }), ...(tags ? [tags] : [])].filter(Boolean).join('\n\n');
  return o.day && room === 'public_page' ? withCommentPrompt(all, o.day, promptOffset(o.kind)) : all;
}
