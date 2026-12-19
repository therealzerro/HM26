/**
 * REEL-OPEN-1 (Ledger 12/18 7:29, 7:31 and 8:25 AM ET): what a reel opens on, and the one line that asks.
 *
 *   0.0 s   the payoff, nothing before it: the six-number board, the day's best match, or the 30-day strip. No presenter clip, title
 *           card, brand stinger or fade first. The brand is on the board's date stamp and on the closing card.
 *   2.5 s   the ask, one small line, until the web app beat and the last card (REEL-WEB-02, unchanged).
 *   sound   the narration track starts at 0.0 s at full level. The picture is held long enough that no word is lost.
 *
 * Switch: REEL_OPEN_V2, on unless the environment says REEL_OPEN_V2=0; then every assembler builds exactly as before.
 * The plates are drawn here; the assemblers lay them with openLayers(). Every string is linted at its room's tier, fail closed.
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PRO_BY_MINUTES } from '../constants/openTimes';
import { MEMBER_APP_HOST, SEARCH_SITE_HOST } from '../constants/searchSite';
import { lintCaption } from '../lib/social/brandLint';
import { jurisdictionNameUpper } from '../lib/jurisdictionNames';
import type { BestMatch } from './reel-provenance';

export const REEL_OPEN_V2 = process.env.REEL_OPEN_V2 !== '0';
/** The match tile and the filled strip stay this long before the reel's own footage starts. */
export const OPEN_BEAT = 2.0;
export const ASK_FROM = 2.5;

export type Tier = 1 | 2 | 4;
export const OPEN_WORDS = {
  six: "Today's six.",
  before: 'Posted before the draw.',
  askFree: `Free at ${SEARCH_SITE_HOST}`,
  askPro: `Your Pro is on in the app: ${MEMBER_APP_HOST}`,
  signIn: ['Sign in with the email on your Facebook subscription.', 'Pro turns on by itself.'],
} as const;
export const isProKind = (kind: string): boolean => /_pro$/.test(kind);
export const askFor = (kind: string): string => (isProKind(kind) ? OPEN_WORDS.askPro : OPEN_WORDS.askFree);

/**
 * May the board carry "Posted before the draw."? Only if it was stored by the time Pro opens on its own day, which is before every cutoff
 * (the floor lib/memberMatch.ts postedClock uses). Later or unknown = no: the line is then "Today's six." alone.
 */
export function storedEarly(storedISO: string | null | undefined, dateISO: string): boolean {
  const ms = Date.parse(storedISO ?? '');
  if (!Number.isFinite(ms)) return false;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return day < dateISO || (day === dateISO && +p.hour * 60 + +p.minute <= PRO_BY_MINUTES);
}
export async function boardStoredEarly(scope: string, dateISO: string): Promise<boolean> {
  try {
    const env = readFileSync(resolve('.env'), 'utf8');
    const url = env.match(/EXPO_PUBLIC_SUPABASE_URL=(\S+)/)?.[1], key = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(\S+)/)?.[1];
    if (!url || !key) return false;
    const r = await fetch(`${url}/rest/v1/slate_snapshots?scope=eq.${scope}&mode=eq.balanced&slate_date=eq.${dateISO}&deleted_at=is.null&select=updated_at_et`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    const rows = r.ok ? ((await r.json()) as { updated_at_et: string | null }[]) : [];
    return rows.length > 0 && rows.every(x => storedEarly(x.updated_at_et, dateISO));
  } catch { return false; }
}

/** The words of the match tile. The public cut names no number, state or session. Pure: tested. */
export function tileWords(best: BestMatch, dateISO: string, isPublic: boolean): { digits: string[]; badge: string; where: string; drew: string } {
  const d = new Date(`${dateISO}T12:00:00Z`);
  const day = d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
  if (isPublic) return { digits: ['•', '•', '•'], badge: best.straight ? 'EXACT ORDER MATCH' : 'ANY ORDER MATCH', where: 'CHECKED AGAINST THE DRAW RESULTS', drew: day };
  if (!best.number || !best.drawn || !best.state || !best.session) throw new Error('ABORT(open): the body does not say where its first match landed.');
  return { digits: best.number.split(''), badge: best.straight ? 'STRAIGHT MATCH' : 'BOX MATCH', where: `${jurisdictionNameUpper(best.state)} ${best.session.toUpperCase()}`, drew: `DREW ${best.drawn} · ${day}` };
}

export interface Layer { path: string; from: number; to: number; fade?: number }
/** The plates as ffmpeg inputs and a graph, the shape webLine() returns. Pure: tested. */
export function openLayers(layers: readonly Layer[], first: number, video: string, total: number): { inputs: string; graph: string; out: string } | null {
  if (!layers.length) return null;
  let graph = '', last = video;
  layers.forEach((l, i) => {
    const f = l.fade ? `,fade=t=in:st=${l.from}:d=${l.fade}:alpha=1` : '';
    graph += `[${first + i}:v]format=rgba${f}[op${i}];[${last}][op${i}]overlay=0:0:enable='between(t,${l.from},${l.to})',format=yuv420p[ov${i}];`;
    last = `ov${i}`;
  });
  return { inputs: layers.map(l => `-loop 1 -framerate 60 -t ${total} -i "${l.path}" `).join(''), graph, out: last };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function lint(words: readonly string[], tier: Tier): void {
  for (const w of words) {
    const bad = lintCaption(w, tier, { webApp: true }).violations.filter(v => v.blocking);
    if (bad.length) throw new Error(`ABORT(open): "${w}" fails the tier-${tier} lint: ${bad.map(v => `${v.term} (${v.rule})`).join(', ')}`);
  }
}

async function draw(file: string, body: string, opaque = false): Promise<string> {
  const dir = resolve('node_modules/@expo-google-fonts/jetbrains-mono');
  const bold = `${dir}/700Bold/JetBrainsMono_700Bold.ttf`;
  if (!existsSync(bold)) throw new Error('ABORT(open): JetBrains Mono is missing.');
  const tmp = join(tmpdir(), `reel-open-${process.pid}.html`);
  writeFileSync(tmp, `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:JBM;src:url('file://${bold}');font-weight:700}
    *{margin:0;padding:0;box-sizing:border-box} body{width:1080px;height:1920px;overflow:hidden;background:${opaque ? 'radial-gradient(circle at 50% 42%,#1c1708 0,#050811 62%)' : 'transparent'};font-family:JBM;font-weight:700;color:#fff;text-align:center}
    .p{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap}
    .plate{background:rgba(8,10,22,.9);border-radius:16px}</style></head><body>${body}</body></html>`);
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.goto(`file://${tmp}`); await p.evaluate(() => document.fonts.ready);
    const ok = await p.evaluate(() => document.fonts.check('700 30px JBM') && Array.from(document.querySelectorAll('.p')).every(e => { const r = e.getBoundingClientRect(); return r.left >= 24 && r.right <= 1056 && r.bottom <= 1880; }));
    await p.screenshot({ path: file, omitBackground: !opaque });
    if (!ok) throw new Error(`ABORT(open): ${file} lost its font or runs off the frame.`);
  } finally { await browser.close(); rmSync(tmp, { force: true }); }
  return file;
}

/** The line over the board. */
export const drawBoardLine = (file: string, early: boolean, tier: Tier): Promise<string> => {
  lint(early ? [OPEN_WORDS.six, OPEN_WORDS.before] : [OPEN_WORDS.six], tier);
  return draw(file, `<div class="p plate" style="top:1212px;padding:20px 44px 24px;border:2px solid #ffffff55"><div style="font-size:68px">${OPEN_WORDS.six}</div>${early ? `<div style="font-size:46px;margin-top:6px">${OPEN_WORDS.before}</div>` : ''}</div>`);
};
/** The ask, with its top edge at `top`; `right` = against the right edge (a results row is empty there). */
export const drawAsk = (file: string, kind: string, top: number, tier: Tier, right = false): Promise<string> => {
  const words = askFor(kind); lint([words], tier);
  return draw(file, `<div class="p plate" style="top:${top}px;${right ? 'left:auto;right:30px;transform:none;' : ''}height:58px;line-height:54px;padding:0 24px;border:2px solid #2BFFD0;font-size:34px">${esc(words)}</div>`);
};
/** Under the headline of the Pro closing card. */
export const drawSignIn = (file: string): Promise<string> => {
  lint(OPEN_WORDS.signIn, 4);
  return draw(file, OPEN_WORDS.signIn.map((l, i) => `<div class="p" style="top:${1436 + i * 46}px;font-size:30px;text-shadow:0 0 14px #000,0 0 6px #000">${l}</div>`).join(''));
};
/** The day's best match, full frame. */
export const drawTile = (file: string, best: BestMatch, dateISO: string, isPublic: boolean): Promise<string> => {
  const w = tileWords(best, dateISO, isPublic), c = best.straight ? '#FBBF24' : '#34C759';
  lint([w.badge, w.where], isPublic ? 1 : 2);
  const size = w.where.length <= 18 ? 76 : w.where.length <= 26 ? 56 : 40;
  return draw(file, `<div class="p" style="top:500px;display:flex;gap:26px">${w.digits.map(d => `<div style="width:250px;height:310px;line-height:300px;border-radius:40px;background:${c};color:#0b0d1a;font-size:230px;box-shadow:0 0 90px ${c}55">${d}</div>`).join('')}</div>
    <div class="p" style="top:880px;padding:18px 40px;border-radius:18px;border:5px solid ${c};color:${c};font-size:64px">${w.badge}</div>
    <div class="p" style="top:1060px;font-size:${isPublic ? 46 : size}px">${esc(w.where)}</div>
    <div class="p" style="top:1180px;font-size:46px;color:#c9c4dd">${esc(w.drew)}</div>`, true);
};
