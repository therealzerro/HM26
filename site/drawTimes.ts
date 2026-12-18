/**
 * SEO order part 3 (Ledger 2026-12-15 8:06 PM, section 2) — draw times, as each lottery writes them.
 *
 * Every entry was read ONCE, on READ_ON, on the lottery's OWN page (`source`). No build reads a lottery site; a re-read
 * happens only on Ledger's order. `at` is the lottery's own writing of the time. `zone` is set only where the lottery
 * writes one; `about` only where it calls the time approximate; `days` only where it states them. Nothing is added.
 * A stream that is not here shows no time: see NO_TIME for why.
 *
 * `min` (minutes after midnight) and `clock` are never printed. They let the app pick which draw comes next.
 */
import { clock12, typedRefusal, type TypedTimes } from '../constants/typedTimes';
import type { Stream } from './streams';

export const READ_ON = '2026-12-15';
export interface DrawTime {
  name: string; at: string; min: number; days?: string;
  /** Weekdays with no such draw (0 = Sunday), as the lottery states. */
  off?: number[];
  /** Dates (MM-DD) with no such draw, as the lottery states. */
  offDates?: string[];
  /** A weekday on which the lottery states another time. */
  except?: { day: number; at: string; min: number };
}
export interface DrawTimes {
  source: string; about?: string; zone?: string; clock: string; draws: DrawTime[];
  /** Draw names this stream holds whose time is not shown. While there is one, "next" cannot be known and is not said. */
  untimed?: string[];
}
const t = (name: string, at: string, min: number, days?: string, more: Partial<DrawTime> = {}): DrawTime => ({ name, at, min, days, ...more });
const hm = (h: number, m: number) => h * 60 + m;
const NO_SUN = { off: [0] };
const ET = 'America/New_York', CT = 'America/Chicago', MT = 'America/Denver', PT = 'America/Los_Angeles';

export const DRAW_TIMES: Record<string, DrawTimes> = {
  AR: { source: 'myarkansaslottery.com/games/cash-3', about: 'about', clock: CT, draws: [t('Midday', '12:59 p.m.', hm(12, 59), 'Monday to Saturday', NO_SUN), t('Evening', '6:59 p.m.', hm(18, 59), 'daily')] },
  DC: { source: 'dclottery.com/games/dc-3', clock: ET, draws: [t('Day', '1:50 p.m.', hm(13, 50), 'seven days a week'), t('Evening', '7:50 p.m.', hm(19, 50), 'seven days a week'), t('Night', '11:30 p.m.', hm(23, 30), 'seven days a week')] },
  DE: { source: 'delottery.com/Drawing-Games/Play-3', clock: ET, draws: [t('Day', '1:58 p.m.', hm(13, 58), 'daily'), t('Night', '7:57 p.m.', hm(19, 57), 'daily')] },
  FL: { source: 'floridalottery.com/games/draw-games/pick-3', zone: 'ET', clock: ET, draws: [t('Midday', '1:30 p.m.', hm(13, 30)), t('Evening', '9:45 p.m.', hm(21, 45))] },
  GA: { source: 'galottery.com/en-us/games/draw-games/cash-three.html', zone: 'ET', clock: ET, draws: [t('Midday', '12:29 p.m.', hm(12, 29), 'every day'), t('Evening', '6:59 p.m.', hm(18, 59), 'every day'), t('Night', '11:34 p.m.', hm(23, 34), 'every day')] },
  ID: { source: 'idaholottery.com/games/draw-times-stations', zone: 'MT', clock: 'America/Boise', draws: [t('Day', '1:59 p.m.', hm(13, 59), 'every day'), t('Night', '7:59 p.m.', hm(19, 59), 'every day')] },
  // Midday: the page states two different times, so none is shown (ruled).
  IN: { source: 'hoosierlottery.com/games/draw/daily-3/', about: 'around', zone: 'ET', clock: 'America/Indiana/Indianapolis', draws: [t('Evening', '11:00 PM', hm(23, 0), 'daily')], untimed: ['Midday'] },
  KY: { source: 'kylottery.com, Pick 3 rules', about: 'about', zone: 'ET', clock: ET, draws: [t('Midday', '1:20 p.m.', hm(13, 20), 'Monday through Sunday'), t('Evening', '10:55 p.m.', hm(22, 55), 'Monday through Sunday')] },
  // Evening: the Maine and Vermont pages differ, so none is shown (ruled).
  'ME,NH,VT': { source: 'mainelottery.com/games/pickThreeDailyNumbers.shtml', zone: 'ET', clock: ET, draws: [t('Day', '1:10 PM', hm(13, 10), 'daily')], untimed: ['Evening'] },
  MI: { source: 'michiganlottery.com/playing-the-lottery', clock: 'America/Detroit', draws: [t('Midday', '12:59 PM', hm(12, 59), 'daily'), t('Evening', '7:29 PM', hm(19, 29), 'daily')] },
  MN: { source: 'mnlottery.com/games/lotto/pick-3/', clock: CT, draws: [t('Daily draw', '6:17 p.m.', hm(18, 17), 'every day')] },
  MS: { source: 'mslottery.com/games/cash-3/', clock: CT, draws: [t('Midday', '2:30 p.m.', hm(14, 30), 'daily'), t('Evening', '9:30 p.m.', hm(21, 30), 'daily')] },
  NJ: { source: 'njlottery.com/en-us/playertools/watchdrawings.html', about: 'about', clock: ET, draws: [t('Midday', '12:59 pm', hm(12, 59), 'every day'), t('Evening', '10:57 pm', hm(22, 57), 'every day')] },
  NM: { source: 'nmlottery.com/games/pick-3-plus/', about: 'about', zone: 'Mountain Time', clock: MT, draws: [t('Day', '1:00 pm', hm(13, 0), '7 days a week'), t('Evening', '9:30 pm', hm(21, 30), '7 days a week')] },
  OH: { source: 'ohiolottery.com/winning-numbers/drawings/draw-games-schedule', clock: ET, draws: [t('Midday', '12:29 pm', hm(12, 29)), t('Evening', '7:29 pm', hm(19, 29), undefined, { except: { day: 6, at: 'between 7:30 p.m. and 8:00 p.m.', min: hm(19, 30) } })] },
  PA: { source: 'palottery.pa.gov/Draw-Games/PICK-3.aspx', clock: ET, draws: [t('Day', '1:35PM', hm(13, 35), 'every day'), t('Evening', '6:59PM', hm(18, 59), 'every day')] },
  SC: { source: 'sceducationlottery.com/Games/HowToPlay', zone: 'Eastern Standard Time', clock: ET, draws: [t('Midday', '12:59 p.m.', hm(12, 59), 'daily except Sundays and Christmas Day', { off: [0], offDates: ['12-25'] }), t('Evening', '6:59 p.m.', hm(18, 59), 'daily')] },
  TX: { source: 'texaslottery.com/export/sites/lottery/Games/Pick_3/index.html', zone: 'CT', clock: CT, draws: [t('Morning', '10:00 a.m.', hm(10, 0), 'Monday to Saturday', NO_SUN), t('Day', '12:27 p.m.', hm(12, 27), 'Monday to Saturday', NO_SUN), t('Evening', '6:00 p.m.', hm(18, 0), 'Monday to Saturday', NO_SUN), t('Night', '10:12 p.m.', hm(22, 12), 'Monday to Saturday', NO_SUN)] },
  VA: { source: 'valottery.com/data/draw-games/pick3', zone: 'ET', clock: ET, draws: [t('Day', '1:59 p.m.', hm(13, 59), 'daily'), t('Night', '11 p.m.', hm(23, 0), 'daily')] },
  WA: { source: 'walottery.com/JackpotGames/Pick3.aspx', zone: 'Pacific Time', clock: PT, draws: [t('Daily draw', '8 p.m.', hm(20, 0), 'every night')] },
  WI: { source: 'wilottery.com/games/pick-3', clock: CT, draws: [t('Midday', '1:30 p.m.', hm(13, 30), 'seven days a week'), t('Evening', '9:00 p.m.', hm(21, 0), 'seven days a week')] },
};
/** The 18 streams with no time, and the reason. */
export const NO_TIME: Record<string, string> = {
  CO: "the lottery's terms forbid automated reading", CT: "the lottery's terms forbid automated reading", IA: "the lottery's terms forbid automated reading", ON: "the lottery's terms forbid automated reading",
  WV: 'the page came back empty on the read', LA: 'the page gives a broadcast time, not a draw time',
  CA: 'the lottery states no draw time', NE: 'the lottery states no draw time', QC: 'the lottery states no draw time',
  NY: 'the page could not be read', OK: 'not re-read', AZ: 'lottery site not read', IL: 'lottery site not read', KS: 'lottery site not read', MO: 'lottery site not read', NC: 'lottery site not read', TN: 'lottery site not read', 'W.Canada': 'lottery site not read',
};

/**
 * Times TYPED BY THE OPERATOR (Ledger 12/18 12:45 AM), not read from the lottery's own page: he read them from a search summary and
 * will confirm them against each lottery's page. They are shown in a state's draw schedule ONLY, marked as entered by hand with the
 * date. Nothing else reads them: not "next draw", not the Played log, not the on-time rule, not How to play. A state gets into
 * DRAW_TIMES only by a read of the lottery's own page.
 * Held as a note, not shown (cutoffs are on no page): North Carolina ticket sales stop 2:45 p.m. (daytime) and 11:00 p.m. (evening).
 */
export const HAND_TIMES: TypedTimes[] = [
  { stream: 'NC', zone: 'ET', typed_on: '2026-12-18', draws: [{ name: 'Daytime', at: '15:00', days: 'daily' }, { name: 'Evening', at: '23:22', days: 'daily' }] },
  { stream: 'TN', zone: 'CT', typed_on: '2026-12-18', draws: [{ name: 'Morning', at: '09:28', days: 'Monday to Saturday' }, { name: 'Midday', at: '12:28', days: 'Monday to Saturday' }, { name: 'Evening', at: '18:28', days: 'daily' }] },
  { stream: 'NY', zone: 'ET', typed_on: '2026-12-18', draws: [{ name: 'Midday', at: '14:30', days: 'daily' }, { name: 'Evening', at: '22:30', days: 'daily' }] },
];
/**
 * DRAW-TIMES-1: he types them in the console now (Results, Draw times). The build reads that table and gives it here: it then REPLACES the
 * list above, so a state he takes away is gone. The list above is used only when the table could not be read. A row that breaks a rule is dropped.
 */
let typed: Record<string, TypedTimes> = {};
export function setTypedTimes(rows: TypedTimes[] | undefined): void {
  typed = Object.fromEntries((rows ?? HAND_TIMES).filter(r => r.draws.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.typed_on) && typedRefusal(r) === null).map(r => [r.stream, r]));
}
setTypedTimes(undefined);
export const byHand = (code: string): boolean => !DRAW_TIMES[code] && !!typed[code];
/** The day he typed this state's times. */
export const handOn = (code: string): string => typed[code]?.typed_on ?? '';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const written = (x: DrawTimes, at: string, exact = false) => `${x.about && !exact ? `${x.about} ` : ''}${at}${x.zone ? ` ${x.zone}` : ''}`;

/**
 * SEO-2 A: the schedule as rows, for the state page's table. The time is the lottery's own writing, in the state's own time.
 * A draw the stream holds with no time on file is a row with `time: null`. Empty when the stream has no entry at all.
 */
export interface ScheduleRow { name: string; time: string | null; days: string }
export function scheduleRows(code: string): ScheduleRow[] {
  const x = DRAW_TIMES[code];
  if (!x) return (typed[code]?.draws ?? []).map(d => ({ name: d.name, time: `${clock12(d.at)} ${typed[code].zone}`, days: d.days }));
  return [
    ...x.draws.map(d => ({ name: d.name, time: written(x, d.at), days: `${d.days ?? ''}${d.except ? `${d.days ? '; ' : ''}${WEEKDAYS[d.except.day]}: ${d.except.at}` : ''}` })),
    ...(x.untimed ?? []).map(name => ({ name, time: null, days: '' })),
  ].sort((a, b) => (a.time === null ? 1 : 0) - (b.time === null ? 1 : 0));
}
/** Where the times were read, as a plain host name (never a link), and the day. */
export const scheduleSource = (code: string): string => (DRAW_TIMES[code]?.source ?? '').split(/[/,]/)[0];

/** The state page's answer: one sentence a draw. Empty when no time is shown for the stream. */
export function timeAnswer(code: string): string {
  const x = DRAW_TIMES[code];
  if (!x) return '';
  const single = x.draws.length === 1 && x.draws[0].name === 'Daily draw';
  return x.draws.map(d => `${single ? '' : `${d.name}: `}${written(x, d.at).replace(/^./, c => (single ? c.toUpperCase() : c))}${d.days ? `, ${d.days}` : ''}${d.except ? `; ${WEEKDAYS[d.except.day]}, ${d.except.at}` : ''}.`.replace(/\.\.$/, '.')).join(' ');
}

/**
 * Ledger 12/16 11:02 PM A2: the time one part of the day ('midday' | 'evening') is drawn on a date, as the lottery writes it,
 * only where it is plain which draw that is: one draw, or two (first = midday, second = evening). Null for three or more draws
 * in a day, an untimed draw, no time on file, or a day the draw is not held.
 */
export function partTime(code: string, session: 'midday' | 'evening', dateISO: string): string | null {
  const x = DRAW_TIMES[code];
  if (!x || x.untimed?.length || x.draws.length > 2) return null;
  const sorted = [...x.draws].sort((a, b) => a.min - b.min);
  const d = sorted.length === 1 ? sorted[0] : sorted[session === 'midday' ? 0 : 1];
  const day = new Date(dateISO + 'T12:00:00Z').getUTCDay(), md = dateISO.slice(5);
  if (!d || d.off?.includes(day) || d.offDates?.includes(md)) return null;
  const e = d.except?.day === day ? d.except : d;
  return written(x, e.at, e !== d);
}

/** Weekday, date and minute where the draw is held. */
function localNow(clock: string, now: Date): { day: number; date: string; min: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: clock, weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map(q => [q.type, q.value]));
  return { day: WEEKDAYS.indexOf(p.weekday), date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
/**
 * The draw that comes next, for the app's state page: its name and the time as the lottery writes it. `when` is the weekday
 * when it is not today. Null where no time is shown, or where one of the stream's draws has no time (then "next" is not known).
 */
/**
 * CTA-2 item 6: the first and last draw of one day, in minutes after midnight Eastern. null = not known for sure (no time on file,
 * a draw without a time, or no draw that day), and the page then keeps its standing words.
 */
export function drawSpanET(code: string, now: Date): { first: number; last: number } | null {
  const x = DRAW_TIMES[code];
  if (!x || x.untimed?.length) return null;
  const here = localNow(x.clock, now), et = localNow('America/New_York', now);
  const ahead = (Date.parse(et.date + 'T00:00:00Z') - Date.parse(here.date + 'T00:00:00Z')) / 60_000 + et.min - here.min;
  const mins = x.draws.filter(d => !d.off?.includes(here.day) && !d.offDates?.includes(here.date.slice(5))).map(d => (d.except?.day === here.day ? d.except.min : d.min) + ahead);
  return mins.length ? { first: Math.min(...mins), last: Math.max(...mins) } : null;
}
export function nextDraw(s: Pick<Stream, 'code'>, now: Date): { name: string; at: string; when: string | null } | null {
  const x = DRAW_TIMES[s.code];
  if (!x || x.untimed?.length) return null;
  const here = localNow(x.clock, now);
  for (let ahead = 0; ahead < 7; ahead++) {
    const day = (here.day + ahead) % 7, md = new Date(Date.parse(here.date + 'T12:00:00Z') + ahead * 86_400_000).toISOString().slice(5, 10);
    for (const d of x.draws) {
      if (d.off?.includes(day) || d.offDates?.includes(md)) continue;
      const e = d.except?.day === day ? d.except : d;
      if (ahead === 0 && e.min <= here.min) continue;
      return { name: d.name, at: written(x, e.at, e !== d), when: ahead ? WEEKDAYS[day] : null };
    }
  }
  return null;
}
