/**
 * MKT-107 statistics (ruling 12/13, section C). Plain counts of what was drawn.
 *
 * C1: every table is in its natural order (digit 0-9, sum 0-27). Nothing is
 * sorted by count, nothing is marked highest or lowest, and there is no
 * recency figure in these tables (C4). Counts are of DRAWS, never of days. The state page's short "Counts from past draws" block
 * (lib/countTools.ts) came later and by order: CTA-2 item 10, Ledger 12/16 11:13 PM.
 */
export interface Draw { date_et: string; session: 'midday' | 'evening'; result_digits: string }
export interface Counts {
  n: number;
  /** pos[p][d] = draws with digit d in position p */
  pos: number[][];
  /** all different, two the same, all three the same */
  type: [number, number, number];
  sum: number[];
  /** three odd; two odd one even; one odd two even; three even */
  oe: [number, number, number, number];
  midday: number; evening: number;
}

export function count(rows: Draw[]): Counts {
  const c: Counts = { n: 0, pos: [0, 1, 2].map(() => Array(10).fill(0)), type: [0, 0, 0], sum: Array(28).fill(0), oe: [0, 0, 0, 0], midday: 0, evening: 0 };
  for (const r of rows) {
    const d = r.result_digits.split('').map(Number);
    if (d.length !== 3 || d.some(x => !Number.isInteger(x))) continue;
    c.n++;
    d.forEach((x, p) => c.pos[p][x]++);
    const distinct = new Set(d).size;
    c.type[distinct === 3 ? 0 : distinct === 2 ? 1 : 2]++;
    c.sum[d[0] + d[1] + d[2]]++;
    c.oe[3 - d.filter(x => x % 2 === 1).length]++;
    c[r.session]++;
  }
  return c;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pct = (k: number, n: number) => (n ? `${Math.round((k / n) * 100)}%` : '0%');
const tenth = (n: number) => (Number.isInteger(n / 10) ? String(n / 10) : (n / 10).toFixed(1));
export const NOT_ENOUGH = 'Not enough draws in this window yet.';
export const MIN_DRAWS = 20; // Ledger 12/14: lowered from 30 so a one-draw stream with no Sunday draw shows its 30-day tables

const wrap = (caption: string, head: string[], body: string) =>
  `<div class="tw"><table class="st"><caption>${esc(caption)}</caption><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;

/** 1. Digits by position. The bar is decoration drawn in CSS from --w; the number is always printed. */
export function digitsTable(c: Counts, cap: string): string {
  const max = Math.max(1, ...c.pos.flat());
  const body = Array.from({ length: 10 }, (_, d) => `<tr><th scope="row">${d}</th>${c.pos.map(p => `<td style="--w:${Math.round((p[d] / max) * 100)}%">${p[d]}</td>`).join('')}</tr>`).join('');
  return wrap(cap, ['Digit', 'First', 'Second', 'Third'], body) +
    `<p class="small">Across ${c.n} draws, an even spread would be ${tenth(c.n)} per digit in each position.</p>`;
}
/**
 * MKT-111 (ruling Q5): pairs drawn together. pair[a][b] (a <= b) = draws that held both digits; for
 * a === b, draws that held that digit at least twice. Digits 0 to 9 in order on both sides: counts only.
 */
export function pairCounts(rows: Draw[]): number[][] {
  const out = Array.from({ length: 10 }, () => Array(10).fill(0) as number[]);
  for (const r of rows) {
    const d = r.result_digits.split('').map(Number);
    if (d.length !== 3 || d.some(x => !Number.isInteger(x))) continue;
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const a = Math.min(d[i], d[j]), b = Math.max(d[i], d[j]); seen.add(`${a}${b}`); }
    for (const k of seen) out[+k[0]][+k[1]]++;
  }
  return out;
}
export function pairsTable(rows: Draw[], cap: string): string {
  const c = pairCounts(rows);
  const body = c.map((row, a) => `<tr><th scope="row">${a}</th>${row.map((n, b) => `<td>${b < a ? '' : n}</td>`).join('')}</tr>`).join('');
  return wrap(cap, ['', ...Array.from({ length: 10 }, (_, i) => String(i))], body) +
    '<p class="small">Each number is how many draws held both digits: the row digit and the column digit. A digit paired with itself counts draws that held it twice or more.</p>';
}
const shareRows = (labels: string[], ks: number[], n: number) => labels.map((l, i) => `<tr><th scope="row">${l}</th><td>${ks[i]}</td><td>${pct(ks[i], n)}</td></tr>`).join('');
const typeTable = (c: Counts, cap: string) => wrap(cap, ['Draw type', 'Draws', 'Share'], shareRows(['All three digits different', 'Two the same', 'All three the same'], c.type, c.n));
const sumTable = (c: Counts, cap: string) => wrap(cap, ['Sum', 'Draws'], c.sum.map((k, s) => `<tr><th scope="row">${s}</th><td>${k}</td></tr>`).join(''));
const oeTable = (c: Counts, cap: string) => wrap(cap, ['Odd and even', 'Draws', 'Share'], shareRows(['Three odd', 'Two odd, one even', 'One odd, two even', 'Three even'], c.oe, c.n));

export interface StatWindow { label: string; rows: Draw[]; /** "Through Dec 12, 2026": the window's last draw day, printed beside the label */ through?: string }

/** One window: the five tables, all draws first, then split by session where the stream has both. */
function windowHtml(w: StatWindow, both: boolean, open: boolean): string {
  const groups: [string, Draw[]][] = [['all draws', w.rows]];
  if (both) groups.push(['Midday draws', w.rows.filter(r => r.session === 'midday')], ['Evening draws', w.rows.filter(r => r.session === 'evening')]);
  const counted = groups.map(([name, rows]) => [name, count(rows)] as const);
  const all = counted[0][1];
  const inner = all.n < MIN_DRAWS ? `<p>${NOT_ENOUGH}</p>` : ([
    ['Digits by position', digitsTable], ['Draw type', typeTable], ['Sum of the three digits', sumTable], ['Odd and even', oeTable],
  ] as [string, (c: Counts, cap: string) => string][]).map(([h, table]) =>
    `<h3>${h}</h3>${h === 'Draw type' ? '<p class="small">Across all 1,000 combinations, 720 are all different, 270 have two the same and 10 have all three the same.</p>' : ''}` +
    counted.filter(([, c]) => c.n > 0).map(([name, c]) => table(c, `${h}, ${name}, ${w.label.toLowerCase()}`)).join('')).join('') +
    (both ? `<h3>Midday and evening</h3>${wrap(`Draws on record by part of the day, ${w.label.toLowerCase()}`, ['Draw', 'Draws'], `<tr><th scope="row">Midday</th><td>${all.midday}</td></tr><tr><th scope="row">Evening</th><td>${all.evening}</td></tr>`)}` : '');
  return `<details${open ? ' open' : ''}><summary>${esc(w.label)}${w.through ? ` <span class="thru">${esc(w.through)}</span>` : ''}</summary>${inner}</details>`;
}

export function statisticsHtml(windows: StatWindow[], both: boolean): string {
  return windows.map((w, i) => windowHtml(w, both, i === 0)).join('\n');
}

export const STATS_CSS = `.tw{overflow-x:auto;margin:8px 0 16px}.st{width:auto;min-width:280px}.st caption{text-align:left;font-weight:700;padding:8px 0 4px;caption-side:top}.st th,.st td{padding:6px 18px 6px 0;white-space:nowrap}.st tbody th{position:sticky;left:0;background:var(--paper)}.st td[style]::after{content:"";display:block;height:3px;width:var(--w);min-width:1px;background:rgba(21,19,46,.25);margin-top:3px}.st td[style]{min-width:72px}
details{border-top:2px solid var(--ink);padding:12px 0}details summary{font-weight:700;font-size:20px;cursor:pointer;min-height:44px;display:flex;align-items:center}details summary::before{content:"+";display:inline-block;width:24px}details[open] summary::before{content:"\\2212"}details summary::-webkit-details-marker{display:none}.thru{font-weight:400;font-size:16px;margin-left:10px}
.dl{list-style:none;padding:0;margin:8px 0 16px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.dl li{border:1px solid;border-radius:8px;padding:6px 2px;text-align:center;font-size:13px}.dl b{display:block;font-size:17px}
.res .sig{gap:3px;margin:3px 10px 3px 0}.res .sig b{width:28px;height:36px;font-size:19px;border-radius:7px}`;
