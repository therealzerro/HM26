/**
 * MKT-114 (Ledger 2026-12-15 8:06 PM, section 3) — our social accounts, in one place. Add an account here and it appears
 * everywhere: the member app's Account list, Home icon row, the site footer, /about/ and the Organization markup.
 * Plain links only: no widget, SDK, pixel or embedded button. These links go OUT; nothing here puts our site or app
 * address on a Meta or YouTube surface (the valve in constants/searchSite.ts is unchanged).
 */
import { PRO_ROOM_URL } from './proOffer';

/** Confirmed against the handle's own page on 2026-12-15. */
export const YOUTUBE_CHANNEL_ID = 'UCkOJ8ugcbqqMcUX6VXvbyhg';
export const YOUTUBE_SUBSCRIBE_URL = `https://www.youtube.com/channel/${YOUTUBE_CHANNEL_ID}?sub_confirmation=1`;
export const FREE_GROUP_URL = 'https://www.facebook.com/groups/3851453614997541';

export type SocialIcon = 'youtube' | 'facebook' | 'instagram' | 'group' | 'room';
export interface SocialAccount {
  name: string; handle: string; url: string; icon: SocialIcon; verb: 'Subscribe' | 'Follow' | 'Join' | 'Open';
  /** A public profile of ours: listed in the Organization markup (sameAs). */
  profile?: true;
  /** Shown to Pro members only, and never on the site. */
  proOnly?: true;
}
export const SOCIAL: readonly SocialAccount[] = [
  { name: 'YouTube', handle: '@HitmasterZK', url: 'https://www.youtube.com/@HitmasterZK', icon: 'youtube', verb: 'Subscribe', profile: true },
  { name: 'Facebook', handle: 'HitMasterapp', url: 'https://www.facebook.com/HitMasterapp', icon: 'facebook', verb: 'Follow', profile: true },
  { name: 'Instagram', handle: 'hitmasterzk', url: 'https://www.instagram.com/hitmasterzk', icon: 'instagram', verb: 'Follow', profile: true },
  { name: 'Free group', handle: 'On Facebook', url: FREE_GROUP_URL, icon: 'group', verb: 'Join' },
  { name: 'Pro room', handle: 'On Facebook', url: PRO_ROOM_URL, icon: 'room', verb: 'Open', proOnly: true },
];
export const publicAccounts = (): readonly SocialAccount[] => SOCIAL.filter(a => !a.proOnly);
export const accountsFor = (pro: boolean): readonly SocialAccount[] => SOCIAL.filter(a => pro || !a.proOnly);

/** Our own line icons: stroke paths on a 24 by 24 grid, used by the site and the app alike. */
export const SOCIAL_ICON_PATHS: Record<SocialIcon, string> = {
  youtube: 'M6 5h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4zM10 9l5 3-5 3z',
  facebook: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM16 8h-1.5A2.5 2.5 0 0 0 12 10.5V21M9 13.5h6',
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17 7h.01',
  group: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  room: 'M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2',
};

// ── Video ────────────────────────────────────────────────────────────────────
/** One entry of /v/latest.json on the site: the video's id and when it was published. Nothing else is written. */
export interface VideoEntry { id: string; published: string }
export const VIDEO_LIST_PATH = '/v/latest.json';
export const videoCoverPath = (id: string) => `/v/${id}.jpg`;
export const VIDEO_KEEP = 5;
export const VIDEO_STALE_DAYS = 14;
export const isVideoEntry = (v: unknown): v is VideoEntry => {
  const e = v as VideoEntry;
  return !!e && typeof e.id === 'string' && /^[\w-]{11}$/.test(e.id) && typeof e.published === 'string' && Number.isFinite(Date.parse(e.published));
};
export const isStale = (e: VideoEntry, nowMs: number): boolean => nowMs - Date.parse(e.published) > VIDEO_STALE_DAYS * 86_400_000;
/** The player's address. It is requested only after a tap; that tap is what starts it. */
export const playerUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&autoplay=1`;
/** P5. Set by Ledger only. It never takes an entry from the feed. */
export const PRO_SHEET_VIDEO_ID: string | null = null;

export const VIDEO_COPY = {
  latest: 'Watch the latest board.', today: "Watch today's board.", waiting: 'While you wait: the last board on video.',
  posted: 'Posted {day}.', postedShort: 'Posted {day}. Under a minute.',
  videos: 'Videos', seeAll: 'See all on YouTube', subscribe: 'Subscribe on YouTube', play: 'Play the video posted {day}',
  follow: 'Follow HitMaster',
  // The order's line said "every day". The channel's own feed shows none between October 26 and December 12, so those words are left out.
  receipts: ['Receipts are posted on ', ' and ', '.'] as const,
} as const;
export const postedDay = (published: string) => new Date(published).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
