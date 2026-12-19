/**
 * bufferPlan — MKT-106 (Ledger work order 2026-12-12): the Buffer FREE-plan
 * posting plan. ONE builder, two outputs: the captions sheet's "BUFFER" block
 * (scripts/render-captions-pdf.ts) and the Admin → Reels chips + copy buttons.
 *
 * Nothing here posts and nothing here calls Buffer. The operator schedules by
 * hand in the Buffer app; this module only decides which export may go to
 * which channel, when, and with what text.
 *
 * No RN imports — read by the app and by node scripts.
 */
import { lintCaption, type LintViolation } from './brandLint';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '../../constants/proOffer';
import { FB_SITE_LINK_LIVE, JOIN_HOST } from '../../constants/searchSite';
import { loginDoorLine } from './loginDoor';
import { WEB_APP_CAPTION, blockLink, stripWebApp, webAppBlock, promptOffset } from './webAppCaption';
import { withCommentPrompt } from './commentPrompts';

// ── Buffer free-plan facts (Section B; Buffer's pricing + support pages, 12/12) ──
export const BUFFER_FACTS = {
  channels: ['Facebook Page', 'Instagram', 'YouTube'] as const,
  queuePerChannel: 10,
  /** Rolling 24 hours, not a calendar day. */
  dailyCap: { fb: 35, ig: 50, yt: 2 },
  /** No two Buffer posts to one channel inside this many minutes. */
  minSpacingMinutes: 90,
  igCaptionMax: 2200,
  ytTitleMax: 100,
  ytDescriptionMax: 5000,
} as const;

export const BUFFER_QUEUE_LINE =
  `Buffer queue: up to ${BUFFER_FACTS.queuePerChannel} per channel. YouTube: ${BUFFER_FACTS.dailyCap.yt} per rolling 24h (free plan).`;

export const HASHTAGS = '#DataAnalysis #PatternAnalysis';
export const IG_LINK_LINE = 'Free board every morning — link in bio.';

export type Channel = 'fb' | 'ig' | 'yt';

// ── Which kinds are which ────────────────────────────────────────────────────
const PRO_KINDS = new Set(['allday_pro', 'midday_pro', 'evening_pro']);
const FREE_KINDS = new Set(['allday_free', 'midday_free', 'evening_free']);
const VERIFY_KINDS = new Set(['verify', 'verify_midday']);
/** Covered / tier-1 cuts — the only kinds YouTube may carry (R6, R24). */
export const YOUTUBE_KINDS = new Set(['allday_public', 'verify_public', 'record_public']);

const m = (h: number, min = 0) => h * 60 + min;
/** "Pro after the draw" (R1): Midday board releases 4:30 PM ET the same day. */
export const MIDDAY_RELEASE_MIN = m(16, 30);
/** All-Day + Evening Pro boards: 8:30 AM ET the next day (confirmed by Ledger 12/12; a timer option comes later). */
export const NEXT_MORNING_RELEASE_MIN = m(8, 30);

const nextDay = (day: string) => new Date(new Date(day + 'T00:00:00Z').getTime() + 86400000).toISOString().slice(0, 10);
const clock = (min: number) => {
  const h = Math.floor(min / 60), mm = min % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export interface EtNow { day: string; minutes: number }
export function etNow(d: Date = new Date()): EtNow {
  const day = d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const [h, mi] = d.toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  return { day, minutes: (h % 24) * 60 + mi };
}

export interface Eligibility {
  fb: boolean;
  ig: boolean;
  yt: boolean;
  /** Short reason shown beside the chip. */
  note: string;
  /** Page/IG release moment for a Pro cut, when it is still ahead. */
  releasesAt?: string;
  /** True = may only be scheduled the same morning it is built / checked, never days ahead (C4). */
  sameDayOnly: boolean;
}

/**
 * Section C. `reelDate` is the row's reel_date (a board's own day; a verify
 * reel's graded day). `now` is the Eastern clock.
 */
export function bufferEligibility(kind: string, reelDate: string, now: EtNow): Eligibility {
  if (YOUTUBE_KINDS.has(kind)) {
    return { fb: true, ig: true, yt: true, note: 'covered cut — the only kind YouTube takes', sameDayOnly: kind !== 'record_public' };
  }
  if (PRO_KINDS.has(kind)) {
    const sameDayMidday = kind === 'midday_pro';
    const relDay = sameDayMidday ? reelDate : nextDay(reelDate);
    const relMin = sameDayMidday ? MIDDAY_RELEASE_MIN : NEXT_MORNING_RELEASE_MIN;
    const released = now.day > relDay || (now.day === relDay && now.minutes >= relMin);
    const when = `${relDay.slice(5)} ${clock(relMin)} ET`;
    return {
      fb: released, ig: released, yt: false,
      note: released ? 'Pro cut — released; never YouTube' : `Pro cut — Page/IG only after ${when}; never YouTube`,
      releasesAt: released ? undefined : when,
      sameDayOnly: true,
    };
  }
  if (kind === 'verify_midday') {
    const released = now.day > reelDate || now.minutes >= MIDDAY_RELEASE_MIN;
    return {
      fb: released, ig: released, yt: false,
      note: released ? 'same-day verify — Page/IG; never YouTube' : `same-day verify — Page/IG only after ${clock(MIDDAY_RELEASE_MIN)} ET; never YouTube`,
      releasesAt: released ? undefined : `${reelDate.slice(5)} ${clock(MIDDAY_RELEASE_MIN)} ET`,
      sameDayOnly: true,
    };
  }
  if (kind === 'verify') {
    return { fb: true, ig: true, yt: false, note: 'verify — Page/IG; check it has matches at post time; never scheduled ahead; never YouTube', sameDayOnly: true };
  }
  if (FREE_KINDS.has(kind)) {
    return { fb: true, ig: true, yt: false, note: 'Free cut — Page/IG; digits visible, so never YouTube', sameDayOnly: true };
  }
  return { fb: false, ig: false, yt: false, note: 'not a Buffer kind', sameDayOnly: true };
}

// ── YouTube titles (E2) ──────────────────────────────────────────────────────
export const YT_TITLE_BANK: Record<string, string[]> = {
  allday_public: [
    'Six signals, before the draw · HitMaster ZK6',
    "This morning's six, graded in the open · HitMaster ZK6",
    "Today's six, before the draw · HitMaster ZK6",
  ],
  verify_public: [
    "Yesterday's board, graded · HitMaster ZK6",
    'Checked against the draw results · HitMaster ZK6',
    'Every match and every miss · HitMaster ZK6',
  ],
  record_public: [
    'Thirty days on the record · HitMaster ZK6',
    'The record, draw by draw · HitMaster ZK6',
  ],
};

const dayNumber = (day: string) => Math.round(new Date(day + 'T00:00:00Z').getTime() / 86400000);
/** Rotates by calendar day, so the same kind never carries the same title two days running. */
export function youtubeTitle(kind: string, postDay: string): string | null {
  const bank = YT_TITLE_BANK[kind];
  return bank ? bank[dayNumber(postDay) % bank.length] : null;
}

// ── Lint ─────────────────────────────────────────────────────────────────────
const URL_RE = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|app|co)\b\S*/i;
const SESSION_WORD_RE = /\b(mid-?day|evening|all[- ]day)\b/i;
const PRO_WORD_RE = /\bpro\b/i;
const PRICE_RE = /\$\s?\d|\/mo\b|\bper month\b/i;
const WORDMARK_RE = /HitMaster ZK6/g;

export interface FieldLint { ok: boolean; problems: string[] }
const fromViolations = (vs: LintViolation[]) => vs.filter(v => v.blocking).map(v => `${v.rule}: "${v.term}"`);

/** ≤100, no URL, no digits outside the wordmark, no session word, no price, no Pro, tier 1. */
export function lintYoutubeTitle(title: string): FieldLint {
  const problems: string[] = [];
  if (title.length > BUFFER_FACTS.ytTitleMax) problems.push(`title is ${title.length} characters (limit ${BUFFER_FACTS.ytTitleMax})`);
  if (URL_RE.test(title)) problems.push('title carries a link');
  const bare = title.replace(WORDMARK_RE, '');
  if (/\d/.test(bare)) problems.push('title carries a digit');
  if (SESSION_WORD_RE.test(bare)) problems.push('title names a session');
  if (PRICE_RE.test(bare)) problems.push('title carries a price');
  if (PRO_WORD_RE.test(bare)) problems.push('title mentions Pro');
  problems.push(...fromViolations(lintCaption(title, 1).violations));
  return { ok: problems.length === 0, problems };
}

/** Tier 1, the free group link as the only link, no price, no Pro, no session word, ≤5,000. */
/** With the web app switch on, the one address is the site's, given as `freeGroupUrl`. */
export function lintYoutubeDescription(text: string, freeGroupUrl: string, webApp = false): FieldLint {
  const problems: string[] = [];
  if (text.length > BUFFER_FACTS.ytDescriptionMax) problems.push(`description is ${text.length} characters (limit ${BUFFER_FACTS.ytDescriptionMax})`);
  const links = text.match(new RegExp(URL_RE.source, 'gi')) ?? [];
  if (links.some(l => !freeGroupUrl || !l.startsWith(freeGroupUrl))) problems.push('description carries a link that is not the free group link');
  if (freeGroupUrl && !text.includes(freeGroupUrl)) problems.push('description is missing the free group link');
  if (PRICE_RE.test(text)) problems.push('description carries a price');
  if (PRO_WORD_RE.test(text)) problems.push('description mentions Pro');
  if (SESSION_WORD_RE.test(text)) problems.push('description names a session');
  problems.push(...fromViolations(lintCaption(text, 1, { webApp }).violations));
  return { ok: problems.length === 0, problems };
}

/** No link anywhere (not clickable on Instagram), the bio line present, ≤2,200, Page rules. */
const OUR_LINK = new RegExp(`${WEB_APP_CAPTION.link.replace('.', '\\.')}(?:\\/[a-z]{2,3}\\d{4})?(?![\\w/?#-])`, 'g');
/** With the web app switch on: the site's bare address may stand as plain text, and the bio line is gone. */
export function lintInstagramCaption(text: string, webApp = false): FieldLint {
  const problems: string[] = [];
  if (text.length > BUFFER_FACTS.igCaptionMax) problems.push(`caption is ${text.length} characters (limit ${BUFFER_FACTS.igCaptionMax})`);
  if (URL_RE.test(webApp ? text.replace(OUR_LINK, '') : text)) problems.push('caption carries a link (not clickable on Instagram)');
  if (webApp ? /link in bio/i.test(text) : false) problems.push('"link in bio" is not used');
  if (!webApp && !text.includes(IG_LINK_LINE)) problems.push('caption is missing the "link in bio" line');
  problems.push(...fromViolations(lintCaption(text, 2, { webApp }).violations));
  return { ok: problems.length === 0, problems };
}

/** Page caption: BRAND-09 surface, pricing allowed — the free-room rule set (tier 2). */
export function lintPageText(text: string, webApp = false): FieldLint {
  const problems = fromViolations(lintCaption(text, 2, { webApp }).violations);
  return { ok: problems.length === 0, problems };
}

// ── Text builders ────────────────────────────────────────────────────────────
export interface BufferCfg { freeGroupUrl?: string; proUrl?: string; proPrice?: string; /** PRO-WEEK-1: the offer window is open (read at run time). */ proWeekOpen?: boolean; }
export interface BufferReel { kind: string; reel_date: string; caption: string; video_path?: string | null }

const isLinkLine = (l: string) => URL_RE.test(l);
const isTagLine = (l: string) => /^(\s*#\w+)+\s*$/.test(l);

/** The stored caption with its link lines and hashtag lines taken off. */
export function captionBody(caption: string): string {
  return caption.split('\n').filter(l => !isLinkLine(l) && !isTagLine(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Lowercase export filename, as Admin shows it. */
export function exportFilename(r: BufferReel): string {
  const fromPath = r.video_path?.split('/').pop();
  return (fromPath ?? `${r.kind}_${r.reel_date.replace(/-/g, '')}.mp4`).toLowerCase();
}

export interface BufferTexts {
  file: string;
  fbCaption: string;
  igCaption: string;
  ytTitle: string | null;
  ytDescription: string | null;
  /** Facebook only; posted and pinned by hand after the reel publishes. */
  firstComment: string | null;
  lint: { fb: FieldLint; ig: FieldLint; ytTitle: FieldLint | null; ytDescription: FieldLint | null; firstComment: FieldLint | null };
  ok: boolean;
}

/**
 * Every text one export needs for Buffer. `postDay` = the day it is posted
 * (the YouTube title rotates on it).
 * LAUNCH-1 5a (`webOpen`, the one switch): the Free group link leaves the Facebook caption and the web app line
 * takes its place in the first comment. Pro cuts and YouTube are as before.
 */
export function buildBufferTexts(r: BufferReel, cfg: BufferCfg, postDay: string, webOpen: boolean = FB_SITE_LINK_LIVE): BufferTexts {
  const free = cfg.freeGroupUrl ?? '';
  const proUrl = cfg.proUrl || SOCIAL_PRO_URL;
  const price = cfg.proPrice || PRO_PRICE_DISPLAY;
  const body = captionBody(stripWebApp(r.caption));   // REEL-WEB-02: the block goes back on the Page caption only
  const isPro = PRO_KINDS.has(r.kind);
  const isVerify = VERIFY_KINDS.has(r.kind);

  // Line 1 (R18): the free group link; the Subscribe link on a released Pro-room cut.
  const line1 = isPro ? `Subscribe: ${proUrl}` : `Free board every morning: ${free}`;
  // FB-PLAN-1: every Page post ends with the day's one comment prompt.
  const fbCaption = withCommentPrompt([...(webOpen && !isPro ? [] : [line1, '']), body, '', ...(webOpen && !isPro ? [webAppBlock({ proRoom: false, proWeek: cfg.proWeekOpen === true, post: { kind: r.kind, day: postDay, room: 'public_page' } }), ''] : []), HASHTAGS].join('\n'), postDay, promptOffset(r.kind));
  // CAPTION-FIX-1 (Ledger 12/17 11:25 AM): Instagram and YouTube keep the web app line. The address is plain text; "link in bio" is not used.
  const onWeb = webOpen && !isPro;
  const igCaption = (onWeb ? [body, '', webAppBlock({ proRoom: false, proWeek: cfg.proWeekOpen === true, post: { kind: r.kind, day: postDay, room: 'instagram' } }), WEB_APP_CAPTION.profile, '', HASHTAGS] : [IG_LINK_LINE, '', body, '', HASHTAGS]).join('\n');

  const yt = YOUTUBE_KINDS.has(r.kind);
  const ytTitle = yt ? youtubeTitle(r.kind, postDay) : null;
  // YouTube stays tier 1: the web app line and the address, no Pro week line.
  const ytDescription = yt ? [body, '', ...(onWeb ? [WEB_APP_CAPTION.open, blockLink(false, { kind: r.kind, day: postDay, room: 'youtube' }), WEB_APP_CAPTION.profile] : [`Free board every morning: ${free}`]), '', `#Shorts ${HASHTAGS}`].join('\n') : null;

  const proComment = `Pro reads every board first — ${price} 👇 ${proUrl}`;
  const firstComment = webOpen && !isPro ? [loginDoorLine('fb_page', true, cfg.proWeekOpen === true), ...(isVerify ? [proComment] : [])].join('\n')
    : yt ? `Free board every morning 👇 ${free}`
    : isVerify || isPro ? proComment
      : `Free board every morning 👇 ${free}`;

  const lint = {
    fb: lintPageText(fbCaption, webOpen && !isPro),
    ig: lintInstagramCaption(igCaption, onWeb),
    ytTitle: ytTitle ? lintYoutubeTitle(ytTitle) : null,
    ytDescription: ytDescription ? lintYoutubeDescription(ytDescription, onWeb ? WEB_APP_CAPTION.link : free, onWeb) : null,
    firstComment: lintPageText(firstComment),
  };
  if (fbCaption.includes(JOIN_HOST)) { lint.fb.ok = false; lint.fb.problems.push('the web app link goes in the first comment, never in the post'); }
  if (!free && !webOpen) for (const f of [lint.fb, lint.firstComment]) { f.ok = false; f.problems.push('free group link is not set (app_config.social_free_group_url)'); }
  const ok = lint.fb.ok && lint.ig.ok && (lint.ytTitle?.ok ?? true) && (lint.ytDescription?.ok ?? true) && (lint.firstComment?.ok ?? true);
  return { file: exportFilename(r), fbCaption, igCaption, ytTitle, ytDescription, firstComment, lint, ok };
}

// ── The day's Buffer slots (Section D, items 4–7) ────────────────────────────
export interface BufferSlot {
  id: 'morning' | 'afternoon' | 'sameday' | 'weekly';
  /** Day of week this slot exists on (0 = Sunday); absent = every day. */
  onlyDow?: number;
  time: string;
  minutes: number;
  title: string;
  /** Kind for Page + Instagram. */
  pageKind: string;
  /** Kinds for YouTube, first one that exists wins; empty = no YouTube post in this slot. */
  youtubeKinds: string[];
  optional: boolean;
  note: string;
}

export const BUFFER_SLOTS: BufferSlot[] = [
  {
    id: 'morning', time: '9:30 AM', minutes: m(9, 30), title: 'Free All-Day board',
    pageKind: 'allday_free', youtubeKinds: ['allday_public'], optional: false,
    note: 'YouTube slot 1 of 2. Schedule the same morning the reels are built.',
  },
  {
    id: 'afternoon', time: '1:00 PM', minutes: m(13, 0), title: "Yesterday's board, graded",
    pageKind: 'verify', youtubeKinds: ['verify_public', 'record_public'], optional: false,
    note: 'Never on a zero-match day — check the reel before scheduling. YouTube slot 2 of 2: the public verify if it was built (3 of 6 or better), else the 30-day record.',
  },
  {
    id: 'sameday', time: 'after 4:30 PM', minutes: m(16, 30), title: 'Same-day midday verify',
    pageKind: 'verify_midday', youtubeKinds: [], optional: true,
    note: 'Only when it exists and has matches. Never YouTube — the cap of 2 is used.',
  },
  // Ledger ruling 12/12 (MKT-106 conflict 1): record_public has no daily Page
  // slot; it goes to Page + Instagram once a week, Sunday evening, alongside
  // the Sunday receipts.
  {
    id: 'weekly', time: '7:00 PM', minutes: m(19, 0), title: 'The 30-day record (Sundays)', onlyDow: 0,
    pageKind: 'record_public', youtubeKinds: [], optional: true,
    note: 'Sundays only, alongside the Sunday receipts. Page + Instagram. YouTube takes this reel only as the 1:00 PM fallback.',
  },
];

/** The slots that exist on `postDay`. */
export function slotsFor(postDay: string): BufferSlot[] {
  const dow = new Date(postDay + 'T00:00:00Z').getUTCDay();
  return BUFFER_SLOTS.filter(s => s.onlyDow === undefined || s.onlyDow === dow);
}

export interface PlannedPost { slot: BufferSlot; channel: Channel; reel: BufferReel; texts: BufferTexts }
export interface DayPlan { posts: PlannedPost[]; warnings: string[] }

/** Builds the day's Buffer posts from the rows the sheet already holds. */
export function planBufferDay(rows: BufferReel[], cfg: BufferCfg, postDay: string): DayPlan {
  const posts: PlannedPost[] = [];
  const warnings: string[] = [];
  const newest = (kind: string) => rows.filter(r => r.kind === kind).sort((a, b) => (a.reel_date < b.reel_date ? 1 : -1))[0];
  for (const slot of slotsFor(postDay)) {
    const page = newest(slot.pageKind);
    if (page) {
      const texts = buildBufferTexts(page, cfg, postDay);
      posts.push({ slot, channel: 'fb', reel: page, texts }, { slot, channel: 'ig', reel: page, texts });
    } else if (!slot.optional) {
      warnings.push(`${slot.time}: no ${slot.pageKind} reel was built — nothing for Page / Instagram in this slot.`);
    }
    const ytReel = slot.youtubeKinds.map(newest).find(Boolean);
    if (ytReel) posts.push({ slot, channel: 'yt', reel: ytReel, texts: buildBufferTexts(ytReel, cfg, postDay) });
    else if (slot.youtubeKinds.length) warnings.push(`${slot.time}: no ${slot.youtubeKinds.join(' / ')} reel was built — no YouTube post in this slot.`);
  }
  warnings.push(...checkPlan(posts));
  return { posts, warnings };
}

/** Spacing (90 minutes per channel) and the YouTube cap of 2. */
export function checkPlan(posts: { slot: { minutes: number; time: string }; channel: Channel }[]): string[] {
  const out: string[] = [];
  for (const ch of ['fb', 'ig', 'yt'] as Channel[]) {
    const times = posts.filter(p => p.channel === ch).map(p => p.slot.minutes).sort((a, b) => a - b);
    for (let i = 1; i < times.length; i++) {
      if (times[i] - times[i - 1] < BUFFER_FACTS.minSpacingMinutes) out.push(`${ch.toUpperCase()}: two posts ${times[i] - times[i - 1]} minutes apart (minimum ${BUFFER_FACTS.minSpacingMinutes}).`);
    }
    if (ch === 'yt' && times.length > BUFFER_FACTS.dailyCap.yt) out.push(`YouTube: ${times.length} posts planned, the free plan allows ${BUFFER_FACTS.dailyCap.yt} per rolling 24h.`);
  }
  return out;
}
