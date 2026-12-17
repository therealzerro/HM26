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
        expect(doors.indexOf('Get 7 days of Pro free')).toBeLessThan(doors.indexOf("See today's six free"));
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
  it('reels: the end card\'s last line swaps only while the window is open, read when the plates are drawn; closed on any error', () => {
    const { REEL_CARD_PRO_WEEK, REEL_CARD_LINES } = require('../constants/searchSite');
    expect(REEL_CARD_PRO_WEEK).toBe('7 DAYS OF EVERYTHING, FREE');
    expect(REEL_CARD_LINES[2]).toBe('LOG IN FREE');
    const r = read('scripts/reel-web-line.ts');
    expect(r).toContain("await proWeekOpenNow()) ? REEL_CARD_PRO_WEEK : REEL_CARD_LINES[2]");
    expect(r).toMatch(/catch \{ return false; \}/);
    // the plates are drawn only when webLine() runs, which is only with FB_SITE_LINK_LIVE (or the preview flag)
    expect(r).toContain('if (!FB_SITE_LINK_LIVE && !WEB_LINE_PREVIEW) return null;');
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
    const withWeek = buildBufferTexts({ ...r, caption: 'x' }, { proWeekOpen: true }, '2026-12-17', true).lint.firstComment.problems;
    const today = buildBufferTexts({ ...r, caption: 'x' }, { proWeekOpen: false }, '2026-12-17', true).lint.firstComment.problems;
    expect(withWeek).toEqual(today);
  });
});
