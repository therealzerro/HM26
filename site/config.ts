/**
 * MKT-107 — the search site (hitmasterzk.com). Plain TypeScript generator, no
 * framework, no client JavaScript needed to read a page (Ledger R8).
 *
 * Built output goes to site/dist (gitignored) and is NEVER committed: the repo
 * is public.
 */
import { SEARCH_SITE_ORIGIN } from '../constants/searchSite';

/** MKT-110 C3: the stable address of the email's board picture for one All-Day board date. Shown on no page. */
export const boardStillPath = (date: string) => `/img/board/allday-${date}.jpg`;

/**
 * The web app's log-in page for the site's "Log in" links. Empty = no "Log in" anywhere.
 * 2026-12-16, the operator's word: the real web app address (live since 2:08 PM ET). The /v/ video list is
 * readable by this host only.
 */
export const WEB_APP_LOGIN_URL: string = 'https://app.hitmasterzk.com/sign-in';

export const SITE = {
  origin: SEARCH_SITE_ORIGIN,
  name: 'HitMaster ZK6',
  /** History on the site starts here. Every page that counts says so (R2f, R6). */
  historyStart: '2026-04-09',
  historyStartLabel: 'April 9, 2026',
  streamCount: 39,
  /** Date and number pages become indexable at this many verified streams (R2f). */
  indexableAtStreams: 8,
  /** A stream page opens when this many of its most recent days are verified (R2f). */
  streamOpenDays: 30,
  /**
   * THE ONE VOCABULARY SWITCH (I1 / R5).
   *   'search' — each jurisdiction's own game name, "[State] Lottery" as the
   *              agency's name, and draw / results / midday / evening are
   *              allowed as factual nouns.
   *   'brand'  — the in-app brand voice: no game names, no "lottery".
   * The operator may still overrule R5; flipping this is the whole change.
   */
  vocab: 'search' as 'search' | 'brand',
  freeGroupFallback: 'https://www.facebook.com/groups/3851453614997541',
  /**
   * TWO DOORS (MKT-108 R-2). The Facebook door of each offer is live. The site
   * door (free account, Pro by crypto pass) is shown but NOT a link until its
   * milestone ships (M2 / M4, frozen behind SEC-07). Set the URL to open one.
   */
/**
   * Where the Pro Brief images live (public bucket, briefs/<day>/hm-pro-brief-<day>.png).
   * Read at BUILD time only; the page serves its own copy, never this address.
   */
  briefBase: 'https://tgagarhwqbdcwoqhpapi.supabase.co/storage/v1/object/public/marketing-reels/briefs',
  siteDoors: {
    /**
     * The web app's log-in page. EMPTY = the site shows no "Log in" and no "Your free account is ready" block
     * (Ledger, MKT-111: only when the web app has its address). One setting turns both on:
     * WEB_APP_LOGIN_URL below, or the build variable SITE_WEB_APP_URL for a single build. Which address goes
     * here is the operator's call; it stays empty until he names it.
     */
    get freeAccountUrl(): string { return process.env.SITE_WEB_APP_URL ?? WEB_APP_LOGIN_URL; },
    proCheckoutUrl: '' as string,
  },
  /**
   * THE EMAIL BOX (MKT-109, Ledger order 2026-12-15). It stands where "Create a free account —
   * Opening soon" stood, until accounts open (freeAccountUrl set). The form posts to our one
   * function; the bot check loads only when the visitor touches the field.
   * siteKey comes from the build's environment (SITE_TURNSTILE_SITE_KEY). EMPTY = NO BOX: the
   * pages keep "Create a free account — Opening soon" exactly as before. So nothing changes on
   * any published page until the function is live and the operator hands the build a key.
   */
  lead: { endpoint: 'https://tgagarhwqbdcwoqhpapi.supabase.co/functions/v1/web-lead', /** MKT-111: where a page asks for today's board (number 1 for anyone after release; all six for a member's device). */ boardEndpoint: 'https://tgagarhwqbdcwoqhpapi.supabase.co/functions/v1/site-board', get siteKey(): string { return process.env.SITE_TURNSTILE_SITE_KEY ?? ''; } },
} as const;

/** Release clock — the TypeScript mirror of public.site_board_released() (R3). */
export const RELEASE = {
  allday:  { dayOffset: 0, hour: 8,  minute: 45 },
  midday:  { dayOffset: 0, hour: 16, minute: 30 },
  evening: { dayOffset: 1, hour: 8,  minute: 30 },
} as const;
/**
 * The earliest draw of any stream on any day, Eastern time: Tennessee's morning
 * draw as the app's ticker carries it (9:53 AM ET; Tennessee's own site refused
 * the survey, so this time is NOT confirmed from the lottery). A board set at or
 * after this time was not set before the day's draws.
 */
export const FIRST_DRAW_ET = { hour: 9, minute: 53 } as const;
export type Scope = keyof typeof RELEASE;
export const SCOPES: Scope[] = ['allday', 'midday', 'evening'];
export const SCOPE_LABEL: Record<Scope, string> = { allday: 'All-Day', midday: 'Midday', evening: 'Evening' };

/** UTM scheme (D7): utm_source=site&utm_medium=<page type>&utm_campaign=<cta id>. */
export type PageType = 'home' | 'today' | 'state' | 'date' | 'statemonth' | 'results' | 'game' | 'about' | 'grade' | 'number' | 'record' | 'free' | 'pro' | 'how' | 'legal' | 'guide' | 'statepart';   // 'guide': the SEO-1 search pages; 'statepart': SEO-2 B, one part of the day in one state
export function withUtm(url: string, medium: PageType, campaign: string): string {
  const u = new URL(url);
  u.searchParams.set('utm_source', 'site');
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

/**
 * Build guard (Ledger 12/15, C4). A bot-check SITE key is public and exactly 24 characters. On 12/15 a
 * longer, secret-shaped value was put in the build variable and published twice. An empty key is allowed
 * (it means "no form on the page"); any other length stops the build before a page is written.
 * The message never repeats the value.
 */
export const BOT_KEY_LENGTH = 24;
export function assertBotSiteKey(name: string, key: string): void {
  if (key !== '' && key.length !== BOT_KEY_LENGTH) {
    throw new Error(`${name} is ${key.length} characters; a bot-check site key is exactly ${BOT_KEY_LENGTH}. Check that the SITE key (not the secret) is in the build variable. Nothing was built.`);
  }
}
