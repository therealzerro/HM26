/**
 * RECORD-2 Part 5: the state outlines behind the ZK30 tiles. Source: Natural Earth 1:50m admin-1 states and provinces (the file with the lakes cut out), PUBLIC DOMAIN
 * (naturalearthdata.com/about/terms-of-use: "All versions ... are in the public domain"; no permission or credit needed).
 *   node scripts/state-outlines.mjs <ne_50m_admin_1_states_provinces_lakes.geojson>   writes constants/stateOutlines.ts
 * One path per stream (a shared draw shows each of its states), fitted to a box 200 wide or high, whole units, islands under 1% left out.
 */
import fs from 'node:fs';
const CODES = ['AR','AZ','CA','CO','CT','DC','DE','FL','GA','IA','ID','IL','IN','KS','KY','LA','MI','MN','MO','MS','NC','NE','NJ','NM','NY','OH','OK','ON','PA','QC','SC','TN','TX','VA','WA','WI','WV'];
const SETS = { ...Object.fromEntries(CODES.map(c => [c, [c]])), 'ME,NH,VT': ['ME', 'NH', 'VT'], 'W.Canada': ['AB', 'SK', 'MB'] };
const geo = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), shape = new Map();
for (const f of geo.features) if (['USA', 'CAN'].includes(f.properties.adm0_a3)) shape.set(f.properties.postal, f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const area = r => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0)) / 2;
/** Ramer-Douglas-Peucker. */
const thin = (p, e) => { if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let at = 0, far = 0;
  p.forEach((q, i) => { const d = L ? Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > far) { far = d; at = i; } });
  return far <= e ? [a, b] : [...thin(p.slice(0, at + 1), e).slice(0, -1), ...thin(p.slice(at), e)]; };
const out = {};
for (const [code, parts] of Object.entries(SETS)) {
  const rings = parts.flatMap(c => { if (!shape.has(c)) throw new Error(`no outline for ${c}`); return shape.get(c).map(p => p[0]); });
  const lat = rings.flat().map(p => p[1]), k = Math.cos(((Math.min(...lat) + Math.max(...lat)) / 2) * Math.PI / 180), flat = rings.map(r => r.map(([x, y]) => [x * k, -y]));
  const big = Math.max(...flat.map(area)), keep = flat.filter(r => area(r) >= big * 0.01), all = keep.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, f = 200 / Math.max(w, h);
  const d = keep.map(r => { const p = r.map(([x, y]) => [(x - x0) * f, (y - y0) * f]), half = p.length >> 1; return [...thin(p.slice(0, half + 1), 0.9).slice(0, -1), ...thin(p.slice(half), 0.9)].map(q => q.map(Math.round).join(' ')).filter((q, i, a) => q !== a[i - 1]); }).filter(r => r.length > 3).map(r => `M${r.join('L')}Z`).join('');
  out[code] = [Math.round(w * f), Math.round(h * f), d];
}
fs.writeFileSync('constants/stateOutlines.ts', `/**
 * RECORD-2 Part 5: the outline behind the ZK30 tiles, by stream: [width, height, path]. Made by scripts/state-outlines.mjs from Natural Earth
 * 1:50m (public domain; no permission or credit needed). A stream that is not here shows no outline.
 */
export const STATE_OUTLINES: Record<string, readonly [number, number, string]> = {
${Object.entries(out).map(([c, v]) => `  ${/^[A-Z]+$/.test(c) ? c : `'${c}'`}: [${v[0]}, ${v[1]}, '${v[2]}'],`).join('\n')}
};
`);
console.log(Object.keys(out).length, 'outlines,', fs.statSync('constants/stateOutlines.ts').size, 'bytes');
