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
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RELEASE, SITE, type Scope } from './config';

export interface BoardRow { slate_date: string; scope: Scope; rank: number; posted_order: string; /** When the board was set (the stored slate's creation time). Absent until the view carries it. */ board_set_at?: string | null }
export interface MatchRow { slate_date: string; scope: Scope; rank: number; posted_order: string; jurisdiction: string; session: 'midday' | 'evening'; match_type: 'straight' | 'box' }
export interface DayRow { slate_date: string; scope: Scope; midday_rows: number; evening_rows: number; graded_final: boolean }
export interface ResultRow { jurisdiction: string; game: string; date_et: string; session: 'midday' | 'evening'; result_digits: string; comboset_sorted: string; /** verified against a second source */ checked: boolean; /** order within one stream, date and session; stable, NOT the order the draws were held */ draw_no: number }
export interface StreamRow { jurisdiction: string; checked_through: string | null; last_import_at: string | null }
export interface CutoffRow { stream: string; name: string | null; cutoff_et: string; no_sunday: boolean }
export interface SiteData {
  boards: BoardRow[]; matches: MatchRow[]; days: DayRow[]; results: ResultRow[];
  config: Record<string, string>;
  /** Bet cutoffs (public.draw_cutoffs). Used only to judge the stamp; never printed. Absent until the table is applied. */
  cutoffs?: CutoffRow[];
  /** One row per stream (site_public_streams). */
  streams?: StreamRow[];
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

/** The instant a board is released — the mirror of public.site_board_released(). */
export function releaseInstant(slateDate: string, scope: Scope): Date {
  const r = RELEASE[scope];
  if (!r) return new Date(8.64e15); // an unknown scope is never released
  const [y, m, d] = slateDate.split('-').map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d + r.dayOffset, r.hour, r.minute);
  // Two passes settle the offset across a DST change.
  let t = wallAsUtc - etOffsetMinutes(new Date(wallAsUtc)) * 60000;
  t = wallAsUtc - etOffsetMinutes(new Date(t)) * 60000;
  return new Date(t);
}
export const isReleased = (slateDate: string, scope: Scope, now: Date) => now.getTime() >= releaseInstant(slateDate, scope).getTime();

export function etDate(now: Date): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}
export function etClock(now: Date): string {
  return now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
}

const cleanCfg = (v: unknown) => String(v ?? '').replace(/^"|"$/g, '').trim();

function fromFixtures(now: Date, file: string): SiteData {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Omit<SiteData, 'source'>;
  const boards = raw.boards.filter(b => b.slate_date >= SITE.historyStart && isReleased(b.slate_date, b.scope, now));
  const matches = raw.matches.filter(m => isReleased(m.slate_date, m.scope, now));
  const keys = new Set(boards.map(b => `${b.slate_date}|${b.scope}`));
  const days = raw.days.filter(d => keys.has(`${d.slate_date}|${d.scope}`));
  return { boards, matches, days, results: raw.results ?? [], streams: raw.streams ?? [], cutoffs: raw.cutoffs, config: raw.config, source: 'fixtures' };
}

function fromDatabase(url: string): SiteData {
  const sql = `select json_build_object(
    'boards',  (select coalesce(json_agg(t), '[]') from (select * from site_public_boards where slate_date >= current_date - 45 order by slate_date, scope, rank) t),
    'matches', (select coalesce(json_agg(t), '[]') from (select * from site_public_matches where slate_date >= current_date - 45) t),
    'days',    (select coalesce(json_agg(t), '[]') from (select * from site_public_days where slate_date >= current_date - 45) t),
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
  return { boards: j.boards, matches: j.matches, days: j.days, results: j.results, streams: j.streams, cutoffs: j.cutoffs, config, source: 'live' };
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
