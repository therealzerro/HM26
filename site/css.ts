/**
 * LAUNCH-1 section 1 (Ledger 2026-12-15 11:57 PM) — a page carries only the style rules it can use.
 * The style block is one shared text for every page type (19 KB). Any rule that needs a class the page never names is left
 * out. "Names" means: in a class attribute, or as a whole word anywhere in the page's own scripts, so a class a script adds
 * later keeps its rule. Rules with no class, and what stands inside :not(), never cause a removal.
 */
const blocks = (css: string): [string, string][] => {
  const out: [string, string][] = []; let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) break;
    let depth = 1, j = open + 1; while (depth && j < css.length) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    out.push([css.slice(i, open), css.slice(open + 1, j - 1)]); i = j;
  }
  return out;
};
/** Commas inside :is(), :not() and [] do not separate selectors. */
const selectors = (s: string): string[] => { const out: string[] = []; let depth = 0, from = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) depth++; else if (')]'.includes(s[i])) depth--; else if (s[i] === ',' && !depth) { out.push(s.slice(from, i)); from = i + 1; } } out.push(s.slice(from)); return out; };

function prune(css: string, has: Set<string>): string {
  return blocks(css).map(([head, body]) => {
    const h = head.trim();
    if (/^@(media|supports)/.test(h)) { const inner = prune(body, has); return inner ? `${h}{${inner}}` : ''; }
    if (h.startsWith('@')) return `${h}{${body}}`;
    const keep = selectors(h).filter(s => (s.replace(/:not\([^)]*\)|:is\([^)]*\)|:where\([^)]*\)|\[[^\]]*\]/g, '').match(/\.[A-Za-z_][\w-]*/g) ?? []).every(c => has.has(c.slice(1))));
    return keep.length ? `${keep.join(',')}{${body}}` : '';
  }).join('');
}
/** `outside`: script the page loads from a shared file. The classes it can add keep their rules, as when it was inline. */
export function trimStyles(html: string, outside = ''): string {
  const has = new Set<string>();
  for (const m of html.matchAll(/\bclass=["']([^"']*)["']/g)) for (const c of m[1].split(/\s+/)) if (c) has.add(c);
  for (const m of html.matchAll(/<script(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) for (const w of m[1].match(/[A-Za-z_][\w-]*/g) ?? []) has.add(w);
  for (const w of outside.match(/[A-Za-z_][\w-]*/g) ?? []) has.add(w);
  return html.replace(/<style>([\s\S]*?)<\/style>/g, (_, css: string) => `<style>${prune(css, has)}</style>`);
}

/**
 * CTA-2 item 10: a heavy page (Texas, with two draws in each part of the day) leaves out the closing tags HTML itself makes optional
 * in lists and tables. A browser builds exactly the same page. Only over 54 KB, so every other page stays easy to read.
 */
export function lighter(html: string): string {
  if (Buffer.byteLength(html) <= 54 * 1024) return html;
  return html.replace(/<\/t[dh]>(?=<t[dh][ >]|<\/tr>)/g, '').replace(/<\/tr>(?=<tr[ >]|<\/tbody>|<\/thead>)/g, '').replace(/<\/thead>(?=<tbody>)|<\/tbody>(?=<\/table>)/g, '').replace(/<\/li>(?=<li[ >]|<\/ul>)/g, '');
}
