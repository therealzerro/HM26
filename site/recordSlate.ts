/**
 * JOIN-PROOF-1 (Ledger 12/18 7:25 PM, amended 7:40 PM ET): the public record's parts.
 *   - one day = a six-signal slate, in the colours of the app's own Track Record (lib/theme/palettes.ts, dark; matchLook);
 *   - which card is lit, and its place, come from the one rule Home's graded card uses (lib/homeGraded.ts);
 *   - /record/days.json: every graded day's six, for the state pages' earlier days; /proof.json: the newest graded day, for the join page.
 * Only fully graded days ever reach this file's output. No count of matches is worked out here, in any form.
 */
import { gradedCard, type GradedCard } from '../lib/homeGraded';
import { GRADED_COPY as G } from '../constants/homeGradedCopy';
import { RECORD_COPY as R, SCORED_CSS } from '../constants/recordCopy';
import { matchLook } from '../lib/memberMatch';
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
/** Home's own card for the day. `code` = state mode: only that stream's draws can light a number. */
export function cardOf(x: RecordDay, today: string, code?: string): GradedCard | null {
  if (!x.rows) return null;
  const scope = 'allday' as const;
  return gradedCard(x.date, today, {
    boards: x.rows.map(r => ({ slate_date: x.date, scope, rank: r.rank, posted_order: r.posted_order, energy_score: r.energy == null ? null : Math.round(r.energy) })) as never,
    matches: x.matches.filter(m => !code || m.jurisdiction === code) as never,
    results: [{ date_et: x.date, session: 'midday' }, { date_et: x.date, session: 'evening' }],   // the day is final: both parts are in
  }, null);
}
const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
/** One day's slate. A late board is drawn the same and says nothing about the first draw (ONTIME-1). */
export function dayHtml(x: RecordDay, today: string, onTime: boolean, code?: string): string {
  const c = cardOf(x, today, code);
  if (!c) return `<section class="rd"><h3>${fmt(x.date)}</h3><p>${R.noBoard}</p></section>`;
  return `<section class="rd" data-board="allday:${x.date}"><h3>${fmt(x.date)}${onTime ? `<small>${R.onTime}</small>` : ''}</h3><ol>${c.tiles.map((t, i) => `<li${t.type ? ` class="${t.type === 'straight' ? 'x' : 'y'}"` : ''}><i>${PLACE[i]}</i>${t.score == null ? '' : `<u>ZK6 ${t.score}</u>`}${t.type
    ? `<b>${[...t.digits].map(n => `<s>${n}</s>`).join('')}</b><p>${esc(t.place!)}${t.more ? ' and more' : ''}</p>` : `<b>${t.digits}</b><em class="vh">${R.miss}</em>`}</li>`).join('')}</ol><span class="vh">.</span></section>`;   // the stop ends the day for a screen reader, and for the timing lint: one day's words never run into the next
}
/** /record/days.json, newest first: [date, the six as one string, their scores, 1 = on time], or [date] for a day with no board. */
export const daysJson = (days: RecordDay[], onTime: (r: BoardRow[]) => boolean): string =>
  JSON.stringify(days.map(x => (x.rows ? [x.date, x.rows.map(r => r.posted_order).join(''), x.rows.map(r => (r.energy == null ? null : Math.min(100, Math.round(r.energy)))), onTime(x.rows) ? 1 : 0] : [x.date]))) + '\n';
/** A state page's own marks on the days it does not draw itself: { date: [[place on the board, "x" | "y", words]] }. */
export function marksOf(days: RecordDay[], today: string, code: string): Record<string, [number, 'x' | 'y', string][]> {
  return Object.fromEntries(days.flatMap(x => {
    const t = (cardOf(x, today, code)?.tiles ?? []).flatMap((p, i): [number, 'x' | 'y', string][] => (p.type ? [[i, p.type === 'straight' ? 'x' : 'y', `${p.place}${p.more ? ' and more' : ''}`]] : []));
    return t.length ? [[x.date, t]] : [];
  }));
}
/**
 * /proof.json for the join page's card: the newest graded All-Day board. The page asks for it when it opens, so the card is never older
 * than the site's last publish. `on` = the board is known to have been on time; the page picks the ruled line from it.
 */
export function proofJson(days: RecordDay[], today: string, onTime: (r: BoardRow[]) => boolean): string {
  const x = days.find(y => y.rows), c = x && cardOf(x, today);
  if (!x || !c) return '{}\n';
  const weekday = new Date(`${x.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return JSON.stringify({ d: x.date, h: G.titleDay.replace('{weekday}', weekday), on: onTime(x.rows!) ? 1 : 0, t: c.tiles.map(t => [t.digits, t.score, t.type === 'straight' ? 'x' : t.type ? 'y' : '', t.place ? `${t.place}${t.more ? ` +${t.more}` : ''}` : '']), s: c.spot ?? '' }) + '\n';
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
.zk{display:inline-block;transform:rotate(-2deg);margin:4px 0 14px;padding:6px 12px;border-radius:6px;background:${DARK.blue};color:${GOLD.ink};font:700 13px/18px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em}
.more30{display:block;width:100%;min-height:52px;margin:12px 0 0;border:2px solid currentColor;border-radius:12px;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer}
${SCORED_CSS}
@media(min-width:720px){.rd ol{grid-template-columns:repeat(6,minmax(0,1fr))}.rm nav{columns:4}.rk{padding:10px 20px 20px}}
.night.tn{padding-bottom:10px}
@media(min-width:900px){.rh .btn{display:flex}.rh h1{font-size:44px;line-height:48px}.night.tn{padding:24px 24px 14px}}
`.trim().replace(/\n/g, '');

/**
 * The record's script (in the shared file, run only on a record page): it remembers the state this device chose and sends "Your state"
 * there, and it draws a state page's earlier days, 30 at a tap, from /record/days.json and the marks the page itself carries.
 * Everything from the network is checked first and set as text, never as markup.
 */
export const RECORD_JS = String.raw`(function(){var d=document,r=d.querySelector('[data-rk]'),S='hm_state',my='';if(!r)return;try{my=localStorage.getItem(S)||''}catch(e){}
function keep(v){try{localStorage.setItem(S,v)}catch(e){}}
var here=r.getAttribute('data-rk'),box=d.querySelector('.rm details'),links=box?box.querySelectorAll('nav a'):[],to={};[].forEach.call(links,function(a){to[a.getAttribute('data-s')]=a.getAttribute('href');a.addEventListener('click',function(){keep(a.getAttribute('data-s'))})});
if(here)keep(here);else if(to[my])box.querySelector('summary').addEventListener('click',function(e){e.preventDefault();location.href=to[my]});
var b=d.querySelector('[data-old]');if(!b)return;var P=['1st','2nd','3rd','4th','5th','6th'],M={},L=null,at=0;try{M=JSON.parse(b.getAttribute('data-old'))}catch(e){}b.hidden=false;
function el(t,c,x){var e=d.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function day(v){var s=el('section','rd'),h=el('h3','',new Date(v[0]+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}));s.appendChild(h);if(!v[1]){s.appendChild(el('p','',b.getAttribute('data-none')));return s}if(v[3]===1)h.appendChild(el('small','',b.getAttribute('data-on')));var o=el('ol'),w={};(M[v[0]]||[]).forEach(function(m){w[m[0]]=m});for(var i=0;i<6;i++){var m=w[i],n=v[1].substr(i*3,3),c=el('li',m?m[1]:'');c.appendChild(el('i','',P[i]));if(typeof v[2][i]==='number')c.appendChild(el('u','','ZK6 '+v[2][i]));var g=el('b','',m?null:n);if(m)for(var k=0;k<3;k++)g.appendChild(el('s','',n.charAt(k)));c.appendChild(g);c.appendChild(m?el('p','',m[2]):el('em','vh',b.getAttribute('data-miss')));o.appendChild(c)}s.appendChild(o);return s}
function draw(){var f=d.createDocumentFragment(),first=null;L.slice(at,at+30).forEach(function(v){var s=day(v);first=first||s;f.appendChild(s)});at+=30;r.appendChild(f);if(first){first.setAttribute('tabindex','-1');first.focus({preventScroll:true})}if(at>=L.length)b.hidden=true}
b.addEventListener('click',function(){if(L)return draw();b.disabled=true;fetch('/record/days.json').then(function(x){return x.ok?x.json():[]}).then(function(j){var end=b.getAttribute('data-end');L=(Array.isArray(j)?j:[]).filter(function(v){return Array.isArray(v)&&/^\d{4}-\d\d-\d\d$/.test(v[0])&&v[0]<end&&(v.length===1||(/^\d{18}$/.test(v[1])&&Array.isArray(v[2])))});b.disabled=false;if(L.length)draw();else L=null},function(){b.disabled=false})})})();`;
