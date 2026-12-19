/** REEL-ORDER-1 (the operator, 12/19): one list for the run, the console and the time left. Track Record every day. The banners' words. */
import { execFileSync } from 'child_process'; import { createHash } from 'crypto'; import { existsSync, readFileSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
import { laneOf, opensLine, REEL_ORDER, reelRank, RUN_STEPS } from '../constants/reelOrder';
import { REEL_KIND_AUDIENCE } from '../constants/reelKinds';
import { LANE_KINDS } from '../supabase/functions/_shared/reelGate';
import { CLEARANCE } from '../scripts/panel-config';
import { panelWordFaults } from '../scripts/reel-panels';
const root = join(__dirname, '..'), read = (p: string) => readFileSync(join(root, p), 'utf8');
const sh = (args: string[], env: Record<string, string> = {}) => execFileSync('bash', [join(root, 'scripts/run-daily-reels.sh'), ...args], { env: { PATH: process.env.PATH!, HOME: tmpdir(), ...env } as unknown as NodeJS.ProcessEnv, stdio: 'pipe' }).toString().trim();

describe('the order', () => {
  it('is the order he posts them, with every kind once and the same-day one last', () => {
    expect(REEL_ORDER.map(r => r.kind)).toEqual(['allday_free', 'allday_pro', 'midday_free', 'midday_pro', 'verify', 'record_public', 'evening_free', 'evening_pro', 'allday_public', 'verify_public', 'verify_midday']);
    expect(REEL_ORDER.map(r => r.kind).sort()).toEqual(Object.keys(REEL_KIND_AUDIENCE).sort()); expect(reelRank('something new')).toBe(REEL_ORDER.length);
  });
  it('the run builds in that order, and no kind falls out of it', () => {
    expect(sh(['--plan'])).toBe('order: allday midday verify record evening allday_public verify_public'); expect(RUN_STEPS).not.toContain('verify_midday');
    for (const s of RUN_STEPS) { expect(read('scripts/run-daily-reels.sh')).toMatch(new RegExp(`^    ([a-z_]+\\|)*${s}(\\|[a-z_]+)*\\) +run_`, 'm')); for (const r of REEL_ORDER.filter(x => x.step === s)) expect([r.kind, LANE_KINDS[laneOf(s)].includes(r.kind as never)]).toEqual([r.kind, true]); }
  });
  it('a run for one lane makes that lane alone, and a run for all of them still makes `verify`', () => {
    const go = (l: string) => sh(['--plan'], { HM26_REEL_LANES: l }); expect(go('record')).toBe('order: record'); expect(go('verify')).toBe('order: verify verify_public'); expect(go('verify_midday')).toBe('order: verify_midday');
    expect(go('verify allday midday evening record')).toBe('order: allday midday verify record evening allday_public verify_public'); expect(() => go('verify_public')).toThrow();
  });
  it('Free is stored before Pro, the console lists by it, and one failure stops nothing', () => {
    expect(read('scripts/publish-reels.ts')).toContain('reelRank('); expect(read('console/app.ts')).toContain('reelRank(x.kind) - reelRank(y.kind)'); expect(read('scripts/run-daily-reels.sh')).toContain('continuing with the next kind');
  });
});
describe('Track Record every day', () => {
  const s = read('scripts/run-daily-reels.sh'), fn = s.slice(s.indexOf('run_record() {'), s.indexOf('\n}\n', s.indexOf('run_record() {')) + 3);
  const run = (out: string, rc: number) => execFileSync('bash', ['-c', `note() { echo "NOTE|$1|$2|$3"; }\nnpm() { printf '%s\\n' "$SAY"; return ${rc}; }\n${fn}\nrun_record; echo "RC $?"`], { env: { ...process.env, SAY: out }, stdio: 'pipe' }).toString();
  it('every path to it allows a day when all 30 matched, and there is no button for it', () => {
    expect(JSON.parse(read('package.json')).scripts['reel:record']).toContain('render-record-body.ts --allow-all-matched && '); expect(fn).toContain('npm run reel:record');
    for (const f of ['console/app.ts', 'console/live.ts', 'supabase/functions/console-pro/index.ts', '.github/workflows/reels-assemble.yml']) expect(read(f)).not.toMatch(/all.?matched|record_start|recordStart/i);
  });
  it("a check that stops it gives its own reason, and the rest of the run goes on", () => {
    expect(run('fine', 0)).toContain('NOTE|record_public|built|');
    const bad = run('working\nABORT(record): COUNT GATE | 29 gold tiles, 30 days\nnpm error code 1', 1); expect(bad).toContain('NOTE|record_public|skipped|ABORT(record): COUNT GATE / 29 gold tiles, 30 days'); expect(bad).toContain('RC 0');
    expect(run('a crash', 7)).toContain('it did not build (exit 7)'); expect(s).not.toContain('30 of 30 needs');
  });
  it('the other checks are still there', () => { const r = read('scripts/render-record-body.ts') + read('scripts/assemble-record-reel.ts'); for (const w of ['THREE-DIGIT ASSERT', 'COUNT GATE']) expect(r).toContain(w); expect(r.match(/ABORT\(/g)!.length).toBeGreaterThan(6); });
});
describe('the words on a banner', () => {
  it('every banner passes the word check, and its picture is the one that was looked at', () => {
    for (const [file, c] of Object.entries(CLEARANCE)) { expect([file, panelWordFaults(c.words).filter(f => !(c.known ?? []).some(k => f.endsWith(`(${k})`)))]).toEqual([file, []]); const p = join(root, 'assets/marketing/panels', file); if (existsSync(p)) expect([file, createHash('sha256').update(readFileSync(p)).digest('hex')]).toEqual([file, c.sha256]); }
  });
  it('one banner waits for new artwork (RANKED), and the coverage banner says what its picture says', () => { expect(Object.entries(CLEARANCE).filter(([, c]) => c.known).map(([f, c]) => [f, c.known])).toEqual([['panel_app.png', ['no-ranked']]]); expect(CLEARANCE['panel_coverage.png'].words[1]).toBe('39 TRACKED FEEDS · 42 STATES & PROVINCES'); });
  it('OPEN-TIMES-1: a card says when its board opens to the people it is for; a reel of results says nothing', () => {
    const n = (k: string) => opensLine(k)?.replace(/\u00a0/g, ' ') ?? null;
    expect(REEL_ORDER.map(r => n(r.kind))).toEqual(['opens 9:30 AM', 'opens 8:30 AM', 'opens 5:00 PM', 'opens 8:30 AM', null, null, 'opens 9:30 AM next day', 'opens 8:30 AM', 'opens 9:30 AM', null, null]);
    expect(read('console/app.ts')).toContain('opensLine(r.kind)');
  });
  it('"every morning" cannot come back', () => { expect(panelWordFaults(['SIX SIGNALS. EVERY MORNING.'])).not.toEqual([]); expect(panelWordFaults([])).not.toEqual([]); expect(panelWordFaults(['SIX SIGNALS A DAY.'])).toEqual([]); });
});
