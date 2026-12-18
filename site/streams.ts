/**
 * The 39 draw streams (R4): one page per stream. Tri-State is one draw for
 * Maine, New Hampshire and Vermont; Western Canada is one draw for Alberta,
 * Saskatchewan and Manitoba. "42 states and provinces" stays the count in copy.
 *
 * `game` is the jurisdiction's own name for its three-digit game as stored in
 * histories (lib/parseLedger.ts GAME_VALID_MAP). Draw times, source pages and
 * terms notes are NOT here yet: they come from the R2d source survey and are
 * added only once read from the lottery's own site.
 */
export interface Stream {
  code: string;             // histories.jurisdiction
  slug: string;             // /<slug>/
  name: string;             // page name
  covers?: string[];        // the jurisdictions one shared draw covers
  game: string;             // the game's name as the lottery itself spells it (see NAMING)
  sessions: ('midday' | 'evening')[];
  /** Postal form players type ("OH Pick 3"). Absent for a shared draw. */
  abbr?: string;
  /** Read on the lottery's own site (Ledger 2026-12-15 5:12 PM). Absent = NOT CONFIRMED: the page then uses no name of ours in its place. */
  naming?: Naming;
  /** MD-PAGE-01: a state with a page and nothing else. Not graded, not on the record, in no count, not in STREAMS. */
  pageOnly?: true;
}

/**
 * How each lottery names its own game and draws, read from the lottery's OWN site on 2026-12-15
 * (sources and quotes: docs/mkt107_source_survey.md section 5). Never from Lottery Post or a results site.
 *   draws      every draw the lottery holds for this game, by the lottery's own names, in order. [] = one daily draw.
 *   label      the lottery's name for the draw held in our midday / evening part of the day, when exactly one draw
 *              falls in it. Where more than one does (DC, GA, TX), the page keeps "Midday" / "Evening" as its own
 *              grouping and names the lottery's draws once in a sentence.
 *   former     an earlier name of the same game, only with a year read on the lottery's own site.
 *   lotteryName the agency's name as it writes it.
 *   stateLottery "{State} Lottery" as players type it, when that reads true for the agency (not for Canada or a shared draw).
 */
export interface Naming {
  draws: string[];
  label?: { midday?: string; evening?: string };
  former?: { name: string; until: number };
  lotteryName: string;
  stateLottery?: string;
}

const both: Stream['sessions'] = ['midday', 'evening'];
const eve: Stream['sessions'] = ['evening'];
const s = (code: string, name: string, game: string, sessions = both, extra: Partial<Stream> = {}): Stream =>
  ({ code, name, game, sessions, slug: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), ...extra });

const ME = { midday: 'Midday', evening: 'Evening' };
const DN = { midday: 'Day', evening: 'Night' };
const DE_ = { midday: 'Day', evening: 'Evening' };
const two = (label: { midday: string; evening: string }, lotteryName: string, stateLottery?: string, former?: Naming['former']): Naming =>
  ({ draws: [label.midday, label.evening], label, lotteryName, stateLottery, former });
const one = (lotteryName: string, stateLottery?: string, former?: Naming['former']): Naming => ({ draws: [], lotteryName, stateLottery, former });

/** Keyed by histories.jurisdiction. A stream that is not here could not be read on its lottery's own site: FLAGGED, not guessed. */
export const NAMING: Record<string, Naming> = {
  AR: two(ME, 'Arkansas Scholarship Lottery', 'Arkansas Lottery'),
  CA: two(ME, 'California Lottery', 'California Lottery'),
  CO: two(ME, 'Colorado Lottery', 'Colorado Lottery'),
  CT: two(DN, 'CT Lottery', 'Connecticut Lottery'),
  DC: { draws: ['Day', 'Evening', 'Night'], lotteryName: 'DC Lottery', stateLottery: 'DC Lottery' },
  DE: two(DN, 'Delaware Lottery', 'Delaware Lottery'),
  FL: two(ME, 'Florida Lottery', 'Florida Lottery', { name: 'CASH 3', until: 2016 }),
  GA: { draws: ['Midday', 'Evening', 'Night'], lotteryName: 'Georgia Lottery', stateLottery: 'Georgia Lottery' },
  IA: two(ME, 'Iowa Lottery', 'Iowa Lottery'),
  ID: two(DN, 'Idaho Lottery', 'Idaho Lottery'),
  IN: two(ME, 'Hoosier Lottery', 'Indiana Lottery'),
  KY: two(ME, 'Kentucky Lottery Corporation', 'Kentucky Lottery'),
  LA: one('Louisiana Lottery', 'Louisiana Lottery'),
  'ME,NH,VT': two(DE_, 'Tri-State Lotto Commission'),
  MI: two(ME, 'Michigan Lottery', 'Michigan Lottery'),
  MN: one('Minnesota State Lottery', 'Minnesota Lottery'),
  MS: two(ME, 'Mississippi Lottery Corporation', 'Mississippi Lottery'),
  NE: one('Nebraska Lottery', 'Nebraska Lottery'),
  NJ: two(ME, 'New Jersey Lottery', 'New Jersey Lottery'),
  NM: two(DE_, 'New Mexico Lottery', 'New Mexico Lottery'),
  NY: two(ME, 'New York Lottery', 'New York Lottery'),
  OH: two(ME, 'Ohio Lottery', 'Ohio Lottery'),
  // OK: the lottery's page could not be re-read today and we hold its evening draw only: one-draw wording, agency name from the page title.
  OK: one('Oklahoma Lottery', 'Oklahoma Lottery'),
  ON: two(ME, 'OLG'),
  PA: two(DE_, 'Pennsylvania Lottery', 'Pennsylvania Lottery', { name: 'The Daily Number', until: 2015 }),
  QC: one('Loto-Québec'),
  SC: two(ME, 'South Carolina Education Lottery', 'South Carolina Lottery'),
  TX: { draws: ['Morning', 'Day', 'Evening', 'Night'], lotteryName: 'Texas Lottery', stateLottery: 'Texas Lottery' },
  VA: two(DN, 'Virginia Lottery', 'Virginia Lottery'),
  WA: one("Washington's Lottery", 'Washington Lottery', { name: 'Daily Game', until: 2020 }),
  WI: two(ME, 'Wisconsin Lottery', 'Wisconsin Lottery'),
  WV: one('West Virginia Lottery', 'West Virginia Lottery'),
};
/**
 * SECOND SOURCE (Ledger 2026-12-15 7:06 PM): draw names from a results listing supplied by the operator; lottery site not read.
 * Used only for the seven streams below. Agency name and former names stay blank for them. Where the lottery's own site was
 * read (NAMING), the lottery's names win. Draw times: site/drawTimes.ts.
 */
export const LISTED_DRAWS: Record<string, string[]> = {
  AZ: ['Midday', 'Evening'], IL: ['Midday', 'Evening'], KS: ['Midday', 'Evening'], MO: ['Midday', 'Evening'],
  NC: ['Daytime', 'Evening'], TN: ['Morning', 'Midday', 'Evening'], 'W.Canada': [],
  MD: ['Midday', 'Evening'],   // MD-PAGE-01 (ruling D3): agency not named; draw names Midday and Evening
};
/** Could not be read on the lottery's own site on 2026-12-15 (403, 404 or a blocked fetch). Draw names come from LISTED_DRAWS; the agency is not named. */
export const NAMING_NOT_CONFIRMED = ['AZ', 'IL', 'KS', 'MO', 'NC', 'TN', 'W.Canada'] as const;

const RAW: Stream[] = [
  s('AR', 'Arkansas', 'Cash 3'), s('AZ', 'Arizona', 'Pick 3'), s('CA', 'California', 'Daily 3'),
  s('CO', 'Colorado', 'Pick 3'), s('CT', 'Connecticut', 'Play3'), s('DC', 'District of Columbia', 'DC 3'),
  s('DE', 'Delaware', 'Play 3'), s('FL', 'Florida', 'Pick 3'), s('GA', 'Georgia', 'Cash 3'),
  s('IA', 'Iowa', 'Pick 3'), s('ID', 'Idaho', 'Pick 3'), s('IL', 'Illinois', 'Pick 3'),
  s('IN', 'Indiana', 'Daily 3'), s('KS', 'Kansas', 'Pick 3'), s('KY', 'Kentucky', 'Pick 3'),
  s('LA', 'Louisiana', 'Pick 3', eve),
  s('ME,NH,VT', 'Tri-State', 'Pick 3', both, { covers: ['Maine', 'New Hampshire', 'Vermont'] }),
  s('MI', 'Michigan', 'Daily 3'), s('MN', 'Minnesota', 'Pick 3', eve), s('MO', 'Missouri', 'Pick 3'),
  s('MS', 'Mississippi', 'Cash 3'), s('NC', 'North Carolina', 'Pick 3'), s('NE', 'Nebraska', 'Pick 3', eve),
  s('NJ', 'New Jersey', 'Pick-3'), s('NM', 'New Mexico', 'Pick 3 Plus'), s('NY', 'New York', 'Numbers'),
  s('OH', 'Ohio', 'Pick 3'), s('OK', 'Oklahoma', 'Pick 3', eve), s('ON', 'Ontario', 'PICK-3'),
  s('PA', 'Pennsylvania', 'PICK 3'), s('QC', 'Quebec', 'Quotidienne 3', eve), s('SC', 'South Carolina', 'Pick 3'),
  s('TN', 'Tennessee', 'Cash 3'), s('TX', 'Texas', 'Pick 3'), s('VA', 'Virginia', 'Pick 3'),
  s('W.Canada', 'Western Canada', 'Pick 3', eve, { covers: ['Alberta', 'Saskatchewan', 'Manitoba'] }),
  s('WA', 'Washington', 'Pick 3', eve), s('WI', 'Wisconsin', 'Pick 3'), s('WV', 'West Virginia', 'Daily 3', eve),
];
export const STREAMS: Stream[] = RAW.map(x => ({ ...x, abbr: x.covers ? undefined : x.code, naming: NAMING[x.code] }));

/** The lottery's own name for the draw in this part of the day; "Daily draw" where it holds one unnamed draw a day; ours ("Midday" / "Evening") where it holds several or its names could not be read. */
export const drawName = (st: Stream, session: 'midday' | 'evening'): string => {
  const listed = LISTED_DRAWS[st.code];
  if (st.naming?.label?.[session]) return st.naming.label[session]!;
  if (!st.naming && listed?.length === 2 && st.sessions.length === 2) return listed[session === 'midday' ? 0 : 1];
  const oneDraw = st.sessions.length === 1 && (st.naming ? st.naming.draws.length === 0 : listed?.length === 0);
  return oneDraw ? 'Daily draw' : session === 'midday' ? 'Midday' : 'Evening';
};
/** Every draw name the stream has, from the lottery's site or, for the seven, the supplied listing. */
export const allDraws = (st: Stream): string[] => st.naming?.draws ?? LISTED_DRAWS[st.code] ?? [];
/** The draw names a page's title and description use: two for a two-draw game, none for one draw or for three and more. */
export const titleDraws = (st: Stream): string[] => {
  if (st.sessions.length !== 2) return [];
  if (st.naming) return st.naming.label?.midday && st.naming.label.evening ? [st.naming.label.midday, st.naming.label.evening] : [];
  return LISTED_DRAWS[st.code]?.length === 2 ? LISTED_DRAWS[st.code] : [];
};

/**
 * SEO-2 A: the states and provinces that share a border with each stream's own, among the streams we follow. Geography only.
 * A test holds it two-way. The state page links the first five that are open.
 */
export const NEIGHBORS: Record<string, string[]> = {
  AR: ['TN', 'MS', 'LA', 'TX', 'MO', 'OK'], AZ: ['CA', 'NM'], CA: ['AZ'], CO: ['NM', 'KS', 'NE', 'OK'], CT: ['NY'], DC: ['MD', 'VA'], DE: ['MD', 'PA', 'NJ'],
  FL: ['GA'], GA: ['FL', 'SC', 'NC', 'TN'], IA: ['IL', 'MN', 'WI', 'MO', 'NE'], ID: ['WA', 'W.Canada'], IL: ['IN', 'WI', 'KY', 'MO', 'IA'], IN: ['OH', 'MI', 'KY', 'IL'],
  KS: ['MO', 'OK', 'CO', 'NE'], KY: ['TN', 'OH', 'VA', 'IN', 'WV', 'IL', 'MO'], LA: ['TX', 'MS', 'AR'], 'ME,NH,VT': ['NY', 'QC'], MI: ['OH', 'IN', 'WI', 'ON'],
  MN: ['WI', 'IA', 'ON', 'W.Canada'], MO: ['IL', 'TN', 'KY', 'AR', 'KS', 'IA', 'OK', 'NE'], MS: ['TN', 'LA', 'AR'], NC: ['SC', 'VA', 'GA', 'TN'], NE: ['IA', 'MO', 'KS', 'CO'],
  NJ: ['NY', 'PA', 'DE'], NM: ['TX', 'AZ', 'CO', 'OK'], NY: ['NJ', 'PA', 'CT', 'ME,NH,VT', 'ON', 'QC'], OH: ['PA', 'KY', 'MI', 'IN', 'WV'], OK: ['TX', 'AR', 'MO', 'KS', 'CO', 'NM'],
  ON: ['QC', 'NY', 'MI', 'MN', 'W.Canada'], PA: ['NJ', 'NY', 'OH', 'MD', 'DE', 'WV'], QC: ['ON', 'NY', 'ME,NH,VT'], SC: ['NC', 'GA'], TN: ['GA', 'KY', 'NC', 'VA', 'MS', 'AR', 'MO'],
  TX: ['LA', 'OK', 'AR', 'NM'], VA: ['NC', 'DC', 'MD', 'TN', 'KY', 'WV'], 'W.Canada': ['ON', 'WA', 'ID', 'MN'], WA: ['ID', 'W.Canada'], WI: ['IL', 'MN', 'MI', 'IA'],
  WV: ['VA', 'OH', 'PA', 'KY', 'MD'], MD: ['DC', 'VA', 'PA', 'DE', 'WV'],
};
export const streamByCode = (code: string) => STREAMS.find(x => x.code === code);
/** Display name for a matched jurisdiction on the record ("Tri-State (Maine, New Hampshire, Vermont)"). */
export function streamLabel(code: string): string {
  const st = streamByCode(code);
  if (!st) return code;
  return st.covers ? `${st.name} (${st.covers.join(', ')})` : st.name;
}

/**
 * MD-PAGE-01 (Ledger 2026-12-15 7:39 PM, D): states that have a PAGE and nothing else. Maryland draws do not enter the
 * engine's inputs, hit detection, the record or any count, and "42 states and provinces" does not change. These are
 * deliberately NOT in STREAMS: every list, count and member screen built from STREAMS stays at 39.
 */
export const PAGE_ONLY: Stream[] = [{ code: 'MD', slug: 'maryland', name: 'Maryland', game: 'Pick 3', sessions: ['midday', 'evening'], abbr: 'MD', pageOnly: true }];
/** The ruled line, near the board on a page-only state's page. */
export const PAGE_ONLY_LINE = "HitMaster's six numbers are the same for every state. {State} draws are not yet graded on our record.";
