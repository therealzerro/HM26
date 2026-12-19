/** Reels show in the console as they are stored, not when the whole run ends (the operator, 2026-12-19). */
import { readFileSync } from 'fs'; import { join } from 'path';
const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
describe('reels arrive one by one', () => {
  const a = read('console/app.ts'), tab = a.slice(a.indexOf('async function reelsTab('), a.indexOf('/** Part B')), run = a.slice(a.indexOf('async function reelRunCard('), a.indexOf('/** A phone that can hand'));
  it('the run card asks for new reels when the stored count changes and when the run ends', () => {
    expect(run).toContain('going ? stored !== Math.max(was, 0) : was >= 0'); expect(run).toContain('setTimeout(again, 30_000)'); expect(run).not.toContain('finished');
  });
  it('a card already on the page is not built or moved again', () => { expect(tab).toContain('dataset.id === r.id)) continue'); expect(tab.match(/insertBefore\(/g)).toHaveLength(1); expect(tab).not.toMatch(/grid\.(append|replaceChildren|innerHTML)/); expect(tab.match(/host\.replaceChildren\(run/g)).toHaveLength(1); });
  it('the run stores each kind as it finishes', () => { const sh = read('scripts/run-daily-reels.sh'); expect(sh.match(/publish-reels\.ts/g)!.length).toBeGreaterThan(3); expect(sh).toContain('Each kind publishes as it completes'); });
});
