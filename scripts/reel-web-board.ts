/**
 * The board reels on the web app itself (operator, 2026-12-16: the daily reels match the web app, so people see what they get).
 * `npx tsx scripts/render-allday-body.ts … --surface=web` films the BUILT member web app, served from this machine, and answers
 * its member_* calls from the day's live rows with the same rules as the server (lib/phoneMemberRows.ts). Nothing is drawn here:
 * a change of the web app is a change of the reel.
 *
 * Reads only, with the public key. No sign-in, no account, no call to the member functions.
 * REEL_WEB_DIR names a finished build; without it one is made in dist-reel-web/ and kept until the app's source changes.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import type { BrowserContext, Page } from 'playwright';
import { addDays } from '../lib/memberClock';
import { boardTimes, historyFrom, matchesFrom, openBoards, shownDraw, type DrawRow, type LateBoard, type TrackRow } from '../lib/phoneMemberRows';

const SOURCE = 'app components constants hooks lib site assets/member metro.config.js package.json bun.lock';
/** The web app, built from the source as it stands (uncommitted changes included). */
export function webBuildDir(): string {
  const given = process.env.REEL_WEB_DIR;
  if (given) { if (!fs.existsSync(path.join(given, 'index.html'))) throw new Error(`ABORT: REEL_WEB_DIR ${given} holds no build.`); return path.resolve(given); }
  const dir = path.resolve('dist-reel-web'), note = path.join(dir, '.source');
  const opts = { encoding: 'utf8' as const, maxBuffer: 1 << 28 };
  const now = createHash('sha256').update(execSync(`git ls-files -s ${SOURCE}`, opts)).update(execSync(`git diff -- ${SOURCE}`, opts)).digest('hex');
  if (fs.existsSync(note) && fs.readFileSync(note, 'utf8') === now) return dir;
  console.log('web app source changed since the last reel build: building it (about two minutes)…');
  execSync(`bash scripts/build-member-web.sh "${dir}"`, { stdio: ['ignore', 'ignore', 'inherit'] });
  fs.writeFileSync(note, now);
  return dir;
}

const TYPES: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json' };
export async function serveWeb(dir: string): Promise<{ base: string; close: () => void }> {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent((req.url ?? '/').split('?')[0]); let f = path.join(dir, p);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = fs.existsSync(path.join(dir, p + '.html')) ? path.join(dir, p + '.html') : path.join(dir, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  return { base: `http://localhost:${(server.address() as { port: number }).port}`, close: () => server.close() };
}

async function rows<T>(table: string, query: string): Promise<T[]> {
  const env = fs.readFileSync(path.resolve('.env'), 'utf8');
  const url = env.match(/EXPO_PUBLIC_SUPABASE_URL=(\S+)/)?.[1], key = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)?.[1];
  if (!url || !key) throw new Error('ABORT: no Supabase address or public key in .env.');
  const out: T[] = [];
  for (let at = 0; ; at += 1000) {
    const res = await fetch(`${url}/rest/v1/${table}?${query}&order=id.asc&limit=1000&offset=${at}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`ABORT: reading ${table} was refused (${res.status}).`);   // stop: no other key is tried
    const page = await res.json() as T[]; out.push(...page);
    if (page.length < 1000) return out;
  }
}

async function lateBoards(from: string, to: string): Promise<LateBoard[] | undefined> {
  const env = fs.readFileSync(path.resolve('.env'), 'utf8');
  const url = env.match(/EXPO_PUBLIC_SUPABASE_URL=(\S+)/)?.[1], key = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)?.[1] ?? '';
  const res = await fetch(`${url}/rest/v1/rpc/board_after_draw?p_from=${from}&p_to=${to}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (res.status === 404) return undefined;   // not on the server yet
  if (!res.ok) throw new Error(`ABORT: reading board_after_draw was refused (${res.status}).`);
  return res.json() as Promise<LateBoard[]>;
}

/** The day's rows, as they stood at `now`: a result entered later is not known yet, so it is not on the film. */
export async function loadDay(date: string, now: number): Promise<{ tracks: TrackRow[]; draws: DrawRow[]; late?: LateBoard[] }> {
  const from = addDays(date, -30);
  const [tracks, draws, late] = await Promise.all([
    rows<TrackRow>('adaptive_tracking', `select=slate_date,scope,rank,posted_order,combo_set,created_at,energy_score,signal_box,signal_pburst,signal_co,signal_burst&posted_order=not.is.null&slate_date=gte.${from}&slate_date=lte.${date}`),
    rows<DrawRow>('histories', `select=date_et,jurisdiction,game,session,result_digits,comboset_sorted,created_at&jurisdiction=not.is.null&date_et=gte.${from}&date_et=lte.${date}`),
    lateBoards(from, date),
  ]);
  return { late, tracks, draws: draws.filter(d => shownDraw(d) && Date.parse(d.created_at) <= now) };
}

const key3 = (d: string) => d.split('').sort().join('');
/**
 * What the server would say to a Pro member at `now` (supabase member_* functions). Pure: tested.
 * `masked` (the Free and public cuts) leaves out the newest drawn order of a number: it spells the number in a sentence.
 */
export function answer(fn: string, body: Record<string, string | null>, day: { tracks: TrackRow[]; draws: DrawRow[]; late?: LateBoard[] }, date: string, now: number, masked = false): unknown {
  const within = <T,>(list: T[], at: (x: T) => string) => list.filter(x => at(x) >= String(body.p_from) && at(x) <= String(body.p_to));
  switch (fn) {
    case 'member_access': return { pro: true, history_from: historyFrom(true, date), results_from: historyFrom(true, date), signal_checks_left: null, today_et: date, boards_today: { allday: 'written', midday: 'written', evening: 'written' } };
    case 'member_boards': return openBoards(within(day.tracks, t => t.slate_date), true, now);
    case 'member_matches': return matchesFrom(within(day.tracks, t => t.slate_date), day.draws, true, now, day.late);
    case 'member_results': return within(day.draws, d => d.date_et).filter(d => body.p_stream == null || d.jurisdiction === body.p_stream);
    case 'member_board_times': return boardTimes(day.tracks, day.draws, day.late);
    case 'member_signal_check': {
      const n = String(body.p_digits), from = addDays(date, -29);
      const drawn = day.draws.filter(d => d.date_et >= from && key3(d.result_digits) === key3(n))
        .sort((a, b) => b.date_et.localeCompare(a.date_et) || b.session.localeCompare(a.session) || String(a.jurisdiction).localeCompare(String(b.jurisdiction)));
      const d = drawn[0];
      return { allowed: true, left: null, drawn_30: drawn.length, latest: d && !masked ? { date: d.date_et, stream: d.jurisdiction, session: d.session, digits: d.result_digits } : null, long: null };
    }
    case 'pro_entitlements': return [{ source: 'reel', starts_at: `${date}T00:00:00Z`, expires_at: null, status: 'active' }];
    case 'profiles': return [{ home_stream: null }];
    default: return [];
  }
}

/** Set a context up as a signed-in Pro member of the local build, before any page opens. Nothing but this machine is reached. */
export async function asMember(ctx: BrowserContext, day: { tracks: TrackRow[]; draws: DrawRow[] }, date: string, now: number, masked = false): Promise<void> {
  await ctx.addInitScript((a: { now: number }) => {
    try {
      localStorage.setItem('hm:theme-mode', 'dark');
      localStorage.setItem('hm:member-session', JSON.stringify({ access_token: 'reel', refresh_token: 'reel', expires_at: Math.floor(a.now / 1000) + 86400, user_id: '00000000-0000-4000-8000-000000000001', email: 'reel@example.com' }));
    } catch { /* storage refused: the page shows sign-in and the board check below stops the run */ }
  }, { now });
  await ctx.route(u => u.hostname !== 'localhost', async r => {
    const u = new URL(r.request().url());
    if (!u.hostname.endsWith('supabase.co')) return r.abort();
    let body = {}; try { body = JSON.parse(r.request().postData() ?? '{}'); } catch { /* no body */ }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer(u.pathname.split('/').pop() ?? '', body, day, date, now, masked)) });
  });
}

export const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
/** Centre of each of the six tiles, read from its place ("1st" … "6th"). */
export async function webTileCenters(page: Page): Promise<[number, number][]> {
  const found = await page.evaluate((places: string[]) => places.map(p => {
    const chip = Array.from(document.querySelectorAll('*')).find(e => !e.children.length && (e.textContent ?? '').trim() === p);
    let el = chip?.parentElement ?? null;
    while (el && el.getBoundingClientRect().height < 110) el = el.parentElement;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight ? [r.left + r.width / 2, r.top + r.height / 2] : null;
  }), PLACES);
  if (found.some(f => !f)) throw new Error(`ABORT: the web app's grid shows ${found.filter(Boolean).length} of 6 tiles on the screen.`);
  return found as [number, number][];
}

/**
 * The one phrase of these screens a reel may not carry (BRAND-04: no "exact" on film): "{n} in exact order" reads "{n} straight",
 * as on the phone app's sheet. On film only. Install before the masks, so the public cut's own wording follows from it.
 */
export async function filmWords(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const fix = n => { const t = n.textContent || ''; if (/ in exact order/.test(t)) n.textContent = t.replace(/ in exact order/g, ' straight'); };
    const walk = root => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) fix(w.currentNode); };
    walk(document.body);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') fix(m.target); for (const n of Array.from(m.addedNodes)) n.nodeType === 3 ? fix(n) : n.nodeType === 1 && walk(n); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  })()`);
}
