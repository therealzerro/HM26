/**
 * JOIN-PROOF-1 (Ledger 12/18 7:25 PM, amended 7:40 PM ET): the public record's parts.
 *   - one day = a six-signal slate, in the colours of the app's own Track Record (lib/theme/palettes.ts, dark; matchLook);
 *   - which card is lit, and its place, come from the one rule Home's graded card uses (lib/homeGraded.ts);
 *   - a state page draws its days as the compact row the app uses (lib/recordRows.ts);
 *   - /proof.json: the newest graded day, for the join page.
 * Only fully graded days ever reach this file's output. No count of matches is worked out here, in any form.
 */
import { gradedCard, type GradedCard, type GradedTile } from '../lib/homeGraded';
import { BOARD_ORDER, bestOfBoards, coveredTiles } from '../lib/bestBoard';
import type { Scope } from './config';
import { openParts } from './openBoard';
import { GRADED_COPY as G } from '../constants/homeGradedCopy';
import { RECORD_COPY as R, SCORED_CSS } from '../constants/recordCopy';
import { matchLook } from '../lib/memberMatch';
import { ROW, recordItems, recordRow, rowDate, type RecordRow } from '../lib/recordRows';
import { ZK30_STAMP_CSS } from '../constants/zk30Copy';
import type { BoardRow, MatchRow, SiteData } from './data';

const DARK = { bg: '#0a0613', card: '#140c26', line: 'rgba(255,255,255,.14)', text: '#fff', dim: '#A59BC0', gold: '#ffd93d', success: '#34c759', blue: '#22a3ff' } as const;
const GOLD = matchLook('straight', { gold: DARK.gold, success: DARK.success }), GREEN = matchLook('box', { gold: DARK.gold, success: DARK.success });
const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th'] as const;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const nextDay = (d: string, n = 1) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export interface RecordDay { date: string; /** null = no whole board was posted that day */ rows: BoardRow[] | null; matches: MatchRow[] }
/** Every day from the first graded All-Day board to the last, newest first. `before` = today: a day is listed only once it is over and graded. */
export function recordDays(d: SiteData, before: string): RecordDay[] {
  const h = d.history ?? d, all = (x: { scope: string; slate_date: string }) => x.scope === 'allday' && x.slate_date < before;
  const final = new Set(h.days.filter(x => all(x) && x.graded_final).map(x => x.slate_date));
  const rows = new Map<string, BoardRow[]>(), ms = new Map<string, MatchRow[]>();
  for (const b of h.boards) if (all(b)) rows.set(b.slate_date, [...(rows.get(b.slate_date) ?? []), b]);
  for (const m of h.matches) if (all(m)) ms.set(m.slate_date, [...(ms.get(m.slate_date) ?? []), m]);
  const good = [...final].filter(x => rows.get(x)?.length === 6).sort(), out: RecordDay[] = [];
  for (let x = good[0]; x && x <= good[good.length - 1]; x = nextDay(x)) {
    if (good.includes(x)) out.push({ date: x, rows: rows.get(x)!.sort((a, b) => a.rank - b.rank), matches: ms.get(x) ?? [] });
    else if (!rows.has(x)) out.push({ date: x, rows: null, matches: [] });   // a board that is posted and not fully graded is left out, never called "no board"
  }
  return out.reverse();
}
/** Home's own card for the day. `code` = state mode: only that stream's draws can light a number. `scope`: BEST-BOARD-1's cards only; the record is the All-Day board. */
export function cardOf(x: RecordDay, today: string, code?: string, scope: Scope = 'allday'): GradedCard | null {
  if (!x.rows) return null;
  return gradedCard(x.date, today, {
    boards: x.rows.map(r => ({ slate_date: x.date, scope, rank: r.rank, posted_order: r.posted_order, energy_score: r.energy == null ? null : Math.round(r.energy) })) as never,
    matches: x.matches.filter(m => !code || m.jurisdiction === code) as never,
    results: [{ date_et: x.date, session: 'midday' }, { date_et: x.date, session: 'evening' }],   // the day is final: both parts are in
  }, null, scope);
}
export interface PublicBest { date: string; scope: Scope; /** not open to Free yet: no digit is in `tiles` */ covered: boolean; /** all three boards were weighed */ three: boolean; early: boolean; tiles: GradedTile[]; spot: string | null; rows: BoardRow[] | null }
/**
 * BEST-BOARD-1 item 3: the last graded day's best board, for the site's home card and /proof.json. The rule is lib/bestBoard.ts. A board that
 * has not opened to Free reaches the build only as `covered` rows (site_public_covered_finds: no digit). One that is neither here nor there is
 * not known, so nothing is said to be best: null, and the cards show the All-Day board as before.
 */
export function publicBest(d: SiteData, today: string, early: (r: BoardRow[]) => boolean): PublicBest | null {
  const date = [...new Set(d.days.filter(x => x.scope === 'allday' && x.graded_final && x.slate_date < today).map(x => x.slate_date))].sort().pop();
  if (!date || !d.covered) return null;
  const got: Partial<Record<Scope, Omit<PublicBest, 'date' | 'scope' | 'three'>>> = {};
  for (const scope of BOARD_ORDER) {
    const rows = d.boards.filter(b => b.slate_date === date && b.scope === scope).sort((a, b) => a.rank - b.rank), hid = d.covered.filter(c => c.slate_date === date && c.scope === scope);
    if (rows.length === 6) {
      const c = cardOf({ date, rows, matches: d.matches.filter(m => m.slate_date === date && m.scope === scope) }, today, undefined, scope);
      if (c) got[scope] = { covered: false, early: early(rows), tiles: c.tiles, spot: c.spot, rows };
    } else if (hid.length) {
      got[scope] = { covered: true, early: !hid[0].late, spot: null, rows: null, tiles: coveredTiles(hid.filter(h => h.tile != null).map(h => ({ slate_date: date, scope, rank: null, posted_order: String(h.tile), jurisdiction: h.jurisdiction!, session: h.session!, result_digits: '', match_type: h.match_type! }))) };
    }
  }
  if (!got.allday) return null;
  const three = BOARD_ORDER.every(s => got[s]), scope = three ? bestOfBoards(got) : 'allday';
  return { date, scope, three, ...got[scope]! };
}
const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
/** One day's slate. A late board is drawn the same and says nothing about the first draw (ONTIME-1). */
export function dayHtml(x: RecordDay, today: string, onTime: boolean, code?: string): string {
  const c = cardOf(x, today, code);
  if (!c) return `<section class="rd"><h3>${fmt(x.date)}</h3><p>${R.noBoard}</p></section>`;
  return `<section class="rd" data-board="allday:${x.date}"><h3>${fmt(x.date)}${onTime ? `<small>${R.onTime}</small>` : ''}</h3><ol>${c.tiles.map((t, i) => `<li${t.type ? ` class="${t.type === 'straight' ? 'x' : 'y'}"` : ''}><i>${PLACE[i]}</i>${t.score == null ? '' : `<u>ZK6 ${t.score}</u>`}${t.type
    ? `<b>${[...t.digits].map(n => `<s>${n}</s>`).join('')}</b><p>${esc(t.place!)}${t.more ? ' and more' : ''}</p>` : `<b>${t.digits}</b><em class="vh">${R.miss}</em>`}</li>`).join('')}</ol><span class="vh">.</span></section>`;   // the stop ends the day for a screen reader, and for the timing lint: one day's words never run into the next
}
/**
 * RECORD-2 Part 4: a state page's days as the one compact row (lib/recordRows.ts): which number is lit, the closed-up days and the words are
 * worked out there; this only writes them as HTML. A tap opens the day's full cards under the row (a native fold: no script).
 */
export function rowsHtml(days: RecordDay[], today: string, early: (r: BoardRow[]) => boolean, s: { code: string; name: string }): string {
  const rows = days.map(x => recordRow(x.date, 'allday', (x.rows ?? []).map(r => ({ rank: r.rank, posted_order: r.posted_order, energy_score: null })) as never, x.matches as never, [s.code]));
  const of = new Map(days.map(x => [x.date, x])), date = (d: string) => { const p = rowDate(d); return `<time datetime="${d}">${p.weekday}<b>${p.day}</b></time>`; };
  const row = (r: RecordRow, full: boolean): string => {
    if (!r.tiles) return `<p class="rn">${date(r.date)}<span>${esc(r.note!)}</span></p>`;
    const line = `${date(r.date)}${r.tiles.map(t => (t.type ? `<b class="${t.type === 'straight' ? 'x' : 'y'}">${t.digits}<i>${esc(t.draw!)}${t.more ? ` +${t.more}` : ''}</i></b>` : `<b>${t.digits}</b>`)).join('')}`;
    const x = of.get(r.date)!;
    return full ? `<details class="rr" data-board="allday:${r.date}"><summary>${line}<span class="vh">.</span></summary>${dayHtml(x, today, early(x.rows!), s.code)}</details>` : `<p class="rn" data-board="allday:${r.date}">${line}<span class="vh">.</span></p>`;
  };
  return recordItems(rows, s.name).map(i => (i.kind === 'day' ? row(i.row, true) : `<details class="rq"><summary>${esc(i.line)}</summary>${i.rows.map(r => row(r, false)).join('')}</details>`)).join('');
}
const tileJson = (t: GradedTile) => [t.digits, t.score, t.type === 'straight' ? 'x' : t.type ? 'y' : '', t.place ? `${t.place}${t.more ? ` +${t.more}` : ''}` : ''];
/**
 * /proof.json for the join page's card: the last graded day's best board (`b` its name, `c` = covered: its tiles carry no digit, `n` = all three
 * boards were weighed); where that is not known, the newest graded All-Day board. The page asks for it when it opens, so the card is never older
 * than the site's last publish. A covered board also says when it opens and how to write it then (site/openBoard.ts); still no digit. `on` = the board is known to have been on time; the page picks the ruled line from it.
 */
export function proofJson(days: RecordDay[], today: string, onTime: (r: BoardRow[]) => boolean, best: PublicBest | null = null): string {
  if (best) return JSON.stringify({ d: best.date, h: G.titleDay.replace('{weekday}', new Date(`${best.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })), on: best.early ? 1 : 0, b: best.scope, n: best.three ? 1 : 0, c: best.covered ? 1 : 0, t: best.tiles.map(tileJson), s: best.spot ?? '', ...(best.covered ? openParts(best.date, best.scope) : {}) }) + '\n';
  const x = days.find(y => y.rows), c = x && cardOf(x, today);
  if (!x || !c) return '{}\n';
  const weekday = new Date(`${x.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return JSON.stringify({ d: x.date, h: G.titleDay.replace('{weekday}', weekday), on: onTime(x.rows!) ? 1 : 0, t: c.tiles.map(tileJson), s: c.spot ?? '' }) + '\n';
}

/** The record's look. Panel, card, text, gold, green and blue are the app's dark tokens; a match is three filled tiles, as on Track Record. */
export const RECORD_CSS = `
.rk{background:${DARK.bg};color:${DARK.text};border-radius:18px;padding:6px 12px 14px;margin:16px 0}
.rd{padding:12px 0;border-top:1px solid ${DARK.line}}.rd:first-child{border-top:0}.rd h3{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:0 0 8px;font-size:16px;line-height:22px}.rd h3 small{font-weight:400;font-size:13px;line-height:18px;color:${DARK.dim};text-align:right}.rd>p{margin:0;color:${DARK.dim};font-size:15px}
.rd ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.rd li{background:${DARK.card};border:1px solid ${DARK.line};border-radius:10px;padding:6px 6px 7px;min-height:88px;display:flex;flex-wrap:wrap;justify-content:space-between;align-content:flex-start;gap:4px 2px}
.rd i,.rd u{font:700 10px/14px "JBM",ui-monospace,Menlo,Consolas,monospace;color:${DARK.dim};text-decoration:none}.rd i{border:1px solid ${DARK.line};border-radius:6px;padding:0 4px}
.rd b{flex:0 0 100%;display:flex;justify-content:center;gap:3px;font:700 22px/32px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.1em;color:${DARK.dim}}
.rd s{text-decoration:none;letter-spacing:0;width:22px;text-align:center;border-radius:6px;color:${GOLD.ink};background:${GOLD.fill}}.rd .y s{background:${GREEN.fill}}
.rd .x{border-color:${GOLD.fill}}.rd .y{border-color:${GREEN.fill}}.rd li p{flex:0 0 100%;margin:0;text-align:center;font-size:12px;line-height:15px;font-weight:700}
.rk~.small{margin-top:12px}.rh h1{margin:4px 0 8px}.rh~p{margin:0 0 12px;font-size:17px;line-height:24px}.rh~.how>p{margin:0 0 10px}.rh{display:flex;align-items:center;justify-content:space-between;gap:24px}.rh .btn{display:none;width:auto;margin:0;flex:none}
.rm{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;margin:0 0 12px}.rm>a,.rm summary{display:flex;align-items:center;justify-content:center;min-height:48px;padding:6px 18px;border:2px solid currentColor;border-radius:99px;font-weight:700;color:var(--paper);text-decoration:none;cursor:pointer;list-style:none}.rm summary::-webkit-details-marker{display:none}.rm details,.night .how{border:0;margin:0;padding:0}.rm summary::before,.rm summary::after,.how summary::before,.how summary::after{display:none!important}.night .rm>a{color:var(--paper)}.night .rm>.on,.rm .on{background:var(--paper);color:var(--ink);border-color:var(--paper)}.rm details[open]{flex:1 1 100%}.rm summary{line-height:22px;text-align:center}.rm details:not([open]) summary{min-width:150px}
.rm nav{columns:2;column-gap:16px;margin:10px 0 0}.rm nav a{display:block;min-height:44px;line-height:21px;padding:11px 0;break-inside:avoid;font-size:16px}
${ZK30_STAMP_CSS}.zkf{background:var(--night);text-align:right;padding:0 16px;height:44px;margin-top:-6px}.night .zk{margin:0 0 6px}
.rr,.rq{border:0;border-top:1px solid ${DARK.line};margin:0;padding:0}.rk>:first-child,.rk>.rd:first-child{border-top:0}.rk summary{list-style:none;cursor:pointer;border-radius:8px}.rk summary::-webkit-details-marker{display:none}.rk summary::before,.rk summary::after{display:none!important}.rk :focus-visible{outline:3px solid ${DARK.gold};outline-offset:1px}
.rr>summary,.rn{display:grid;grid-template-columns:${ROW.date}px repeat(6,minmax(0,1fr));gap:${ROW.gap}px;align-items:center;min-height:${ROW.height}px;margin:0;padding:4px 0}.rn{border-top:1px solid ${DARK.line}}.rn>span:not(.vh){grid-column:2/-1;font-size:14px;color:${DARK.dim}}
.rk time{font-size:12px;line-height:15px;color:${DARK.dim};font-weight:400}.rk time b{display:block;font-size:13px;line-height:17px;color:${DARK.text};white-space:nowrap}
.rr>summary>b,.rn>b{min-height:${ROW.height - 10}px;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:${ROW.radius}px;border:1px solid ${DARK.line};font:700 ${ROW.digits}px/${ROW.digitsLine}px "JBM",ui-monospace,Menlo,Consolas,monospace;color:${DARK.dim};min-width:0}.rk b.x{background:${GOLD.fill};border-color:${GOLD.fill};color:${GOLD.ink}}.rk b.y{background:${GREEN.fill};border-color:${GREEN.fill};color:${GREEN.ink}}
.rr>summary>b i{font:700 ${ROW.draw}px/${ROW.drawLine}px "Atkinson Hyperlegible",system-ui,sans-serif;text-align:center;overflow-wrap:anywhere}.rr .rd{border-top:0;padding:4px 0 12px}.rr .rd h3{font-size:13px;margin:0 0 6px}
.rq>summary{min-height:44px;display:flex;align-items:center;font-size:14px;font-weight:400;color:${DARK.dim}}
.pgs{display:flex;justify-content:space-between;gap:12px;margin:12px 0}.pgs a{display:flex;align-items:center;min-height:48px;font-weight:700}
${SCORED_CSS}
@media(min-width:720px){.rd ol{grid-template-columns:repeat(6,minmax(0,1fr))}.rm nav{columns:4}.rk{padding:10px 20px 20px}}
.night.tn{padding-bottom:10px}
@media(min-width:900px){.rh .btn{display:flex}.rh h1{font-size:44px;line-height:48px}.night.tn{padding:24px 24px 14px}}
`.trim().replace(/\n/g, '');

/**
 * The record's script (in the shared file, run only on a record page): it remembers the state this device chose and sends "Your state"
 * there. Earlier days are pages of their own since RECORD-2 (no days are drawn by script).
 */
export const RECORD_JS = String.raw`(function(){var d=document,r=d.querySelector('[data-rk]'),S='hm_state',my='';if(!r)return;try{my=localStorage.getItem(S)||''}catch(e){}
function keep(v){try{localStorage.setItem(S,v)}catch(e){}}
var here=r.getAttribute('data-rk'),box=d.querySelector('.rm details'),links=box?box.querySelectorAll('nav a'):[],to={};[].forEach.call(links,function(a){to[a.getAttribute('data-s')]=a.getAttribute('href');a.addEventListener('click',function(){keep(a.getAttribute('data-s'))})});
if(here)keep(here);else if(to[my])box.querySelector('summary').addEventListener('click',function(e){e.preventDefault();location.href=to[my]});
})();`;
