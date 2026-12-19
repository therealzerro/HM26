/**
 * RECORD-2 Part 5 (Ledger 12/18 10:55 PM): the ZK30 stamp's explainer, one for the site, the join page and the app. The three lines are
 * Ledger's, word for word. No date, no price, no list of features; nothing here comes from the ZK30 engine (the tiles are empty shapes).
 * The blue is the ZK30 screen's own (lib/theme/zk30Theme.ts).
 */
import { JOIN_HOST } from './searchSite';
import { ZK30_THEME } from '../lib/theme/zk30Theme';
import { RECORD_COPY } from './recordCopy';

export const ZK30_COPY = {
  stamp: RECORD_COPY.stamp,
  title: 'ZK30 State Mode',
  line: "One state at a time. Thirty signals a day, each scored only on that state's own Pick 3 draws.",
  soon: 'Coming soon.',
  cta: RECORD_COPY.door, close: 'Close',
  sample: 'Thirty covered tiles. A sample, not a board.',   // MINE: read aloud only
} as const;
export const ZK30_CTA = { site: `https://${JOIN_HOST}/?src=zk30`, /** the visitor is already on the join host */ join: '/login/?src=zk30' } as const;
/** The grid: 6 across, 5 down; the tile is the ZK30 screen's compact tile without its ring, label, rank or marks. */
export const ZK30_GRID = { cols: 6, rows: 5, gap: 6, height: 44, radius: 11 } as const;
export const ZK30_LOOK = { panel: ZK30_THEME.primaryBg, blue: ZK30_THEME.primary, deep: ZK30_THEME.primaryDark, pale: ZK30_THEME.primaryLight, tile: 'rgba(14,165,233,0.16)', edge: 'rgba(14,165,233,0.55)', land: 'rgba(14,165,233,0.20)', text: '#F7F6FC' } as const;

/**
 * The same explainer for the two pages that are plain HTML (the site's shared script and the join page's own). A native <dialog>: the
 * browser holds the focus inside it, closes it on Escape and gives the focus back to the stamp. Nothing moves, so there is no motion to
 * reduce. `outlines` = the file with the state outlines on the same host; it is asked for only when the viewer's state is known.
 */
export const zk30Js = (cta: string): string => String.raw`(function(){var d=document,D=null,M=${JSON.stringify({ t: ZK30_COPY.title, l: ZK30_COPY.line, s: ZK30_COPY.soon, c: ZK30_COPY.cta, x: ZK30_COPY.close, a: ZK30_COPY.sample, u: cta })};
function el(t,c,x){var e=d.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e}function ev(n,b){if(window.hmv)hmv(n,{from:b.getAttribute('data-zk')||'page'})}
function mine(b){var v=b.getAttribute('data-zs')||'',s=d.querySelector('select[name=state]');if(!v&&s)v=s.value;if(!v)try{v=localStorage.getItem('hm_state')||''}catch(e){}return /^[a-z-]{2,40}$/.test(v)?v:''}
function land(g,v){if(!v||!window.fetch)return;fetch('/zk30-states.json').then(function(r){return r.ok?r.json():{}}).then(function(j){var o=j[v];if(!Array.isArray(o)||!/^[MLZ0-9 ]+$/.test(o[2]))return;var h=el('div');h.innerHTML='<svg aria-hidden="true" viewBox="-4 -4 '+(+o[0]+8)+' '+(+o[1]+8)+'"><path d="'+o[2]+'"></path></svg>';g.insertBefore(h.firstChild,g.firstChild)},function(){})}
function open(b){if(!d.createElement('dialog').showModal)return;if(D)D.remove();D=el('dialog','zkd');var i=el('div','zki'),x=el('button','zkx','\u00d7'),h=el('h2','',M.t),g=el('div','zkg'),c=el('a','zkc',M.c),k;h.id='zkh';x.type='button';x.setAttribute('aria-label',M.x);D.setAttribute('aria-labelledby','zkh');g.setAttribute('role','img');g.setAttribute('aria-label',M.a);for(k=0;k<${ZK30_GRID.cols * ZK30_GRID.rows};k++){var t=el('i');t.appendChild(el('s'));t.appendChild(el('s'));t.appendChild(el('s'));g.appendChild(t)}
c.href=M.u;c.addEventListener('click',function(){ev('zk30_explainer_cta',b)});x.addEventListener('click',function(){D.close()});D.addEventListener('click',function(e){if(e.target===D)D.close()});D.addEventListener('close',function(){b.focus()});
[x,h,el('p','',M.l),el('p','zks',M.s),g,c].forEach(function(e){i.appendChild(e)});D.appendChild(i);if(!d.getElementById('zkc')){var s=el('style','',${JSON.stringify(ZK30_CSS())});s.id='zkc';d.head.appendChild(s)}d.body.appendChild(D);D.showModal();land(g,mine(b));ev('zk30_explainer_open',b)}
d.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-zk]');if(b)open(b)})})();`;
function ZK30_CSS(): string {
  const L = ZK30_LOOK, G = ZK30_GRID;
  return `.zkd{width:min(420px,calc(100vw - 24px));max-height:calc(100vh - 24px);box-sizing:border-box;border:1.5px solid ${L.edge};border-radius:18px;padding:0;background:${L.panel};color:${L.text}}.zkd::backdrop{background:rgba(0,0,0,.68)}.zki{position:relative;padding:18px 16px 16px}.zkd h2{margin:0 48px 8px 0;font-size:22px;line-height:28px;color:${L.text}}.zkd p{margin:0 0 8px;font-size:16px;line-height:23px}.zkd .zks{font-weight:700;color:${L.pale}}.zkd .zkx{position:absolute;top:8px;right:8px;width:44px;height:44px;min-height:44px;padding:0;margin:0;border:0;background:none;color:${L.text};font:400 30px/44px system-ui,sans-serif;cursor:pointer}`
    + `.zkg{position:relative;display:grid;grid-template-columns:repeat(${G.cols},minmax(0,1fr));gap:${G.gap}px;margin:14px 0 16px}.zkg svg{position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);fill:${L.land};stroke:${L.blue};stroke-width:2}.zkg i{position:relative;height:${G.height}px;border:1px solid ${L.edge};border-radius:${G.radius}px;background:${L.tile};display:flex;align-items:center;justify-content:center;gap:4px}.zkg s{width:7px;height:14px;border-radius:3px;background:${L.pale};opacity:.75}`
    + `.zkd .zkc{display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:12px;background:${L.blue};color:#06121E;font-weight:700;font-size:17px;text-decoration:none}.zkd :focus-visible{outline:3px solid ${L.pale};outline-offset:2px}`;
}
/** The stamp itself, for the two HTML pages. `from` = the page's kind; `slug` = the state a page is about. */
export const zk30Stamp = (from: string, slug = ''): string => `<button type="button" class="zk" data-zk="${from}"${slug ? ` data-zs="${slug}"` : ''}><span>${ZK30_COPY.stamp}</span></button>`;
/** Its look: the drawn stamp is 26 px high, what a thumb hits is 44. */
export const ZK30_STAMP_CSS = `.zk{display:inline-flex;align-items:center;width:auto;min-height:44px;margin:0;padding:0;border:0;background:none;cursor:pointer}.zk span{transform:rotate(-2deg);padding:3px 10px;border-radius:6px;background:#22a3ff;color:#0A0613;font:700 12px/18px "JBM",ui-monospace,Menlo,Consolas,monospace;letter-spacing:.05em;white-space:nowrap}`;
