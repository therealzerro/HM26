/** ORDER PRO-WEEK-1 (Ledger 12/16 10:18 PM). SQL: supabase/tests/pro_week_local_check.sql (34, throwaway Postgres). */
import fs from 'fs';
import path from 'path';
import { isProWeekLastDay, proWeekEndedLine, proWeekHeader } from '@/lib/proWeek';
import { PRO_WEEK_COPY } from '@/constants/proWeekCopy';
import { PRO_PRICE_USD } from '@/constants/proOffer';
import { PRO_WEEK_CAPTION, loginDoorLine } from '@/lib/social/loginDoor';
import { buildBufferTexts } from '@/lib/social/bufferPlan';
import { buildSite } from '../site/build';
import { buildJoin } from '../join/build';
import { lintWords } from '../join/lint';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const MIG = read('supabase/migrations/2026_12_17_pro_week_1.sql');

describe('the member sees dates, never a countdown', () => {
  const until = '2026-12-24T04:00:00Z';   // 11:00 PM ET, Wednesday Dec 23
  it('header line: weekday and date in Eastern time', () => {
    expect(proWeekHeader({ until })).toBe('Pro week: ends Wednesday, Dec 23.');
    expect(proWeekHeader({ ended: until })).toBeNull();
    expect(proWeekHeader(null)).toBeNull();
  });
  it('day 6 = the day before the end date (Eastern), and only then', () => {
    expect(isProWeekLastDay({ until }, '2026-12-22')).toBe(true);
    expect(isProWeekLastDay({ until }, '2026-12-21')).toBe(false);
    expect(isProWeekLastDay({ until }, '2026-12-23')).toBe(false);
    expect(isProWeekLastDay({ ended: until }, '2026-12-22')).toBe(false);
  });
  it('the ended line and the day-6 card: Ledger\'s words, the live price', () => {
    expect(proWeekEndedLine({ ended: until })).toBe('Your Pro week ended Dec 23. Everything you saved is still here.');
    expect(PRO_WEEK_COPY.daySix).toBe(`Your Pro week ends tomorrow. Keep Pro for $${PRO_PRICE_USD.toFixed(2)} a month.`);
  });
  it('no countdown anywhere: no timer, no hours or minutes left', () => {
    for (const f of ['components/member/ProWeek.tsx', 'lib/proWeek.ts', 'constants/proWeekCopy.ts']) {
      const s = read(f);
      expect(s).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
      expect(s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).not.toMatch(/\b(hours?|minutes?|seconds?|left|countdown)\b/i);
    }
  });
  it('the Facebook door is the existing Pro link', () => {
    expect(read('components/member/ProWeek.tsx')).toContain('Linking.openURL(SOCIAL_PRO_URL)');
  });
});

describe('the server: once per account, only in the window, never Facebook, roster, operator or test accounts', () => {
  it('once per account, ever: a unique index over every status', () => {
    expect(MIG).toContain("CREATE UNIQUE INDEX IF NOT EXISTS pro_entitlements_one_trial ON public.pro_entitlements (user_id) WHERE source = 'trial';");
    expect(MIG).toContain("ON CONFLICT (user_id) WHERE source = 'trial' DO NOTHING");
  });
  it('the grant refuses outside the window, internal accounts and anyone with Pro now, before it writes', () => {
    const g = MIG.slice(MIG.indexOf('FUNCTION public.member_trial_grant'), MIG.indexOf('-- 5.'));
    const ins = g.indexOf('INSERT INTO public.pro_entitlements');
    for (const rule of ['now() >= o.starts_at AND now() < o.ends_at', 'public.internal_accounts a WHERE a.user_id = me', 'public.is_pro(me)']) {
      expect(g.indexOf(rule)).toBeGreaterThan(0);
      expect(g.indexOf(rule)).toBeLessThan(ins);
    }
    expect(g).toContain("now() + interval '7 days'");
    expect(g).not.toMatch(/UPDATE|DELETE/);
  });
  it('member_access grants after the roster step, and only adds the pro_week key', () => {
    const a = MIG.slice(MIG.indexOf('CREATE OR REPLACE FUNCTION public.member_access()'), MIG.indexOf('-- 7. Console'));
    expect(a.indexOf('member_roster_pro()')).toBeLessThan(a.indexOf('member_trial_grant()'));
    expect(a).toContain("'pro_week', public.member_pro_week()");
  });
  it('the window closes 7 days later at 11:59 PM ET; one row; the console needs a reason and logs', () => {
    expect(MIG).toContain("+ 7) + time '23:59') AT TIME ZONE 'America/New_York')");
    expect(MIG).toContain('CHECK (id = 1)');
    expect(MIG).toContain("RAISE EXCEPTION 'A reason is required.'");
    expect(MIG).toMatch(/INSERT INTO public\.operator_log[\s\S]*'pro_week'/);
  });
  it('the payments draft keeps trial in the source list, so applying it later cannot drop it', () => {
    expect(read('supabase/migrations/2026_12_16_ops13c_console_payments.sql')).toContain("'pass', 'trial'");
  });
  it('console-pro maps both actions; counts only', () => {
    const fn = read('supabase/functions/console-pro/index.ts');
    expect(fn).toMatch(/pro_week: \(\) => \['console_pro_week'/);
    expect(fn).toMatch(/pro_week_set: b => .*'console_pro_week_set'/);
  });
});

describe('site and join page: the first door while the window is open, word lists clean', () => {
  it('site: "Get 7 days of Pro free" first, to sign-in, with the plain line; back to today\'s words when closed', () => {
    for (const open of [false, true]) {
      const r = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), proWeek: { open, ends_at: null } });
      expect(r.findings).toEqual([]);
      const home = r.files['index.html'];
      const doors = home.match(/<div class="wd">.*?<\/div>/)![0];
      if (open) {
        expect(doors.indexOf('Get 7 days of Pro free')).toBeGreaterThan(-1);
        // A3: the six are a text link under the one button now
        expect(home.indexOf('Get 7 days of Pro free')).toBeLessThan(home.indexOf(`<p class="wl small"><a href="#board">See today's six free</a></p>`));
        expect(home).toContain('No card. Ends by itself after 7 days.');
      } else {
        expect(home).not.toContain('Get 7 days of Pro free');
        expect(home).not.toContain('Ends by itself');
      }
    }
  });
  it('join: "Get 7 days of everything free" to /login/, the plain line; no "Pro" on the page', () => {
    for (const open of [false, true]) {
      const r = buildJoin({ proWeek: open });
      expect(r.findings.filter(f => f.file === 'index.html')).toEqual([]);
      const page = r.files['index.html'];
      expect(page.includes('<a class="btn" href="/login/">Get 7 days of everything free</a>')).toBe(open);
      expect(page.includes('No card. Ends by itself after 7 days.')).toBe(open);
    }
    // "card" stays banned in any other sentence on the join host
    expect(lintWords('x.html', 'Use any card you like.').some(f => f.rule === 'no-payment')).toBe(true);
  });
});

describe('Facebook: one line, only with the switch on', () => {
  it('reels (REEL-WEB-02): the last card carries the offer line only while the window is open, read when the plates are drawn; closed on any error', () => {
    const { endCardLines } = require('../scripts/reel-web-tail');
    expect(endCardLines(true)).toEqual(['THE WEB APP IS OPEN', 'hitmasterzk.com', 'SIGN IN FREE', '7 DAYS OF PRO FREE']);
    expect(endCardLines(false)).toEqual(['THE WEB APP IS OPEN', 'hitmasterzk.com', 'SIGN IN FREE']);
    expect(read('scripts/reel-web-tail.ts')).toContain("process.env.REEL_PRO_WEEK !== '0' && await proWeekOpenNow()");
    const r = read('scripts/reel-web-line.ts');
    expect(r).toMatch(/catch \{ return false; \}/);
    // the plates are drawn only when the switch is on (or the preview flag)
    expect(r).toContain('export const webLineOn = (): boolean => FB_SITE_LINK_LIVE || WEB_LINE_PREVIEW;');
    expect(r).toContain('if (!webLineOn()) return;');
  });
  it('the line, only while the window is open, and only with the switch', () => {
    expect(PRO_WEEK_CAPTION).toBe('The web app is open. 7 days of everything, free.');
    expect(loginDoorLine('fb_page', false, true)).toBeNull();
    expect(loginDoorLine('fb_page', true, true)).toMatch(/^The web app is open\. 7 days of everything, free\. https:\/\//);
    expect(loginDoorLine('fb_page', true, false)).toMatch(/^See the HitMaster Web App\. Log in now\./);
  });
  it('caption lint: the words pass; the first comment fails only on the join-link lid, exactly as today\'s line does', () => {
    const r = { kind: 'verify_public', reel_date: '2026-12-17', caption: PRO_WEEK_CAPTION };
    expect(buildBufferTexts(r, { freeGroupUrl: 'https://www.facebook.com/groups/3851453614997541' }, '2026-12-17', false).lint.fb).toEqual({ ok: true, problems: [] });
    const withWeek = buildBufferTexts({ ...r, caption: 'x' }, { proWeekOpen: true }, '2026-12-17', true).lint.firstComment!.problems;
    const today = buildBufferTexts({ ...r, caption: 'x' }, { proWeekOpen: false }, '2026-12-17', true).lint.firstComment!.problems;
    expect(withWeek).toEqual(today);
  });
});

// ── Ledger 12/16 11:02 PM, Part A (joins PRO-WEEK-1) ─────────────────────────────────────────────
import { coveredN, openLine, noResult } from '../site/render';
import { partTime } from '../site/drawTimes';
import { isProWeekFirstDay } from '@/lib/proWeek';
import { PLAIN_HELP_LINE, PLAIN_JOIN_LINE, PLAIN_PRO_LINE, PRO_WEEK_TIMELINE } from '@/constants/plainLines';

describe('Part A', () => {
  it('A1: the covered count and the open line come from one figure and always agree', () => {
    const shown = (straightRanks: number[]) => ({ final: false, matches: straightRanks.map(rank => ({ match_type: 'straight', rank })) }) as never;
    expect(coveredN(null)).toBe(5);
    expect(openLine(5)).toBe('One is open; your email opens the other five.');
    expect(coveredN(shown([3]))).toBe(4);
    expect(openLine(coveredN(shown([3])))).toBe('Two are open; your email opens the other four.');
    expect(coveredN(shown([1]))).toBe(5);   // #1 is open anyway
    expect(read('site/render.ts')).not.toContain('your email opens the other five.`');
  });
  it('A2: an empty cell never says "Not on record" for today or yesterday', () => {
    const ctx = { today: '2026-12-17' };
    const two = Object.keys(require('../site/drawTimes').DRAW_TIMES).find(c => partTime(c, 'evening', '2026-12-17'))!;
    expect(noResult(ctx, { code: two }, '2026-12-17', 'evening')).toMatch(/^Draws at /);
    expect(noResult(ctx, { code: 'TX' }, '2026-12-17', 'evening')).toBe('Result coming');   // four draws a day: no one time
    expect(noResult(ctx, { code: two }, '2026-12-16', 'evening')).toBe('Result coming');
    expect(noResult(ctx, { code: two }, '2026-12-15', 'evening')).toBe('Not on record');
  });
  it('A3: one filled button on the home first screen and above a state page\'s results; "Log in" is a text link', () => {
    for (const open of [false, true]) {
      const r = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), samples: true, proWeek: { open, ends_at: null } });
      const home = r.files['index.html'];
      expect((home.slice(0, home.indexOf('<main')).match(/class="btn"/g) ?? []).length).toBe(1);
      const st = r.files['florida/index.html'];
      expect((st.slice(0, st.indexOf('id="rs"')).match(/class="btn"/g) ?? []).length).toBe(1);
      expect(home).toMatch(/<p class="wl small"><a [^>]*>(Log in free|See today's six free)<\/a><\/p>/);
    }
  });
  it('A4: the plain lines, small, UNDER the button, on every Pro offer', () => {
    expect(PLAIN_PRO_LINE).toBe('Pro keeps your records and tracks your numbers. It does not make any number likelier to draw.');
    expect(PLAIN_HELP_LINE).toBe('18+. Play responsibly. Help: 1-800-GAMBLER.');
    const pc = read('components/member/ProCovered.tsx'), pw = read('components/member/ProWeek.tsx');
    expect(pc.indexOf('<PlainLines />')).toBeGreaterThan(pc.indexOf('{PRO_COPY.facebook}'));
    expect(pw.indexOf('<PlainLines />')).toBeGreaterThan(pw.indexOf('{W.daySixButton}'));
    const home = buildSite({ fixtures: path.join(__dirname, '..', 'site', 'fixtures', 'sample.json'), proWeek: { open: true, ends_at: null } }).files['index.html'];
    expect(home.indexOf(PLAIN_PRO_LINE)).toBeGreaterThan(home.indexOf('Get 7 days of Pro free'));
    expect(home).toContain('href="https://www.ncpgambling.org/"');
    const join = buildJoin({ proWeek: true });
    expect(join.findings.filter(f => f.file === 'index.html')).toEqual([]);
    expect(join.files['index.html'].indexOf(PLAIN_JOIN_LINE)).toBeGreaterThan(join.files['index.html'].indexOf('Get 7 days of everything free'));
    expect(lintWords('x.html', 'Play anything you like.').length).toBeGreaterThan(0);   // "Play" stays banned outside the ruled sentence
  });
  it('A5: the Pro week timeline, in the report\'s words, on the first day (Home) and while it runs (My account)', () => {
    expect(PRO_WEEK_TIMELINE.join(' ')).toBe('Today: every Pro tool opens. Day 6: we remind you. Day 7: Pro ends by itself. No card, nothing to cancel.');
    const until = '2026-12-24T04:59:00Z';   // 7 calendar days (Ledger 11:57 PM): day 1 Thu Dec 17, ends day 7 Wed Dec 23, 11:59 PM ET
    expect(isProWeekFirstDay({ until }, '2026-12-17')).toBe(true);
    expect(isProWeekFirstDay({ until }, '2026-12-16')).toBe(false);
    expect(isProWeekFirstDay({ until }, '2026-12-18')).toBe(false);
    expect(isProWeekLastDay({ until }, '2026-12-22')).toBe(true);   // day 6, the reminder
    expect(read('supabase/migrations/2026_12_17_pro_week_calendar_days.sql')).toMatch(/::date \+ 6\) \+ time '23:59'\) AT TIME ZONE 'America\/New_York'/);
    expect(read('components/member/MemberHome.tsx')).toContain('<ProWeekTimeline todayEt={state.access.today_et}');
    expect(read('components/member/MemberAccount.tsx')).toContain('<ProWeekTimeline inset={0} />');
  });
});
