/**
 * LAUNCH-1 section 1 (Ledger 2026-12-15 11:57 PM). Publish run 44 stopped because /texas/ was 7 bytes over the 60 KB limit:
 * the sample data holds fewer draws than a real month. Here every stream has every draw it can have.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildSite } from '../site/build';
import { trimStyles } from '../site/css';
import { STREAMS } from '../site/streams';
import { maxFor } from '../lib/resultGuard';

const made = (() => {
  process.env.SITE_TURNSTILE_SITE_KEY = '0x4AAAAAAAAAAAAAAAAAAAAA'; // made up: with a key the email form is in the page, as on the live site
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/fixtures/sample.json'), 'utf8'));
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const day = (i: number) => new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10);
  raw.results = STREAMS.flatMap(st => Array.from({ length: 120 }, (_, i) => st.sessions.flatMap(session => Array.from({ length: maxFor(st.code, session) }, (_x, n) =>
    ({ jurisdiction: st.code, game: st.game, date_et: day(i), session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n + 1 })))).flat());
  raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wt-')), 'f.json'); fs.writeFileSync(f, JSON.stringify(raw));
  return buildSite({ now: new Date('2026-12-14T12:00:00-05:00'), fixtures: f, index: true });
})();

it('with every draw a state can have, no page passes 58 KB and the build is clean', () => {
  expect(made.findings).toEqual([]);
  expect(made.pages.find(p => p.path === '/texas/')!.html).toContain('data-card');
  const worst = made.pages.map(p => [Buffer.byteLength(p.html), p.path] as const).sort((a, b) => b[0] - a[0])[0];
  expect(`${worst[1]} ${worst[0] < 58 * 1024}`).toBe(`${worst[1]} true`);
});
it('a rule goes only when the page never names its class; script-added classes, :not() and plain tags stay', () => {
  const css = '@font-face{src:a}a{b:1}.on{b:1}.off{b:2}.on,.off{b:3}.late b{b:4}a:not(.off){b:5}@media (min-width:9px){.off{b:6}.on{b:7}}@media print{.off{b:8}}@keyframes k{from{b:1}to{b:2}}:is(.off,.on) i{b:9}';
  const out = trimStyles(`<style>${css}</style><p class="on">the word off in the text</p><script>x.classList.add('late')</script>`);
  expect(/<style>([\s\S]*)<\/style>/.exec(out)![1]).toBe('@font-face{src:a}a{b:1}.on{b:1}.on{b:3}.late b{b:4}a:not(.off){b:5}@media (min-width:9px){.on{b:7}}@keyframes k{from{b:1}to{b:2}}:is(.off,.on) i{b:9}');
});
it('every class the page script can add keeps every rule it has', () => {
  const src = ['render', 'v3', 'videos'].map(f => fs.readFileSync(path.join(__dirname, `../site/${f}.ts`), 'utf8')).join('\n');
  const css = made.pages.map(p => /<style>([\s\S]*?)<\/style>/.exec(p.html)![1]).join('');
  const added = [...new Set([...src.matchAll(/classList\.(?:add|toggle)\('([\w-]+)'/g)].map(m => m[1]))].filter(c => new RegExp(`\\.${c}[ .{,:>]`).test(src.replace(/classList\.\w+/g, '')));
  expect(added.length).toBeGreaterThan(1);
  for (const c of added) expect(`${c} ${new RegExp(`\\.${c}[ .{,:>]`).test(css)}`).toBe(`${c} true`);
});
