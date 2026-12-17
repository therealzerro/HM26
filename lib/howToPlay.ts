/**
 * LAUNCH-1 section 7: How to play, one screen per state, member app only (Free: the member's own state; Pro: every state).
 *
 * Built ONLY from what was read on each lottery's own site:
 *  - the lottery's and the game's names: `site/streams.ts` NAMING (read 2026-12-15);
 *  - draw names and times: `site/drawTimes.ts`, the Q3 table (read 2026-12-15);
 *  - play types and the official address: `constants/howToPlayRead.ts` (read 2026-12-16; names shown only where a second,
 *    separate raw read on 2026-12-17 found every one letter for letter).
 * Where a fact was not read, the screen says nothing in its place and points to the lottery's own site.
 * Never a prize amount, a price, odds, an affiliate or tracking link, or a ticket sale. Never on a public page, the join host or an email.
 */
import { STREAMS, allDraws, streamByCode, type Stream } from '@/site/streams';
import { DRAW_TIMES } from '@/site/drawTimes';
import { HOW_TO_PLAY_READ, type HowToPlayRead } from '@/constants/howToPlayRead';

export const HOW_COPY = {
  title: 'How to play',
  subtitle: 'Every state: how to play, with the official link',
  listHead: 'Every state and province',
  yours: 'Your state',
  game: 'Game',
  lottery: 'Run by',
  draws: 'Draws',
  times: 'Draw times, as the lottery states them',
  noTimes: 'Draw times: see the official site.',
  untimed: (names: string) => `${names}: the time is not shown here. See the official site.`,
  plays: (lottery: string) => `Ways to play, as ${lottery} names them`,
  link: (lottery: string) => `Prizes and rules: see the ${lottery} site`,
  linkPlain: 'Prizes and rules: see the official site',
  age: 'For adults 18 and over. Rules, prizes and ages are set by each lottery; its own site is the word.',
  readOn: (d: string) => `Read on the lottery's own site, ${d}.`,
  noState: 'Choose your state in Profile to see how to play there.',
  toProfile: 'Choose my state',
  proOthers: 'Pro shows every state',
  back: 'Every state',
} as const;

export interface HowTime { name: string; text: string }
export interface HowToPlay {
  code: string; place: string; slug: string;
  game: string;
  /** null = not confirmed on the lottery's own site: no name of ours is put in its place */
  lottery: string | null;
  draws: string[];
  times: HowTime[];
  untimed: string[];
  /** null = not read (blocked, script-rendered, or its terms bar automated reading): the screen shows the link only */
  plays: string[] | null;
  /** https only, the lottery's own address; null = none confirmed */
  url: string | null;
  readOn: string | null;
}

const https = (u: string | null | undefined): string | null => {
  if (!u) return null;
  const v = /^https:\/\//.test(u) ? u : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u) ? 'https://' + u : null;
  // no query string or fragment: nothing that could carry tracking
  // an address with a query or fragment is not used (it could carry tracking, and cutting it would change the page): the home address stands in
  return v && !/[?#]/.test(v) ? v : null;
};

export function howToPlay(st: Stream, read: Record<string, HowToPlayRead> = HOW_TO_PLAY_READ): HowToPlay {
  const dt = DRAW_TIMES[st.code], r = read[st.code];
  const times: HowTime[] = (dt?.draws ?? []).map(d => ({
    name: d.name,
    text: `${dt?.about ? dt.about + ' ' : ''}${d.at}${dt?.zone ? ' ' + dt.zone : ''}${d.days ? ', ' + d.days : ''}`,
  }));
  return {
    code: st.code, place: st.name, slug: st.slug, game: st.game,
    lottery: st.naming?.lotteryName ?? null,
    draws: allDraws(st),
    times,
    untimed: dt?.untimed ?? [],
    plays: r?.read && r.playTypes?.length && !r.termsBarAutomated && r.secondRead === 'match' ? [...r.playTypes] : null,
    url: https(r?.url) ?? https(r?.home) ?? https(dt?.source?.split(',')[0]),
    readOn: r?.read ? HOW_TO_PLAY_READ_ON : null,
  };
}
export const HOW_TO_PLAY_READ_ON = '2026-12-16';

/** Every graded stream, in the site's order. */
export const howToPlayAll = (): HowToPlay[] => STREAMS.map(st => howToPlay(st));
/** One stream by its code; a member's home code that is not a stream (or none) gives null. */
export const howToPlayFor = (code: string | null | undefined): HowToPlay | null => {
  const st = code ? streamByCode(code) : undefined;
  return st ? howToPlay(st) : null;
};
/** Free sees the member's own state only; Pro sees every state. */
export const mayOpen = (pro: boolean, home: string | null, code: string): boolean => pro || (!!home && home === code);
