/** OPS-15 C: the switches. SQL: supabase/tests/switches_local_check.sql (18, throwaway Postgres). */
import fs from 'fs';
import path from 'path';
import { DOORS, SENT_LIMIT as SERVER_LIMIT, SITE_HOST, SWITCHES, launchChecks, IMPORT_PROOF_DAYS } from '../supabase/functions/_shared/switches';
import { DOORS as CLI_DOORS, SENT_LIMIT } from '../scripts/launch-switch';
import { SEARCH_SITE_HOST } from '../constants/searchSite';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const MIG = read('supabase/migrations/2026_12_17_ops15c_switches.sql');
const page = (body: string, status = 200, url = '') => Promise.resolve({ status, url, text: () => Promise.resolve(body) } as unknown as Response);
const allOurs: typeof fetch = (u) => page(String(u).includes('join.') ? 'data-ep="/login-link"' : String(u).includes('app.') ? 'id="root"' : 'HitMaster', 200, String(u));
const none: typeof fetch = () => Promise.reject(new Error('no answer'));
const facts = { linksToday: 10, linkArrived: true, catalogSize: 0, importProofDays: 0 };

describe('switches: one list, one check', () => {
  it('the switches Ledger named, in order, the same in the table', () => {
    expect(SWITCHES.map(s => s.key)).toEqual(['fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_p1', 'mail_l1', 'mail_f1', 'mail_g1', 'import_write']);
    expect(read('supabase/migrations/2026_12_19_gift_pro.sql')).toMatch(/CHECK \(key IN \([^)]*'mail_g1'/);
    expect(read('supabase/migrations/2026_12_18_mail_switches.sql')).toContain("CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'mail_l1', 'mail_f1', 'import_write'))");
    expect(MIG).toContain("CHECK (key IN ('fb_site_link', 'join_link', 'payments', 'list_mail', 'import_write'))");
    for (const s of SWITCHES) expect(s.does.length).toBeGreaterThan(10);
  });
  it('the doors and the limit are the same as npm run launch:check', () => {
    expect(SITE_HOST).toBe(SEARCH_SITE_HOST);
    expect(DOORS.map(d => [d.url, d.has])).toEqual(CLI_DOORS.map(d => [d.url, d.has]));
    expect(SERVER_LIMIT).toBe(SENT_LIMIT);
  });
  it('fb_site_link passes only with all three doors ours, a link arrived and links under the limit', async () => {
    expect((await launchChecks('fb_site_link', facts, allOurs)).every(l => l.ok)).toBe(true);
    expect((await launchChecks('fb_site_link', facts, none)).filter(l => !l.ok)).toHaveLength(3);
    expect((await launchChecks('fb_site_link', { ...facts, linkArrived: false }, allOurs)).some(l => !l.ok)).toBe(true);
    expect((await launchChecks('fb_site_link', { ...facts, linksToday: SENT_LIMIT }, allOurs)).some(l => !l.ok)).toBe(true);
    expect((await launchChecks('fb_site_link', { ...facts, linksToday: null }, allOurs)).some(l => !l.ok)).toBe(true);
  });
  it('a door that sends the visitor elsewhere or is not our page fails', async () => {
    const elsewhere: typeof fetch = () => page('data-ep="/login-link"', 200, 'https://parked.example/');
    expect((await launchChecks('join_link', facts, elsewhere))[0].ok).toBe(false);
    expect((await launchChecks('join_link', facts, () => page('parked')))[0].ok).toBe(false);
    expect((await launchChecks('join_link', facts, allOurs))[0].ok).toBe(true);
  });
  it('payments waits for a catalog; import write waits for three proven days', async () => {
    expect((await launchChecks('payments', facts, none))[0].ok).toBe(false);
    expect((await launchChecks('payments', { ...facts, catalogSize: 1 }, none))[0].ok).toBe(true);
    expect(IMPORT_PROOF_DAYS).toBe(0);
    expect((await launchChecks('import_write', { ...facts, importProofDays: 3 }, none))[0].ok).toBe(true);
  });
});

describe('MAIL-SWITCHES-1: list mail, L1 and F1', () => {
  const ok = async (k: Parameters<typeof launchChecks>[0], f: object) => (await launchChecks(k, { ...facts, ...f }, none)).every(l => l.ok);
  it('list mail needs a test of R1 and R2; each daily email needs its own test and list mail on; unknown = refused', async () => {
    expect(await ok('list_mail', {})).toBe(false); expect(await ok('list_mail', { mailTested: { R1: true } })).toBe(false); expect(await ok('list_mail', { mailTested: { R1: true, R2: true } })).toBe(true);
    for (const [k, id] of [['mail_p1', 'P1'], ['mail_l1', 'L1'], ['mail_f1', 'F1']] as const) {
      expect(await ok(k, { mailTested: { [id]: true } })).toBe(false); expect(await ok(k, { listMailOn: true, mailTested: { R1: true, R2: true } })).toBe(false);
      expect(await ok(k, { listMailOn: true, mailTested: { [id]: true } })).toBe(true);
    }
  });
  it('each names what it sends, asks for the typed word, and takes effect at once', () => {
    for (const k of ['list_mail', 'mail_p1', 'mail_l1', 'mail_f1']) { const s = SWITCHES.find(x => x.key === k)!; expect(s.once).toBeTruthy(); expect(s.read).toBe('run'); }
    expect(SWITCHES.find(x => x.key === 'list_mail')!.does).toContain('It sends nothing by itself.');
  });
});

describe('switches: server rules', () => {
  const fn = read('supabase/functions/console-pro/index.ts');
  it('all off; no client key reads or writes the table; every change has a reason and a log row', () => {
    expect(MIG).toMatch(/is_on\s+boolean NOT NULL DEFAULT false/);
    expect(MIG).toContain('REVOKE ALL ON public.operator_switches FROM PUBLIC, anon, authenticated;');
    expect(MIG).toContain("IF length(trim(coalesce(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'A reason is required.'");
    expect(MIG).toContain("'switch_changed'");
    expect(MIG).toContain("IF p_on AND p_checked IS NOT TRUE THEN RAISE EXCEPTION");
  });
  it('console-pro: the operator check runs before any door is opened; a turn-on runs the check and a failure is refused', () => {
    const sw = fn.slice(fn.indexOf('async function switches'), fn.indexOf('const FUNCTIONS'));
    expect(sw.indexOf("rpc('console_switches'")).toBeLessThan(sw.indexOf('launchChecks('));
    expect(sw).toContain("if (lines.some(l => !l.ok)) return json(422");
    expect(sw).toContain('p_checked: b.on');
    expect(fn.indexOf("return await switches(user.id")).toBeGreaterThan(fn.indexOf('secondFactorRefusal('));
  });
  it('order-confirm needs both the code lid and the server switch, before reading the body', () => {
    const f = read('supabase/functions/order-confirm/index.ts');
    expect(f.indexOf('if (!(await paymentsSwitchOn())) return answer(404')).toBeGreaterThan(0);
    expect(f.indexOf('if (!(await paymentsSwitchOn())) return answer(404')).toBeLessThan(f.indexOf('req.arrayBuffer'));
    expect(f).toMatch(/catch \{ return false; \}/);
  });
  it('the build-time switches say "next publish"; the plan for the reel rig is written', () => {
    expect(SWITCHES.filter(s => s.read === 'build').map(s => s.key)).toEqual(['fb_site_link', 'join_link']);
    expect(read('console/copy.ts')).toContain('takes effect at the next publish');
    expect(read('docs/plans/OPS15C_SWITCH_READERS.md')).toMatch(/Reel rig/);
  });
});
