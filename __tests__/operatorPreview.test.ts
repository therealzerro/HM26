/**
 * OPS-12 — operator Free / Pro switch (Ledger work order 2026-12-15 3:40 PM, part B).
 * The server decides; these tests hold the client and the migration to that.
 * The database behaviour itself is checked by supabase/tests/ops12_operator_preview_check.sql after the apply.
 */
import fs from 'fs';
import path from 'path';
import { consoleUrl, getOperatorPreview, setOperatorPreview, MemberDataError } from '../lib/memberData';
import { PRO_PRICE_USD } from '../constants/proOffer';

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

const dir = path.join(__dirname, '..', 'components/member');
describe('M5-REVIEW (Ledger 2026-12-15 3:59 PM): no screen sends a Free member out of the app', () => {
  it('no member screen navigates the window to the site; Pro-only screens draw the covered state', () => {
    for (const f of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      expect(`${f}: ${/window\.location\.replace\(`?\$\{SEARCH_SITE_ORIGIN/.test(src)}`).toBe(`${f}: false`);
      expect(`${f}: ${/toProPage/.test(src)}`).toBe(`${f}: false`);
    }
    for (const f of ['MemberPatterns.tsx', 'MemberBudget.tsx']) expect(read('components/member/' + f)).toMatch(/<ProCovered origin="(patterns|budget)" what=\{COVER_COPY\./);
  });
});

describe('P2 (Ledger 2026-12-15 4:26 PM): one Pro block, the covered states', () => {
  const src = read('components/member/ProCovered.tsx');
  const code = (f: string) => read('components/member/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  it('2.1 the block: ruled lines, price from the price file, Facebook is the gold primary, the claim is a text button, the ruled foot', () => {
    for (const l of ['lines: PRO_LADDER_LINES,',
      "facebook: PAY_COPY.main", "site: PAY_COPY.crypto", "claim: 'Subscribed with a different email? Ask for Pro'", 'foot: C.scoreNote']) expect(src).toContain(l);   // PAY-2
    expect(src).toContain('price: PRO_PRICE_DISPLAY,');
    expect(src).toContain('perDay: `about ${Math.round((PRO_PRICE_USD / 30) * 100)} cents a day`');
    expect(Math.round((PRO_PRICE_USD / 30) * 100)).toBe(17);                 // "about 17 cents a day" at today's price
    expect(src).not.toMatch(/\$\s?\d/);                                       // no typed-in price
    const block = /export function ProBlock[\s\S]*?\n}\n/.exec(src)![0];
    expect(block.indexOf('PRO_COPY.facebook')).toBeLessThan(block.indexOf('PRO_COPY.claim'));   // Facebook first
    expect(block).toMatch(/s\.btnGold\]}>\s*<Text[^>]*>\{top \? top\.button : PRO_COPY\.facebook\}/);            // gold primary
    expect(block).toMatch(/s\.textBtn[\s\S]{0,80}>\s*<Text style=\{s\.textBtnText\}>\{PRO_COPY\.claim\}/); // the claim is never the primary
    expect(fs.readFileSync(path.join(__dirname, '..', 'constants', 'proOffer.ts'), 'utf8')).toContain("export const PRO_SITE_CHECKOUT_URL: string = '';");   // PAY-2: moved to the one Pro-link file
    expect(src).toContain('const crypto = cryptoUrl(PRO_SITE_CHECKOUT_URL);');   // PAY-2: shown only while payments are live
    expect(src).toContain('{crypto ? (');
  });
  it('2.2 covered = blank blocks drawn from nothing; no value is handed in', () => {
    expect(src).not.toMatch(/blurRadius|filter:|BlurView/);
    for (const name of ['CoveredRow', 'CoveredBoard', 'ProCovered']) {
      const fn = new RegExp(`export function ${name}[\\s\\S]*?\\n}\\n`).exec(src)![0];
      expect(fn).not.toMatch(/\{(state|data|picks|rows|pick|digits)\b/);
    }
  });
  it('2.3 the six places each use the one pattern', () => {
    expect(code('Opening.tsx')).toContain('title={C.board[scope]} origin="board"');   // OPEN-TIMES-1: one covered board for every screen
    for (const f of ['MemberHome.tsx', 'MemberSlates.tsx']) { expect(code(f)).toContain('<ClosedBoard st={board}'); expect(code(f)).toContain('<PlanPill pro={pro} />'); }
    expect(code('MemberNumber.tsx')).toContain('<CoveredRow origin="pairs" line={PRO_COPY.where.pairs} />');
    expect(code('MemberRecord.tsx')).toContain('<CoveredRow origin="record" line={PRO_COPY.where.record} />');
    expect(code('MemberCheck.tsx')).toContain('<CoveredRow origin="check" line={PRO_COPY.where.check} />');
    expect(code('MemberAccount.tsx')).toContain('<ProBlock origin="account" />');
    for (const l of ["boardHead: 'Open to Pro now'", "boardMidday: `Opens to Free at ${FREE_TIME.midday} Eastern`", "boardEvening: `Opens to Free at ${FREE_TIME.evening} tomorrow`",
      "pairs: 'How often each pair was drawn'", "check: 'Full history'", "pillFree: 'Free · See Pro'", "pillPro: 'Pro'"]) expect(src).toContain(l);
  });
  it('2.1 / 2.7: no "See Pro" button and no link to the Pro page are left; the sheet opens only from a tap handler', () => {
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.tsx'))) {
      const c = code(f);
      // LAUNCH-1 4b (Ledger 2026-12-16) orders one "See Pro" button on the graded-board card; Slates' last-board banner carries the same one. Nowhere else.
      const graded = ['ProSaw.tsx', 'MemberSlates.tsx'].includes(f);
      expect(`${f}: ${(graded ? /proGateBtn|\/pro\/`|\/pro\/'/ : /C\.seePro|proGateBtn|\/pro\/`|\/pro\/'/).test(c)}`).toBe(`${f}: false`);
      for (const m of c.matchAll(/\{C\.seePro\}/g)) expect(c.slice(Math.max(0, m.index! - 520), m.index!)).toMatch(/<TouchableOpacity accessibilityRole="button" onPress=\{(onSeePro|\(\) => openPro\('board'\))\}/);
      expect(c).not.toMatch(/useEffect\([^)]*openPro\(/);
      // open(...) of the sheet appears only inside an onPress
      for (const m of c.matchAll(/[^.\w]open\('(board|pairs|patterns|budget|record|check|pill|account|more)'\)/g)) expect(c.slice(Math.max(0, m.index! - 40), m.index!)).toMatch(/on(Press|SeePro)=\{\(\) =>\s*$/);   // onSeePro is the card's button, pressed
      expect(c).not.toMatch(/setTimeout\([^)]*open\(|useEffect\([^)]*open\('/);
    }
    expect(code('ProCovered.tsx')).not.toMatch(/countdown|only \{?n\}? left|so close|almost|hurry|last chance/i);   // comments aside

  });
  it('2.4 the quiet line is on every open board for Free and is not tied to a match', () => {
    for (const f of ['MemberHome.tsx', 'MemberSlates.tsx']) {
      const c = code(f); const at = c.indexOf('PRO_COPY.where.boardAfter');
      expect(at).toBeGreaterThan(0);
      expect(c.slice(at - 120, at)).not.toMatch(/match|hit/i);
    }
  });
  it('2.6 Check a number: Save to Number Book is the primary button after an answer', () => {
    const c = code('MemberCheck.tsx');
    expect(c.indexOf('{saved ?? C.sheet.save}')).toBeGreaterThan(0);
    expect(c.indexOf('{saved ?? C.sheet.save}')).toBeLessThan(c.indexOf('{K.share}'));
  });
});

describe('P3 (Ledger 2026-12-15 4:26 PM): brand', () => {
  const pics = ['anchor-frame.webp', 'anchor-crop.webp', 'helmet.webp', 'learn-receipts.webp', 'learn-cadence.webp'];
  it('3.9 added pictures are WebP and under 150 KB in total', () => {
    const total = pics.reduce((n, f) => n + fs.statSync(path.join(__dirname, '..', 'assets/member', f)).size, 0);
    expect(total).toBeLessThan(150 * 1024);
    for (const f of pics) expect(fs.readFileSync(path.join(__dirname, '..', 'assets/member', f)).subarray(8, 12).toString()).toBe('WEBP');
  });
  it('3.1 covered boards sit inside the Pro Brief frame; 3.2 the anchor is on the empty states, a failed load and the not-found page', () => {
    expect(read('components/member/ProCovered.tsx')).toMatch(/<AnchorFrame>[\s\S]*accessibilityLabel=\{\[[^\n]*PRO_COPY\.covered\][^\n]*\}[\s\S]*<\/AnchorFrame>/);
    for (const f of ['MemberNumbers.tsx', 'parts.tsx']) expect(read('components/member/' + f)).toContain('<AnchorCrop');
    expect(read('components/member/MemberSlates.tsx')).toMatch(/<EmptyAnchor title=\{[^}]*S\.noneYet\}/);
    expect(read('app/+not-found.tsx')).toMatch(/if \(WEB_MEMBER\) \{[\s\S]*<EmptyAnchor title=\{C\.notFoundTitle\}/);
  });
  // PROFILE-1 (Ledger 12/17 2:35 AM) replaces the helmet with the member's own photo, or initials on a color when there is none.
  it('3.3 the profile picture is the member\'s photo or initials: no trophy, cup or medal as a profile or status image', () => {
    const a = read('components/member/MemberAccount.tsx');
    expect(a).toContain('<Avatar session={session} url={photo}'); expect(a).toContain('<PhotoButtons session={session}');   // WEBAPP-UI-3 item 3
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.tsx'))) expect(`${f}: ${/🏆|🏅|🎖|Trophy|Medal\b/.test(read('components/member/' + f))}`).toBe(`${f}: false`);
  });
  it('3.4 the bolt is the loading mark; the build writes the home-screen icon', () => {
    for (const f of ['MemberCheck.tsx', 'MemberDraws.tsx', 'MemberFrequency.tsx', 'MemberPatterns.tsx', 'MemberReplay.tsx']) { const c = read('components/member/' + f); expect(c).toContain('<BoltLoader'); expect(c).not.toContain('<ActivityIndicator'); }
    const b = read('scripts/build-member-web.sh');
    expect(b).toContain('apple-touch-icon'); expect(b).toContain('manifest.webmanifest'); expect(b).toContain('assets/member/icon-180.png');
  });
  it('3.5 the stamp presses in once a day, in the member build only, and stands still under reduced motion', () => {
    const h = read('lib/memberStamp.ts'); const css = read('lib/memberWebCss.ts');
    expect(h).toContain("if (!WEB_MEMBER || Platform.OS !== 'web'"); expect(h).toContain("window.localStorage.getItem(STAMP_KEY) === today) return;");
    expect(css).toContain('[data-hm="press"]{animation:hm-press'); expect(css).toContain('[data-hm="bolt"]{animation:hm-bolt');
    expect(css.indexOf('prefers-reduced-motion')).toBeGreaterThan(css.indexOf('hm-press'));      // the reduced-motion rule comes last and wins
    expect(read('lib/memberStamp.ts')).not.toMatch(/require\(|assets\//);                       // no picture reaches the phone app through the shared card
  });
  it('3.6 Account and Slates "More" rows use line icons, not system emoji', () => {
    const a = read('components/member/MemberAccount.tsx'); const sl = read('components/member/MemberSlates.tsx');
    expect(a.slice(a.indexOf('const acct:'), a.indexOf('];', a.indexOf('const acct:')))).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const m of a.matchAll(/navRow\(([^,]+),/g)) expect(m[1]).not.toMatch(/\p{Extended_Pictographic}/u);
    const more = sl.slice(sl.indexOf("{tab === 'more' && ("), sl.indexOf('{/* Slate display controls'));
    expect(more).not.toMatch(/\p{Extended_Pictographic}/u); expect(more.match(/\{action\(</g)!.length).toBe(3);
  });
  it('3.7 the sign-in page (AUTH-ID-1): night page, helmet, wordmark, the record line, six covered tiles, the label; no board number', () => {
    const { MEMBER_COPY } = require('../constants/memberCopy'); const { VERBATIM } = require('../site/lint');
    expect(MEMBER_COPY.canonical).toBe(VERBATIM.claim);
    const shell = read('components/member/SignInPage.tsx'); const page = read('app/sign-in.tsx');
    expect(shell).toContain("PAPER = '#0A0A14'"); expect(shell).toContain('<Helmet size={36} />'); expect(shell).toContain('HitMaster ZK6');
    expect(shell).toContain('{MEMBER_COPY.since}'); expect(shell).toContain('<CoveredSix />'); expect(page).toContain("tag={creating ? 'new' : 'signin'}");
    expect(page + shell).not.toMatch(/getBoards|BoardRow|posted_order|SlatePosterCard/);
  });
  it('3.8 a Learn topic gets a header picture only where a panel fits, and the topic exists', () => {
    const l = read('components/member/MemberLearn.tsx'); const { HOME_COPY } = require('../constants/memberHomeCopy');
    const keys = [...l.matchAll(/^  '([^']+)': \{ key: '(\w+)'/gm)].map(m => [m[1], m[2]]);
    expect(keys).toEqual([['When each board opens', 'cadence'], ['How a board is graded', 'receipts']]);
    for (const [h] of keys) expect(HOME_COPY.learn.some((t: { h: string }) => t.h === h)).toBe(true);
  });
});

describe('Ledger 2026-12-15 5:48 PM rulings', () => {
  it('no member control opens the site: no member screen names the site origin or opens a site link', () => {
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.tsx'))) {
      const c = read('components/member/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // The two legal pages (Privacy, Terms) are the only site links left, on Account. Flagged to Ledger 12/15; not ruled.
      const uses = [...c.matchAll(/\$\{SEARCH_SITE_ORIGIN\}([^`]*)`/g)].map(m => m[1]);
      expect(`${f}: ${uses.join(',')}`).toBe(`${f}: ${f === 'MemberAccount.tsx' ? '/privacy/,/terms/' : ''}`);
    }
    for (const f of ['MemberNumber.tsx', 'MemberCheck.tsx']) expect(read('components/member/' + f)).toMatch(/go\(`\/draws\?n=\$\{(res\.)?digits\}`\)/);
    const d = read('components/member/MemberDraws.tsx');
    expect(d).toContain("addDays(a.today_et, -29)");                               // the last 30 days
    expect(d).toContain('getNumberDraws(ses, digits)');                              // CTA-2 item 2: the server's own search, with the ladder's limits
    expect(d).toContain('<CoveredRow reach="search_state" label={D.everyTitle} line={PRO_COPY.where.check} />');
    expect(d).not.toMatch(/fetchFromSupabase|rest\/v1/);                           // through the member function only
  });
  it('the Appearance line names the selected option, with no "Always"; the quiet line is on Midday and Evening only', () => {
    expect(read('constants/memberHomeCopy.ts')).toContain("followDevice: 'Follows your device',");
    expect(read('constants/memberHomeCopy.ts')).not.toMatch(/always: 'Always/);
    expect(read('components/member/MemberAccount.tsx')).toContain('<Segmented testID="appearance"')   /* WEBAPP-UI-3 item 5 */;
    for (const f of ['MemberHome.tsx', 'MemberSlates.tsx']) {
      const c = read('components/member/' + f);
      for (const m of c.matchAll(/PRO_COPY\.where\.boardAfter/g)) expect(c.slice(m.index! - 260, m.index!)).toContain("scope !== 'allday'");
    }
  });
});

describe('P1 (Ledger 2026-12-15 4:26 PM): defects', () => {
  const code = (f: string) => read('components/member/' + f);
  it('1.3 no unfinished-work line; 1.4 no-match days; 1.12 the four labels', () => {
    expect(read('constants/memberHomeCopy.ts')).not.toMatch(/not on the web yet|pairsSoon/);
    expect(code('MemberNumber.tsx')).not.toContain('pairsSoon');
    expect(read('constants/memberHomeCopy.ts')).toContain("noMatch: 'No match'");
    expect(code('MemberRecord.tsx')).toContain('{R.noMatch}');
    for (const l of ["observed: 'Times drawn'", "orders: 'Orders it was drawn in'", "streams: 'States it was drawn in'", "appearances: 'Each draw, by date'"]) expect(read('constants/memberHomeCopy.ts')).toContain(l);
  });
  it('1.8 one date style: no member screen shows a raw date or cuts one with slice', () => {
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.tsx'))) {
      const c = code(f);
      expect(`${f}: ${/\.slice\(5\)\}|>\{(g\.)?date\}<|>\{a\.date\}</.test(c)}`).toBe(`${f}: false`);
    }
    expect(read('lib/memberData.ts')).toContain("export const fmtShort = (date: string): string =>");
  });
  it('1.1 the match stamp has its own row on the number sheet; 1.5 the board switch is on every Slates tab; 1.7 the 44 px rule is installed', () => {
    const n = code('MemberNumber.tsx');
    expect(n.indexOf('style={s.hitStampWrap}')).toBeLessThan(n.indexOf('<View style={s.hero}>'));
    expect(n).not.toMatch(/hitStampWrap: \{ position: 'absolute'/);
    expect(code('MemberSlates.tsx')).not.toMatch(/\{tab === 'picks' && \(\s*<View style=\{s\.scopeBigRowWrap\}>/);
    expect(read('lib/memberWebCss.ts')).toContain('min-width:44px;min-height:44px');
    expect(read('app/_layout.tsx')).toContain('if (WEB_MEMBER) installMemberWebCss();');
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
  it('P0.1: member fonts are three subset WOFF2 files (six until SPEED-01 step D), never waited for; the logo and background are small files', () => {
    const fonts = read('lib/memberFonts.ts');
    expect((fonts.match(/\.woff2'\)/g) ?? []).length).toBe(3);
    expect(fonts).toContain("display: 'swap'");
    let total = 0;
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'assets/member'))) if (f.endsWith('.woff2')) total += fs.statSync(path.join(__dirname, '..', 'assets/member', f)).size;
    expect(total).toBeLessThan(80 * 1024);
    expect(fs.statSync(path.join(__dirname, '..', 'assets/member/brand-mark.webp')).size).toBeLessThan(10 * 1024);
    expect(fs.statSync(path.join(__dirname, '..', 'assets/member/background.webp')).size).toBeLessThan(60 * 1024);
    expect(read('app/_layout.tsx')).toContain('const fontsLoaded = fontsOk || WEB_MEMBER;');
    expect(read('components/BrandMark.tsx')).toContain("WEB_MEMBER ? require('@/assets/member/brand-mark.webp') : require('@/assets/app-icon.png')");
  });
  it('P0.3 (approved 4:49 PM): the member web build drops the animation and gesture packages; only the member build', () => {
    expect(metro).toContain("process.env.MEMBER_KEEP_MOTION !== '1' && /^(react-native-gesture-handler|react-native-reanimated|react-native-worklets)");
    expect(metro.indexOf('MEMBER_KEEP_MOTION')).toBeGreaterThan(metro.indexOf("if (process.env.EXPO_PUBLIC_WEB_MEMBER !== '1') {"));   // inside the member-build branch
    const layout = read('app/(member)/_layout.tsx');
    expect(layout).toContain("prefers-reduced-motion: reduce");
    expect(layout).toContain("animation: REDUCED ? 'none' : 'fade'");
  });
});

describe('the operator door (step 4.3)', () => {
  const door = read('supabase/migrations/2026_12_16_operator_door.sql');
  it('opens only an https address, and only from the operator\'s own answer', () => {
    expect(consoleUrl({ operator: true, console: 'https://console.example' })).toBe('https://console.example');
    for (const o of [null, { operator: false, console: 'https://console.example' }, { operator: true }, { operator: true, console: null }, { operator: true, console: 'javascript:alert(1)' }, { operator: true, console: 'http://console.example' }, { operator: true, console: 'https://console.example/x?y=1' }])
      expect(consoleUrl(o as never)).toBeNull();
  });
  it('the row is drawn for the operator only, says so until there is an address, and no address is in the files', () => {
    expect(account).toContain("none: 'Console not set up yet'");
    expect(account).toMatch(/\{op \? \(\s*<TouchableOpacity accessibilityRole="link" accessibilityState=\{\{ disabled: !door \}\}/);
    for (const f of [account, door, read('lib/memberData.ts')]) expect(f).not.toMatch(/https:\/\/[a-z0-9.-]*(pages\.dev|workers\.dev)/i);
    expect(door).toContain("ELSE jsonb_build_object('operator', false)");
  });
});
