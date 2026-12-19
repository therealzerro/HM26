/** The time left on a reel run (the operator, 12/18 10:05 PM), and L1 on the first copy of today's All-Day Free caption (Ledger 12/18 10:05 PM). */
import { readFileSync } from 'fs'; import { join } from 'path';
import { REEL_MINUTES, runLeft, runMinutes, SETUP_MINUTES } from '../console/reelEta';
import { gateRule } from '../supabase/functions/_shared/reelGate';
const ALL = ['verify', 'allday', 'midday', 'evening', 'record'], t0 = Date.parse('2026-12-18T12:00:00Z'), m = (n: number) => t0 + n * 60_000, iso = (n: number) => new Date(m(n)).toISOString();
const WHOLE = SETUP_MINUTES + REEL_MINUTES.reduce((n, r) => n + r[2], 0), run = (made: [string, number][], lanes = ALL) => ({ pressed_at: iso(0), lanes, made: made.map(([kind, at]) => ({ kind, at: iso(at) })) });

describe('about how long is left', () => {
  it('starts at the whole run and falls by the minute', () => { expect(REEL_MINUTES.map(r => r[1])).toEqual(['allday_pro', 'midday_pro', 'verify', 'record_public', 'evening_pro', 'allday_public', 'verify_public']); expect(runLeft(run([]), null, m(0)).minutes).toBe(WHOLE); expect(runLeft(run([]), null, m(5)).minutes).toBe(WHOLE - 5); });
  it('asks with the length of the lanes that are missing', () => { expect(runMinutes(ALL, null)).toBe(WHOLE); expect(runMinutes(['record'], null)).toBe(SETUP_MINUTES + 3); expect(runMinutes(ALL, WHOLE * 2)).toBe(WHOLE * 2); });
  it('moves on when a reel is stored, and a skipped one does not hold it up', () => {
    const a = runLeft(run([['allday_free', 20], ['allday_pro', 21]]), null, m(21)); expect(a).toMatchObject({ minutes: WHOLE - SETUP_MINUTES - 11, made: 2, of: 10, over: false });
    const b = runLeft(run([['allday_free', 20], ['allday_pro', 21], ['midday_free', 30], ['midday_pro', 31]]), null, m(31)); expect(b.minutes).toBe(10 + 3 + 9 + 5 + 6); expect(b.made).toBe(4);
  });
  it('never says zero or done while it runs, and says so when it is slow', () => { const x = runLeft(run([['verify_public', 70]]), null, m(400)); expect(x.minutes).toBeGreaterThan(0); expect(x.share).toBeLessThan(1); expect(runLeft(run([]), null, m(60)).over).toBe(true); });
  it('one odd run cannot throw the guess far', () => { expect(runMinutes(ALL, 1)).toBe(WHOLE / 2); expect(runMinutes(ALL, 9999)).toBe(WHOLE * 3); });
});
describe('the framed briefs', () => {
  const ask = (path: string, more = {}) => gateRule('POST', '/sign', new URLSearchParams(), { path, ...more }, '2026-12-18', ['verify', 'allday', 'midday', 'evening', 'record']);
  it("the run's key may store today's two, in the private store only", () => {
    for (const t of ['pro', 'free']) expect(ask(`20261218/${t}.png`)).toMatchObject({ go: 'sign', bucket: 'operator-briefs', kind: null, keep: false });
    expect(ask('20261218/pro.png', { keep: true })).toMatchObject({ keep: true }); expect(ask('captions/20261218.pdf')).toMatchObject({ bucket: 'marketing-reels' });
    for (const p of ['20261217/pro.png', '20261219/pro.png', '20261218/ops.png', '20261218/pro.jpg', 'x/20261218/pro.png', '20261218/../pro.png']) expect([p, ask(p).go]).toEqual([p, 'no']);
  });
  it('framed only, made first, and never able to fail the run', () => { const sh = readFileSync(join(__dirname, '../scripts/run-daily-reels.sh'), 'utf8'), b = readFileSync(join(__dirname, '../scripts/operator-briefs.ts'), 'utf8');
    expect(b).toContain("'--tiers=pro_framed,free_framed'"); expect(sh).toContain('scripts/operator-briefs.ts || true'); expect(sh.indexOf('operator-briefs.ts')).toBeLessThan(sh.indexOf('for KIND')); });
});
describe('L1 on the copy (L1-DELAY-1)', () => {
  const app = readFileSync(join(__dirname, '../console/app.ts'), 'utf8'), f = app.slice(app.indexOf('const todayFree'), app.indexOf('/** A stamp whose'));
  it("only today's All-Day Free reel; a copy sets it, drawing the card only reads it", () => {
    expect(f).toContain("r.kind === 'allday_free' && r.status !== 'archived' && r.date === new Date()"); expect(f).toContain('if (!todayFree(r)) return;');
    expect(app.match(/api\.boardTeaser\(/g)!.length).toBe(1); expect(app.match(/void teaser\([^\n]*mailed, true\)/g)!.length).toBe(1); expect(app).toMatch(/writeText\(text\)\.then\([^\n]*void teaser\([^\n]*true\)/);
  });
});
