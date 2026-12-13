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
  game: string;
  sessions: ('midday' | 'evening')[];
}

const both: Stream['sessions'] = ['midday', 'evening'];
const eve: Stream['sessions'] = ['evening'];
const s = (code: string, name: string, game: string, sessions = both, extra: Partial<Stream> = {}): Stream =>
  ({ code, name, game, sessions, slug: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), ...extra });

export const STREAMS: Stream[] = [
  s('AR', 'Arkansas', 'Cash 3'), s('AZ', 'Arizona', 'Pick 3'), s('CA', 'California', 'Daily 3'),
  s('CO', 'Colorado', 'Pick 3'), s('CT', 'Connecticut', 'Play 3'), s('DC', 'District of Columbia', 'DC-3'),
  s('DE', 'Delaware', 'Play 3'), s('FL', 'Florida', 'Pick 3'), s('GA', 'Georgia', 'Cash 3'),
  s('IA', 'Iowa', 'Pick 3'), s('ID', 'Idaho', 'Pick 3'), s('IL', 'Illinois', 'Pick 3'),
  s('IN', 'Indiana', 'Daily 3'), s('KS', 'Kansas', 'Pick 3'), s('KY', 'Kentucky', 'Pick 3'),
  s('LA', 'Louisiana', 'Pick 3', eve),
  s('ME,NH,VT', 'Tri-State', 'Pick 3', both, { covers: ['Maine', 'New Hampshire', 'Vermont'] }),
  s('MI', 'Michigan', 'Daily 3'), s('MN', 'Minnesota', 'Pick 3', eve), s('MO', 'Missouri', 'Pick 3'),
  s('MS', 'Mississippi', 'Cash 3'), s('NC', 'North Carolina', 'Pick 3'), s('NE', 'Nebraska', 'Pick 3', eve),
  s('NJ', 'New Jersey', 'Pick 3'), s('NM', 'New Mexico', 'Pick 3'), s('NY', 'New York', 'Numbers'),
  s('OH', 'Ohio', 'Pick 3'), s('OK', 'Oklahoma', 'Pick 3', eve), s('ON', 'Ontario', 'Pick 3'),
  s('PA', 'Pennsylvania', 'Pick 3'), s('QC', 'Quebec', 'Quotidienne 3', eve), s('SC', 'South Carolina', 'Pick 3'),
  s('TN', 'Tennessee', 'Cash 3'), s('TX', 'Texas', 'Pick 3'), s('VA', 'Virginia', 'Pick 3'),
  s('W.Canada', 'Western Canada', 'Pick 3', eve, { covers: ['Alberta', 'Saskatchewan', 'Manitoba'] }),
  s('WA', 'Washington', 'Pick 3', eve), s('WI', 'Wisconsin', 'Pick 3'), s('WV', 'West Virginia', 'Daily 3', eve),
];

export const streamByCode = (code: string) => STREAMS.find(x => x.code === code);
/** Display name for a matched jurisdiction on the record ("Tri-State (Maine, New Hampshire, Vermont)"). */
export function streamLabel(code: string): string {
  const st = streamByCode(code);
  if (!st) return code;
  return st.covers ? `${st.name} (${st.covers.join(', ')})` : st.name;
}
