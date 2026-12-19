/**
 * The site's data. One read, at build time, of the five site_public_* views
 * (supabase/migrations/2026_12_13_mkt107_site_public_views.sql) through the
 * `site_build` login — the only thing that login can see. No service key, no
 * anon key, nothing in built files or logs (D5d).
 *
 * SITE_DB_URL set  → live read via psql (present on the GitHub runner).
 * otherwise        → site/fixtures/sample.json, passed through the SAME release
 *                    clock the views apply, so a local build and the E2 test
 *                    behave like production.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE, type Scope } from './config';
import { opensAt } from '../constants/openTimes';

export interface BoardRow { slate_date: string; scope: Scope; rank: number; posted_order: string; /** When the board was set (the stored slate's creation time). Absent until the view carries it. */ board_set_at?: string | null; /** Set after every draw it covers (the database's board_after_draw). Shown and marked, labelled, in no verified total. */ after_draw?: boolean; /** ENERGY, the value the reels print under a number (MKT-111). Absent until the view carries it. */ energy?: number | null }
export interface MatchRow { slate_date: string; scope: Scope; rank: number; posted_order: string; jurisdiction: string; session: 'midday' | 'evening'; match_type: 'straight' | 'box'; /** the board came after this draw: labelled, in no verified total */ after_draw?: boolean }
export interface DayRow { slate_date: string; scope: Scope; midday_rows: number; evening_rows: number; graded_final: boolean }
export interface ResultRow { jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string; comboset_sorted: string; /** verified against a second source */ checked: boolean; /** order within one stream, date and session; stable, NOT the order the draws were held */ draw_no: number; /** when the row was stored; absent until the view carries it */ stored_at?: string | null }
/** BEST-BOARD-1: yesterday's boards not open to Free yet, as site_public_covered_finds gives them: how and where a number matched. There is no digit in it. `tile` null = the board had no match. */
export interface CoveredFind { slate_date: string; scope: Scope; late: boolean; tile: number | null; match_type: 'straight' | 'box' | null; jurisdiction: string | null; session: 'midday' | 'evening' | null }
export interface StreamRow { jurisdiction: string; checked_through: string | null; last_import_at: string | null }
export interface CutoffRow { stream: string; name: string | null; cutoff_et: string; no_sunday: boolean }
export interface SiteData {
  boards: BoardRow[]; matches: MatchRow[]; days: DayRow[]; results: ResultRow[];
  config: Record<string, string>;
  /** Bet cutoffs (public.draw_cutoffs). Used only to judge the stamp; never printed. Absent until the table is applied. */
  cutoffs?: CutoffRow[];
  /** MD-PAGE-01: results of a page-only state (site_public_page_only_results). Never merged into `results`. Absent until the table is applied. */
  pageOnly?: ResultRow[];
  /** One row per stream (site_public_streams). */
  streams?: StreamRow[];
  /** JOIN-PROOF-1: every All-Day board since the history start, with its matches and grading, for the record pages only. Absent = the rows above serve. */
  history?: Pick<SiteData, 'boards' | 'matches' | 'days'>;
  /** Absent = the view is not there (or could not be read): the cards then show the All-Day board and claim nothing about the others. */
  covered?: CoveredFind[];
  source: 'live' | 'fixtures' | 'none';
}

/** Offset of America/New_York from UTC, in minutes, at a given instant. */
function etOffsetMinutes(at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The instant a board opens to Free: the one clock file. public.site_board_released() holds the same table. */
export function releaseInstant(slateDate: string, scope: Scope): Date {
  return new Date(opensAt('free', slateDate, scope));
}
export const isReleased = (slateDate: string, scope: Scope, now: Date) => now.getTime() >= releaseInstant(slateDate, scope).getTime();

export function etDate(now: Date): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}
export function etClock(now: Date): string {
  return now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
}

const cleanCfg = (v: unknown) => String(v ?? '').replace(/^"|"$/g, '').trim();

/** The instant of an Eastern wall-clock time on a date. */
function etInstant(date: string, hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const guess = Date.parse(`${date}T12:00:00Z`);
  return Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m) - etOffsetMinutes(new Date(guess)) * 60000;
}
const MIDDAY_BEFORE = '16:00'; // a cutoff earlier than this belongs to the midday part of the day

/**
 * The bet cutoff a match row is judged against (Ledger 2026-12-14, B1/B6): the
 * cutoff of that stream and part of the day. A stored result does not say
 * which draw of a multi-draw session it was, so the LATEST cutoff is used.
 * null = no cutoff on file for it.
 */
export function cutoffFor(cutoffs: CutoffRow[], stream: string, session: 'midday' | 'evening'): string | null {
  const mine = cutoffs.filter(c => c.stream === stream && ((c.cutoff_et.slice(0, 5) < MIDDAY_BEFORE) === (session === 'midday'))).map(c => c.cutoff_et.slice(0, 5)).sort();
  return mine.length ? mine[mine.length - 1] : null;
}

/**
 * LATE BOARDS (Ledger 2026-12-16, 10:35 AM). Every graded board and match is shown and counts. after_draw says the board came after
 * that draw's bet cutoff (cutoffFor, the 2026-12-14 test); it is never printed. It only keeps such a board out of the places that
 * say what stood before a draw (site/render.ts onTime).
 * The database decides (public.board_before_draw, by the columns after_draw). Only where they are absent (the sample file, a
 * database without them yet) is the same test run here.
 * A match with no cutoff on file for its stream is not shown.
 */
export function applyLateRule<T extends Pick<SiteData, 'boards' | 'matches' | 'days' | 'cutoffs'>>(d: T): T {
  const cuts = d.cutoffs ?? [];
  const setAt = new Map<string, number>();
  for (const b of d.boards) {
    if (!b.board_set_at) continue;
    const k = `${b.slate_date}|${b.scope}`, t = Date.parse(b.board_set_at);
    if (!setAt.has(k) || t < setAt.get(k)!) setAt.set(k, t);
  }
  const after = new Map([...setAt].map(([k, t]) => {
    const [date, scope] = k.split('|');
    const sunday = new Date(date + 'T12:00:00Z').getUTCDay() === 0, day = cuts.filter(c => !(sunday && c.no_sunday));
    const closes = [...new Set(day.map(c => c.stream))].flatMap(s => (['midday', 'evening'] as const).filter(x => scope === 'allday' || scope === x).map(x => cutoffFor(day, s, x))).filter((c): c is string => !!c);
    return [k, t >= etInstant(date, '24:00') || (closes.length > 0 && closes.every(c => t >= etInstant(date, c)))];
  }));
  const boards = d.boards.map(b => ({ ...b, after_draw: b.after_draw ?? after.get(`${b.slate_date}|${b.scope}`) ?? false }));
  const matches = d.matches.flatMap(m => {
    const c = cutoffFor(cuts, m.jurisdiction, m.session), k = `${m.slate_date}|${m.scope}`, t = setAt.get(k);
    if (cuts.length && !c) return [];
    return [{ ...m, after_draw: m.after_draw ?? (after.get(k) || (!!c && t !== undefined && t >= etInstant(m.slate_date, c))) }];
  });
  return { ...d, boards, matches };
}

/**
 * THE HARD GATE (MKT-111, Ledger 2026-12-15). Until a board's day is fully graded, only the number
 * posted 1st leaves this file: rows 2 to 6 of that board, and any match they made, are dropped HERE,
 * before a single page is drawn. No page, script or published file can then carry them, because the
 * build never holds them. A member's device gets them from the site-board function, never from a page.
 * ONE EXCEPTION (operator, 2026-12-16 evening, over this gate): a number that has made a STRAIGHT match on a graded draw, from a
 * board set before that draw, opens at once with its straight matches. The board's other numbers, and any-order matches, stay
 * out until the day is graded.
 */
export const struckKey = (r: { slate_date: string; scope: Scope; rank: number | null }) => `${r.slate_date}|${r.scope}|${r.rank}`;
export function struckRows(matches: readonly Pick<MatchRow, 'slate_date' | 'scope' | 'rank' | 'match_type' | 'after_draw'>[]): Set<string> {
  return new Set(matches.filter(m => m.match_type === 'straight' && !m.after_draw && m.rank != null).map(struckKey));
}
export function hardGate<T extends Pick<SiteData, 'boards' | 'matches' | 'days'>>(d: T): T {
  const graded = new Set(d.days.filter(x => x.graded_final).map(x => `${x.slate_date}|${x.scope}`));
  const struck = struckRows(d.matches);
  const whole = (r: { slate_date: string; scope: Scope; rank: number }) => r.rank === 1 || graded.has(`${r.slate_date}|${r.scope}`);
  return { ...d, boards: d.boards.filter(b => whole(b) || struck.has(struckKey(b))), matches: d.matches.filter(m => whole(m) || (m.match_type === 'straight' && !m.after_draw && struck.has(struckKey(m)))) };
}

function fromFixtures(now: Date, file: string): SiteData {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Omit<SiteData, 'source'>;
  const boards = raw.boards.filter(b => b.slate_date >= SITE.historyStart && isReleased(b.slate_date, b.scope, now));
  const matches = raw.matches.filter(m => isReleased(m.slate_date, m.scope, now));
  const keys = new Set(boards.map(b => `${b.slate_date}|${b.scope}`));
  const days = raw.days.filter(d => keys.has(`${d.slate_date}|${d.scope}`));
  // What the view gives for the same rows: yesterday's unreleased boards, with no digit.
  const y = etDate(new Date(Date.parse(etDate(now) + 'T12:00:00Z') - 86_400_000)), covered = (['midday', 'evening'] as const).flatMap((scope): CoveredFind[] => {
    const six = raw.boards.filter(b => b.slate_date === y && b.scope === scope); if (six.length !== 6 || isReleased(y, scope, now)) return [];
    const ms = raw.matches.filter(m => m.slate_date === y && m.scope === scope), at = [...new Set(ms.map(m => m.rank))], late = six.some(b => !!b.after_draw);
    return ms.length ? ms.map(m => ({ slate_date: y, scope, late, tile: at.indexOf(m.rank) + 1, match_type: m.match_type, jurisdiction: m.jurisdiction, session: m.session })) : [{ slate_date: y, scope, late, tile: null, match_type: null, jurisdiction: null, session: null }];
  });
  return hardGate(applyLateRule({ boards, matches, days, results: raw.results ?? [], pageOnly: raw.pageOnly ?? [], streams: raw.streams ?? [], cutoffs: raw.cutoffs, config: raw.config, covered, source: 'fixtures' as const,
    ...(raw.history ? { history: hardGate(applyLateRule({ ...raw.history, cutoffs: raw.cutoffs })) } : {}) }));   // the live shape, for a test that gives it
}

function fromDatabase(url: string): SiteData {
  const sql = `select json_build_object(
    'boards',  (select coalesce(json_agg(t), '[]') from (select * from site_public_boards where slate_date >= current_date - 45 order by slate_date, scope, rank) t),
    'matches', (select coalesce(json_agg(t), '[]') from (select * from site_public_matches where slate_date >= current_date - 45) t),
    'days',    (select coalesce(json_agg(t), '[]') from (select * from site_public_days where slate_date >= current_date - 45) t),
    'h_boards',  (select coalesce(json_agg(t), '[]') from (select * from site_public_boards where scope = 'allday' order by slate_date, rank) t),
    'h_matches', (select coalesce(json_agg(t), '[]') from (select * from site_public_matches where scope = 'allday') t),
    'h_days',    (select coalesce(json_agg(t), '[]') from (select * from site_public_days where scope = 'allday') t),
    'results', (select coalesce(json_agg(t), '[]') from (select * from site_public_results order by jurisdiction, date_et, session, draw_no) t),
    'streams', (select coalesce(json_agg(t), '[]') from site_public_streams t),
    'cutoffs', (select coalesce(json_agg(t), '[]') from (select stream, name, cutoff_et, no_sunday from draw_cutoffs) t),
    'config',  (select coalesce(json_object_agg(key, value), '{}') from site_public_config))`;
  // The URL goes in the environment, never on the command line or in a log.
  const out = execFileSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    env: { ...process.env, PGDATABASE: undefined, DATABASE_URL: undefined, PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'site-build', PGSERVICEFILE: '/dev/null', ...pgEnv(url) } as NodeJS.ProcessEnv,
    maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  }).toString();
  const j = JSON.parse(out);
  const config: Record<string, string> = {};
  for (const [k, v] of Object.entries(j.config ?? {})) config[k] = cleanCfg(v);
  // MD-PAGE-01: a page-only state's rows, read on their own so a database without the table still builds (the page is then not built).
  let pageOnly: ResultRow[] = [];
  try {
    pageOnly = JSON.parse(execFileSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', "select coalesce(json_agg(t), '[]') from (select jurisdiction, game, date_et, session, result_digits, comboset_sorted, checked, draw_no from site_public_page_only_results order by date_et, session, draw_no) t"], {
      env: { ...process.env, PGDATABASE: undefined, DATABASE_URL: undefined, PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'site-build', PGSERVICEFILE: '/dev/null', ...pgEnv(url) } as NodeJS.ProcessEnv,
      maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    }).toString()) as ResultRow[];
  } catch { pageOnly = []; }
  // BEST-BOARD-1: read on its own too, so the site still builds before the view exists.
  let covered: CoveredFind[] | undefined;
  try {
    covered = JSON.parse(execFileSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', "select coalesce(json_agg(t), '[]') from (select slate_date, scope, late, tile, match_type, jurisdiction, session from site_public_covered_finds order by scope, tile) t"], {
      env: { ...process.env, PGDATABASE: undefined, DATABASE_URL: undefined, PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'site-build', PGSERVICEFILE: '/dev/null', ...pgEnv(url) } as NodeJS.ProcessEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).toString()) as CoveredFind[];
  } catch { covered = undefined; }
  const h = hardGate(applyLateRule({ boards: j.h_boards as BoardRow[], matches: j.h_matches as MatchRow[], days: j.h_days as DayRow[], cutoffs: j.cutoffs as CutoffRow[] }));   // the same two rules as every other row
  return hardGate(applyLateRule({ boards: j.boards, matches: j.matches, days: j.days, history: { boards: h.boards, matches: h.matches, days: h.days }, results: j.results, pageOnly, streams: j.streams, cutoffs: j.cutoffs, config, covered, source: 'live' as const }));
}

/**
 * The morning Pro Brief for /pro/ (MKT-108): the one row of
 * site_public_pro_brief, which the database returns only after all three of
 * that day's boards are released. No SITE_DB_URL, no row, no view yet, or any
 * error → undefined, and the block is simply left out. Never throws.
 */
export function readProBriefFromDatabase(dir: string): { date: string; file: string } | undefined {
  const url = process.env.SITE_DB_URL;
  if (!url) return undefined;
  try {
    const out = execFileSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', "select json_build_object('date', board_date, 'png', png_base64) from site_public_pro_brief"], {
      env: { ...process.env, PGDATABASE: undefined, DATABASE_URL: undefined, PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'site-build', PGSERVICEFILE: '/dev/null', ...pgEnv(url) } as NodeJS.ProcessEnv,
      maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    }).toString().trim();
    if (!out) return undefined;
    const j = JSON.parse(out) as { date: string; png: string };
    const buf = Buffer.from(j.png.replace(/\s/g, ''), 'base64');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(j.date) || buf.length < 1000 || buf.readUInt32BE(0) !== 0x89504e47) return undefined; // not a PNG
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `pro-brief-${j.date}.png`);
    writeFileSync(file, buf);
    return { date: j.date, file };
  } catch { return undefined; }
}

/**
 * PRO-WEEK-1: the launch offer's window, read once at build time (public.pro_week_window(), granted to the site's
 * read-only login). Open = the first door offers the Pro week. No SITE_DB_URL, no function yet, or any error → closed. Never throws.
 */
function askDatabase(url: string, sql: string): string {
  return execFileSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    env: { ...process.env, PGDATABASE: undefined, DATABASE_URL: undefined, PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'site-build', PGSERVICEFILE: '/dev/null', ...pgEnv(url) } as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).toString().trim();
}
/** PRO7-1: the 7-day offer's switch. No address, no function yet, or any error = off. Never throws. */
export function readPro7FromDatabase(): boolean {
  const url = process.env.SITE_DB_URL;
  if (!url) return false;
  try { return askDatabase(url, 'select public.pro7_open()') === 't'; } catch { return false; }
}
export function readProWeekFromDatabase(): { open: boolean; ends_at: string | null } {
  const url = process.env.SITE_DB_URL;
  if (!url) return { open: false, ends_at: null };
  try {
    const out = askDatabase(url, 'select public.pro_week_window()');
    const j = out ? JSON.parse(out) as { open?: boolean; ends_at?: string | null } : null;
    return { open: j?.open === true, ends_at: j?.ends_at ?? null };
  } catch { return { open: false, ends_at: null }; }
}

function pgEnv(url: string): Record<string, string> {
  const u = new URL(url);
  return {
    PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.replace(/^\//, '') || 'postgres', PGSSLMODE: 'require',
  };
}

/**
 * `empty` builds the pages with no board, match or result rows at all (source
 * 'none'). It is what a build does before the site_public_* views exist: the
 * pages and their copy go up, no number does. Sample rows are never uploaded.
 */
export function loadData(now: Date, opts: { fixtures?: string; empty?: boolean } = {}): SiteData {
  if (opts.empty) return { boards: [], matches: [], days: [], results: [], config: {}, source: 'none' };
  const url = process.env.SITE_DB_URL;
  if (url && !opts.fixtures) return fromDatabase(url);
  return fromFixtures(now, opts.fixtures ?? join(__dirname, 'fixtures', 'sample.json'));
}
