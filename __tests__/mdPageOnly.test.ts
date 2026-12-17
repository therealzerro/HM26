/**
 * MD-PAGE-01 (Ledger 2026-12-15 7:39 PM, D) — Maryland as a PAGE-ONLY state.
 * Maryland draws do NOT enter the engine's inputs, hit detection, the record or any count. "42 states and provinces"
 * and the 39 games do not change. These tests are the proofs (a) and (b) of the accepted Phase 0; (c) is a database
 * check run when the migration is applied, (d) is `npm run zk6:parity`.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { parseRawLedgerData, PAGE_ONLY_STATES } from '@/lib/parseLedger';
import { PAGE_ONLY_CODES, PAGE_ONLY_TABLE, PAGE_ONLY_UPSERT, pageOnlyPayload } from '@/lib/pageOnlyResults';
import { buildSite } from '@/site/build';
import { PAGE_ONLY, STREAMS } from '@/site/streams';
import { maxFor } from '@/lib/resultGuard';

process.env.SITE_TURNSTILE_SITE_KEY = 'test-site-key-0000000000';
const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const text = (h: string) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

describe('(a) the parser: the normal rows do not move', () => {
  /** The same paste with every Maryland block cut out (header and the lines under it, up to the next header). */
  const withoutMaryland = (raw: string) => {
    const out: string[] = []; let inMd = false;
    const lines = raw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], t = l.trim();
      if (t === 'Maryland') { inMd = true; continue; }
      if (inMd) {
        const dataLike = l.includes('\t') || /^(Pick|Bonus|Cash|Multi|Fast|Keno|Power|Mega)\b/i.test(t) || /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d/.test(t) || /^\d[\d\- ,A-Za-z:]*$/.test(t) || t === '';
        if (dataLike) continue;
        inMd = false;
      }
      out.push(l);
    }
    return out.join('\n');
  };
  for (const f of ['assets/results-7-8.txt', 'assets/backfill6-22.txt']) {
    it(`${f}: rows and warnings are identical with and without the Maryland blocks; Maryland is in the second list only`, () => {
      const raw = read(f);
      const a = parseRawLedgerData(raw), b = parseRawLedgerData(withoutMaryland(raw));
      expect(raw).toMatch(/^Maryland$/m);
      expect(withoutMaryland(raw)).not.toMatch(/^Maryland$/m);
      expect(a.rows).toEqual(b.rows);
      expect(a.warnings).toEqual(b.warnings);
      expect(a.rows.some(r => r.jurisdiction === 'MD' || /maryland/i.test(r.jurisdiction))).toBe(false);
      expect(b.pageOnly).toEqual([]);
      expect(a.pageOnly.length).toBeGreaterThan(0);
      expect(a.pageOnly.every(r => r.jurisdiction === 'MD' && r.game === 'Pick 3' && /^\d{3}$/.test(r.result_digits) && /^\d{4}-\d\d-\d\d$/.test(r.date_et))).toBe(true);
      // one row per date and part of the day
      expect(new Set(a.pageOnly.map(r => `${r.date_et}|${r.session}`)).size).toBe(a.pageOnly.length);
    });
  }
  const T = '\t';
  it('only Maryland\'s three-digit game is kept; the block ends at the next header; Puerto Rico is still dropped whole', () => {
    const paste = [
      'Maryland', `Pick 3 Midday${T}Mon, Dec 14, 2026${T}4-6-3`, `Pick 4 Midday${T}Mon, Dec 14, 2026${T}1-2-3-4`, `Pick 3 Evening${T}Mon, Dec 14, 2026${T}8-6-1`, `Bonus Match 5${T}Mon, Dec 14, 2026${T}1-2-3`,
      'Puerto Rico', `Pega 3 Noche${T}Mon, Dec 14, 2026${T}1-1-1`,
      'Florida', `Pick 3 Midday${T}Mon, Dec 14, 2026${T}2-7-4`,
    ].join('\n');
    const r = parseRawLedgerData(paste);
    expect(r.rows.map(x => `${x.jurisdiction} ${x.result_digits}`)).toEqual(['FL 274']);
    expect(r.pageOnly.map(x => `${x.jurisdiction} ${x.game} ${x.session} ${x.result_digits}`)).toEqual(['MD Pick 3 midday 463', 'MD Pick 3 evening 861']);
    expect(Object.keys(PAGE_ONLY_STATES)).toEqual(['Maryland']);
  });
  it('the write keeps only page-only codes, whatever it is handed', () => {
    const rows = [{ jurisdiction: 'MD', game: 'Pick 3', date_et: '2026-12-14', session: 'midday' as const, result_digits: '463', comboset_sorted: '{3,4,6}' }, { jurisdiction: 'FL', game: 'Pick 3', date_et: '2026-12-14', session: 'midday' as const, result_digits: '274', comboset_sorted: '{2,4,7}' }];
    expect(pageOnlyPayload(rows, 'x').map(r => r.jurisdiction)).toEqual(['MD']);
    expect(PAGE_ONLY_CODES).toEqual(['MD']); expect(PAGE_ONLY_UPSERT.startsWith(`/${PAGE_ONLY_TABLE}?`)).toBe(true);
  });
});

describe('(b) isolation: the new table is named only where it is written, allowed and read', () => {
  const SKIP = new Set(['node_modules', '.git', '.expo', 'dist', 'HITMASTER5-main', 'assets', 'docs', 'marketing', 'ios', 'android', 'coverage']);
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (e.name.startsWith('_') && e.isDirectory() && dir === '.') continue;
      if (SKIP.has(e.name)) continue;
      const rel = dir === '.' ? e.name : `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel, out); else if (/\.(ts|tsx|js|mjs|sql|py|sh|yml|yaml)$/.test(e.name)) out.push(rel);
    }
    return out;
  };
  const files = walk('.');
  const naming = (re: RegExp) => files.filter(f => !f.startsWith('__tests__/') && re.test(read(f))).sort();
  it('page_only_results: the migration, the one write-path file, the write gateway and the console import (OPS-15 D2, the same write). No engine, rebuild, hit-detection, report or member file.', () => {
    expect(naming(/page_only_results/)).toEqual(['lib/pageOnlyResults.ts', 'site/data.ts', 'supabase/functions/admin-ops/index.ts', 'supabase/migrations/2026_12_16_md_page_01_page_only_results.sql', 'supabase/migrations/2026_12_17_import_inc_1.sql', 'supabase/migrations/2026_12_17_ops15d2_import_write_correct.sql']);   // import_inc_1 replaces the same console write (IMPORT-INC-1)
  });
  it('the write path is used by the two import paths only', () => {
    expect(naming(/pageOnlyResults|PAGE_ONLY_UPSERT/)).toEqual(['hooks/useDataIngestion.tsx', 'lib/pageOnlyResults.ts', 'scripts/imports/import-results.ts']);
  });
  it('no engine file, engine function or histories reader knows Maryland as a stream', () => {
    for (const f of files.filter(x => /^engines\/|^lib\/engineCore|^supabase\/functions\/(compute-slate|run-hit-detection|rebuild-|compute-daily)/.test(x))) expect(`${f} ${/page_only|pageOnly|PAGE_ONLY/.test(read(f))}`).toBe(`${f} false`);
    expect(STREAMS).toHaveLength(39);
    expect(STREAMS.some(s => s.code === 'MD' || s.slug === 'maryland')).toBe(false);
    expect(PAGE_ONLY.map(s => s.code)).toEqual(['MD']);
    expect(read('lib/parseLedger.ts')).toMatch(/EXCLUDE_STATES_FROM_PARSING = new Set\(\['Maryland', 'Puerto Rico'\]\)/);
  });
  it('the migration: table closed to the public, one site view, the existing site views untouched', () => {
    const sql = read('supabase/migrations/2026_12_16_md_page_01_page_only_results.sql');
    expect(sql).toContain('NOT APPLIED');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('REVOKE ALL ON public.page_only_results FROM PUBLIC, anon, authenticated');
    expect(sql).toContain('GRANT SELECT ON public.site_public_page_only_results TO site_build');
    const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
    expect(code).not.toMatch(/histories|site_public_results|site_public_streams/);
    expect(code).not.toMatch(/CREATE POLICY/i);
  });
});

describe('the site: a 40th page that is not a graded stream', () => {
  const fixtures = path.join(root, 'site', 'fixtures', 'sample.json');
  const make = (md: boolean) => {
    const raw = JSON.parse(fs.readFileSync(fixtures, 'utf8'));
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const day = (i: number) => new Date(Date.UTC(2026, 11, 13) - i * 86400000).toISOString().slice(0, 10);
    const results: any[] = [];
    for (const st of STREAMS) for (let i = 0; i < 45; i++) for (const session of st.sessions) for (let n = 1; n <= maxFor(st.code, session); n++)
      results.push({ jurisdiction: st.code, game: st.game, date_et: day(i), session, result_digits: String(Math.floor(rnd() * 1000)).padStart(3, '0'), comboset_sorted: '', checked: false, draw_no: n });
    raw.results = results;
    raw.streams = STREAMS.map(st => ({ jurisdiction: st.code, checked_through: null, last_import_at: '2026-12-13T21:18:00Z' }));
    // Maryland's numbers are all 9xx with a repeated 9 pattern no other row is given here, so a leak is findable.
    if (md) raw.pageOnly = Array.from({ length: 40 }, (_, i) => (['midday', 'evening'] as const).map((session, k) => ({ jurisdiction: 'MD', game: 'Pick 3', date_et: day(i), session, result_digits: `9${(i % 10)}${k ? 7 : 3}`, comboset_sorted: '', checked: false, draw_no: 1 }))).flat();
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'md-')), 'f.json');
    fs.writeFileSync(f, JSON.stringify(raw));
    return buildSite({ now: new Date('2026-12-14T12:00:00-05:00'), fixtures: f, index: true });
  };
  const withMd = make(true), without = make(false);
  const md = withMd.pages.find(p => p.path === '/maryland/')!;

  it('the page is built only when Maryland has rows; the build is lint clean', () => {
    expect(without.pages.some(p => p.path.startsWith('/maryland/'))).toBe(false);
    expect(md).toBeTruthy();
    expect(withMd.findings).toEqual([]);
    expect(Buffer.byteLength(md.html)).toBeLessThan(60 * 1024);
  });
  it('the ruled title and the ruled line near the board', () => {
    expect(md.title).toBe('MD Pick 3 Results Today: Midday & Evening');   // SEO-1: "MD Pick 3" first
    expect(md.title.length).toBeLessThanOrEqual(60);
    const t = text(md.html);
    expect(t).toContain("HitMaster's six numbers are the same for every state. Maryland draws are not yet graded on our record.");
    expect(md.html.indexOf('data-card')).toBeLessThan(md.html.indexOf('not yet graded on our record'));
    expect(md.html.indexOf('not yet graded on our record')).toBeLessThan(md.html.indexOf('id="results"'));
  });
  it('it has the latest results, the board card with the email box, the results table (7 days open, the rest soft gated) and month pages', () => {
    expect(md.html).toContain('class="rcs"'); expect(md.html).toContain('data-card'); expect(md.html).toContain('id="lead-e"');
    const rows = md.html.match(/<tr( class="x mg")?><th scope="row">/g) ?? [];
    expect(rows).toHaveLength(30); expect(rows.filter(r => !/mg/.test(r))).toHaveLength(7);
    const months = withMd.pages.filter(p => /^\/maryland\/\d{4}-\d\d\/$/.test(p.path));
    expect(months.length).toBe(2);
    for (const m of months) { expect(m.html).not.toContain('/number/'); expect(m.title).toMatch(/^MD Pick 3 Past Winning Numbers, /); }
  });
  it('its board card makes no claim about the timing of Maryland draws (Ledger 2026-12-15 9:36 PM); a graded state keeps its line', () => {
    const card = (p: string) => /<section class="bc"[\s\S]*?<\/section>/.exec(withMd.pages.find(x => x.path === p)!.html)![0];
    expect(card('/maryland/')).not.toMatch(/Set before|before the day|Graded after|Maryland draws/);
    expect(card('/maryland/')).toContain('data-m1="Set {t} Eastern."');
    expect(card('/florida/')).toMatch(/Set before today(&#39;|')s Florida draws/);
  });
  it('no "On the record in Maryland" section, no statistics, no match line, no proof line, no agency name', () => {
    const t = text(md.html);
    expect(t).not.toMatch(/on the record in Maryland/i);
    expect(md.html).not.toContain('id="record"'); expect(md.html).not.toContain('id="glance"');
    expect(t).not.toMatch(/Maryland Lottery/i);
    expect(t).not.toMatch(/in any order, (Midday|Evening)|in exact order, (Midday|Evening)/);
  });
  it('Maryland is in no other page: no match, proof, record, count, date page, number page, game page or results list', () => {
    const others = withMd.pages.filter(p => !p.path.startsWith('/maryland/'));
    const base = new Map(without.pages.map(p => [p.path, p.html]));
    const picker = /<option value="maryland">Maryland<\/option>/;
    for (const p of others) {
      // the home picker may list it; nothing else on any page may differ
      expect(`${p.path} ${p.html.replace(picker, '') === base.get(p.path)}`).toBe(`${p.path} true`);
    }
    expect(others.filter(p => picker.test(p.html)).length).toBeGreaterThan(0);
    expect(others.filter(p => /maryland/i.test(p.html.replace(picker, ''))).map(p => p.path)).toEqual([]);
  });
  it('"42 states and provinces" and "39 games" are unchanged', () => {
    const all = (r: typeof withMd) => r.pages.map(p => text(p.html)).join(' ');
    const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
    for (const re of [/\b42 states and provinces\b/g, /\b39 games\b/g, /\b43\b/g, /\b40 games\b/g]) {
      const a = count(all({ ...withMd, pages: withMd.pages.filter(p => !p.path.startsWith('/maryland/')) } as typeof withMd), re);
      expect(`${re} ${a}`).toBe(`${re} ${count(all(without), re)}`);
    }
    expect(text(md.html)).not.toMatch(/\b43 states|\b40 games/);
  });
  it('the sitemap lists the Maryland pages; the member app\'s state lists stay the 39', () => {
    expect(withMd.files['sitemap-states.xml']).toContain('/maryland/</loc>');
    for (const f of ['lib/memberResultsView.ts', 'lib/memberAuth.ts', 'lib/myStates.ts']) expect(read(f)).not.toMatch(/PAGE_ONLY|maryland/i);
  });
});
