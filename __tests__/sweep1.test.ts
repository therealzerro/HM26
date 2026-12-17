/** SWEEP-1 (Ledger 12/17 5:55 PM): errors found by walking what ships, each held by a test. */
import { join } from 'path';
import { buildSite } from '../site/build';

const fixtures = join(__dirname, '..', 'site', 'fixtures', 'sample.json');

describe('site', () => {
  const r = buildSite({ now: new Date('2026-12-15T09:00:00-05:00'), fixtures, samples: true });
  it('a link to a place on the same page always has that place (a state page said #board and had none)', () => {
    const bad: string[] = [];
    for (const p of r.pages) {
      const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
      for (const m of p.html.matchAll(/\shref="#([^"]+)"/g)) if (!ids.has(m[1])) bad.push(`${p.path} #${m[1]}`);
    }
    expect(bad).toEqual([]); expect(r.pages.length).toBeGreaterThan(12);
  });
});
