/**
 * OPS-12 — operator Free / Pro switch (Ledger work order 2026-12-15 3:40 PM, part B).
 * The server decides; these tests hold the client and the migration to that.
 * The database behaviour itself is checked by supabase/tests/ops12_operator_preview_check.sql after the apply.
 */
import fs from 'fs';
import path from 'path';
import { getOperatorPreview, setOperatorPreview, MemberDataError } from '../lib/memberData';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sql = read('supabase/migrations/2026_12_15_ops12_operator_preview.sql');
const account = read('components/member/MemberAccount.tsx');
const ses = { access_token: 'tok', refresh_token: 'r', expires_at: 0, user_id: 'u', email: 'x@example.com' } as never;
const deps = (status: number, body: unknown, calls: { url: string; init: RequestInit }[] = []) => ({
  url: 'https://db.example', anonKey: 'anon',
  fetch: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return { ok: status < 300, status, json: async () => body } as Response; }) as never,
});

describe('client: asks the server, sends no claim of its own', () => {
  it('state and switch are two server calls carrying only the session and the choice', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    expect(await getOperatorPreview(ses, deps(200, { operator: true, pro: false }, calls))).toEqual({ operator: true, pro: false });
    expect(await setOperatorPreview(ses, true, deps(200, { operator: true, pro: true }, calls))).toEqual({ operator: true, pro: true });
    expect(calls.map(c => c.url)).toEqual(['https://db.example/rest/v1/rpc/operator_preview_state', 'https://db.example/rest/v1/rpc/operator_preview_set']);
    expect(calls[0].init.body).toBe('{}');
    expect(calls[1].init.body).toBe('{"p_pro":true}');                    // no email, no id, no role in the request
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });
  it('a member calling the switch is refused: the refusal surfaces, nothing is assumed', async () => {
    await expect(setOperatorPreview(ses, true, deps(403, { code: '42501' }))).rejects.toEqual(new MemberDataError(403));
  });
});

describe('Account screen: the control is inert without the server\'s yes', () => {
  it('renders only from the server answer operator === true; any failure or other answer leaves it off', () => {
    expect(account).toContain("setOp(o?.operator === true ? o : null); } catch { setOp(null); }");
    expect(account).toContain('{op ? (');
    expect(account.match(/setOp\(/g)!.length).toBe(3);                    // the load (answer, failure) and the switch's answer: no other way to set it
    expect(account).toContain("label: 'Preview as:', free: 'Free', pro: 'Pro'");
  });
  it('names no person, no address and no stored flag; the old triple tap stays gone', () => {
    const member = fs.readdirSync(path.join(__dirname, '..', 'components/member')).map(f => read('components/member/' + f)).join('\n') + read('lib/memberData.ts') + read('lib/memberAuth.ts');
    expect(member).not.toMatch(/tripleTap|onTripleTap|setRole\(|role === 'admin'/);
    expect(account).not.toMatch(/[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.(com|net|org)/);
    expect(account).not.toMatch(/localStorage|AsyncStorage[^;]*operator/i);
  });
});

describe('migration (draft): the list, the rule, the refusal, the counts', () => {
  it('is a draft; the list holds account ids only and is closed to browsers', () => {
    expect(sql).toContain('STATUS: DRAFT — NOT APPLIED');
    const table = /CREATE TABLE IF NOT EXISTS public\.internal_accounts \(([\s\S]*?)\n\);/.exec(sql)![1];
    expect(table).toMatch(/user_id\s+uuid PRIMARY KEY REFERENCES auth\.users/);
    expect(table).not.toMatch(/email|name\b/i);
    expect(sql).toContain('ALTER TABLE public.internal_accounts ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('REVOKE ALL ON public.internal_accounts FROM PUBLIC, anon, authenticated;');
    expect(sql).not.toMatch(/CREATE POLICY/i);
  });
  it('is_pro answers by the preview alone for an operator, and never by a preview row for anyone else', () => {
    const f = /CREATE OR REPLACE FUNCTION public\.is_pro\(p_user uuid\)[\s\S]*?\$\$;/.exec(sql)![0];
    expect(f).toContain("a.kind = 'operator'");
    expect(f).toContain("e.source = 'operator_preview' AND e.status = 'active' AND e.expires_at > now()");
    expect(f).toContain("e.source <> 'operator_preview'");
  });
  it('the switch refuses anyone not listed as an operator, and writes a marked, self-ending row', () => {
    const f = /CREATE OR REPLACE FUNCTION public\.operator_preview_set[\s\S]*?\$\$;/.exec(sql)![0];
    expect(f).toContain("a.user_id = me AND a.kind = 'operator') THEN\n    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';");
    expect(f).toContain("'operator_preview', now(), now() + interval '30 days', 'active', 'operator preview', 'operator-preview'");
    expect(f).not.toMatch(/email/i);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.operator_preview_set(boolean) FROM PUBLIC, anon;');
  });
  it('counts leave out operator and test accounts and preview rows', () => {
    expect(sql).toContain('not exists (select 1 from internal_accounts a where a.user_id = s.user_id)');
    expect(sql).toContain("AND e.source <> 'operator_preview'\n                          AND NOT EXISTS (SELECT 1 FROM public.internal_accounts a WHERE a.user_id = e.user_id)");
  });
});

describe('M5-REVIEW: no classic-app loading phrase reaches a member screen', () => {
  it('every LoadingPhrase in member code names its own phrases', () => {
    const dir = path.join(__dirname, '..', 'components/member');
    for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/<LoadingPhrase[^>]*>/g)) expect(`${f}: ${m[0]}`).toContain('phrases=');
    const copy = read('constants/memberHomeCopy.ts');
    const loading = [...copy.matchAll(/^\s*loading: (\[[^\n]*\]|'[^\n]*'),/gm)].map(m => m[1]);
    expect(loading.length).toBeGreaterThanOrEqual(4);
    for (const l of loading) expect(l).not.toMatch(/oracle|conviction|\bhits?\b|candidates/i);
  });
});

describe('M5-REVIEW (Ledger 2026-12-15 3:59 PM): no screen sends a Free member out of the app', () => {
  const dir = path.join(__dirname, '..', 'components/member');
  it('no member screen navigates the window to the site; Pro-only screens draw the covered state', () => {
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      expect(`${f}: ${/window\.location\.replace\(`?\$\{SEARCH_SITE_ORIGIN/.test(src)}`).toBe(`${f}: false`);
      expect(`${f}: ${/toProPage/.test(src)}`).toBe(`${f}: false`);
    }
    for (const f of ['MemberPatterns.tsx', 'MemberBudget.tsx']) expect(read('components/member/' + f)).toContain('<ProCovered what={COVER_COPY.');
  });
  it('the Pro block: price from the price file, the claim, Facebook; the site door only when it exists; blank blocks, no value', () => {
    const src = read('components/member/ProCovered.tsx');
    expect(src).toContain('price: `Pro is ${PRO_PRICE_DISPLAY}.`');
    expect(src).not.toMatch(/\$\s?\d/);                                    // no typed-in price
    expect(src).toContain('{M.claimButton}');
    expect(src).toContain("facebook: 'Go Pro on Facebook'");
    expect(src).toContain("export const PRO_SITE_CHECKOUT_URL: string = '';");
    expect(src).toContain('{PRO_SITE_CHECKOUT_URL ? (');
    expect(src).not.toMatch(/blurRadius|filter:|BlurView/);                      // covered = blank blocks, never a blurred value
    const covered = /export function ProCovered[\s\S]*?\n}\n/.exec(src)![0];
    expect(covered).not.toMatch(/\{(state|data|picks|rows)\b/);            // it is handed labels only: no value can reach it
  });
});

describe('P0 (Ledger 2026-12-15 4:26 PM): speed and the stray operator file', () => {
  const metro = read('metro.config.js');
  it('P0.4: the member build stands in for the operator client and stops on any other operator file', () => {
    expect(metro).toContain("if (r.filePath === operatorClient) return { type: 'sourceFile', filePath: noOperator };");
    expect(metro).toContain('MEMBER BUILD STOPPED: operator file');
    for (const f of ['lib/supabase.ts', 'lib/edgeFnAuth.ts', 'lib/adminOps.ts', 'lib/proAdmin.ts', 'lib/sitePublish.ts', 'lib/reelRun.ts', 'lib/hitDetection.ts']) expect(metro).toContain(`'${f}'`);
    const stand = read('components/member/NoOperator.ts').replace(/\/\*[\s\S]*?\*\//, '');
    expect(stand).not.toMatch(/functions\/v1|X-Admin|@hm26|fetch\(|AsyncStorage/);   // names no function, header or storage key
    const scan = read('scripts/build-member-web.sh');
    for (const m of ['admin_ops_key', 'functions/v1/admin-ops', 'functions/v1/subscriber-admin', 'functions/v1/pro-admin']) expect(scan).toContain(`"${m}"`);
  });
  it('P0.4: the shared number card reads no record table in the member build', () => {
    expect(metro).toContain("if (r.filePath === bandRates) return { type: 'sourceFile', filePath: noBandRates };");
    expect(read('components/member/NoBandRates.ts').replace(/\/\*[\s\S]*?\*\//, '')).not.toMatch(/fetch|rest\/v1|useQuery/);
  });
  it('P0.1: member fonts are six subset WOFF2 files, never waited for; the logo and background are small files', () => {
    const fonts = read('lib/memberFonts.ts');
    expect((fonts.match(/\.woff2'\)/g) ?? []).length).toBe(6);
    expect(fonts).toContain("display: 'swap'");
    let total = 0;
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'assets/member'))) if (f.endsWith('.woff2')) total += fs.statSync(path.join(__dirname, '..', 'assets/member', f)).size;
    expect(total).toBeLessThan(120 * 1024);
    expect(fs.statSync(path.join(__dirname, '..', 'assets/member/brand-mark.webp')).size).toBeLessThan(10 * 1024);
    expect(fs.statSync(path.join(__dirname, '..', 'assets/member/background.webp')).size).toBeLessThan(60 * 1024);
    expect(read('app/_layout.tsx')).toContain('const fontsLoaded = fontsOk || WEB_MEMBER;');
    expect(read('components/BrandMark.tsx')).toContain("WEB_MEMBER ? require('@/assets/member/brand-mark.webp') : require('@/assets/app-icon.png')");
  });
  it('P0.3: the no-motion build is a trial flag only; the build script never sets it', () => {
    expect(metro).toContain("process.env.MEMBER_TRIAL_NO_MOTION === '1'");
    expect(read('scripts/build-member-web.sh')).not.toContain('MEMBER_TRIAL_NO_MOTION');
    expect(fs.existsSync(path.join(__dirname, '..', '.github/workflows')) ? fs.readdirSync(path.join(__dirname, '..', '.github/workflows')).some(f => read('.github/workflows/' + f).includes('MEMBER_TRIAL_NO_MOTION')) : false).toBe(false);
  });
});
