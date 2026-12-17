/**
 * ONTIME-1 step 2 (Ledger 12/17 3:55 PM and 4:35 PM, on the operator's words): on time = visible in the app before the draw
 * closed; Facebook time never counts. One test decides, on the server. No fixed clock time is said of a board already posted.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..'), read = (f: string) => readFileSync(join(root, f), 'utf8');
const between = (t: string, a: string, b: string) => t.slice(t.indexOf(a), t.indexOf(b, t.indexOf(a)));
const M = 'supabase/migrations/', draft = read(M + '2026_12_17_ontime1.sql');

describe('the draft migration', () => {
  it('is a draft, and writes the operator\'s definition on the rule', () => {
    expect(draft).toMatch(/DRAFT: not applied/);
    for (const f of ['board_before_draw(timestamptz, date, text, text)', 'board_after_draw(date, date)'])
      expect(draft).toMatch(new RegExp(`COMMENT ON FUNCTION public\\.${f.replace(/[()]/g, '\\$&')} IS 'On time for a draw = the board was visible in the app, to the members entitled to it, before that draw closed[^']*Facebook posting or hand-off time never counts`));
    expect(draft).not.toMatch(/CREATE (OR REPLACE )?FUNCTION public\.board_(before|after)_draw/);   // the rule's body is not touched
    expect(draft).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE|ALTER TABLE)\b/);                     // reads only: no stored grade or board changes
  });
  it('console_today is the applied function with one change: the late mark asks the one rule', () => {
    const was = read(M + '2026_12_17_ops15b_console_today.sql'), cut = (t: string) => between(t, 'CREATE OR REPLACE FUNCTION public.console_today', 'GRANT EXECUTE ON FUNCTION public.console_today');
    const a = cut(was).split('\n'), b = cut(draft).split('\n'), gone = a.filter(l => !b.includes(l)), came = b.filter(l => !a.includes(l));
    expect(gone.join('\n')).toMatch(/h\.created_at < b\.set_at/); expect(gone).toHaveLength(4);
    expect(came).toHaveLength(3); expect(came.join('\n')).toMatch(/LEFT JOIN public\.board_after_draw\(v_today, v_today\) l ON l\.scope = b\.scope/);
    expect(cut(draft)).not.toMatch(/h\.created_at < b\.set_at/);
  });
  it('member_board_times is the applied function less the older test', () => {
    const cut = (t: string) => between(t, 'DROP FUNCTION public.member_board_times();', 'GRANT EXECUTE ON FUNCTION public.member_board_times()');
    const a = cut(read(M + '2026_12_16_late_boards_after_draw.sql')).split('\n'), b = cut(draft).split('\n');
    expect(b.filter(l => !a.includes(l))).toEqual(['RETURNS TABLE (slate_date date, scope text, board_set_at timestamptz,']);
    expect(a.filter(l => !b.includes(l)).join('\n')).toMatch(/after_results boolean[\s\S]*h\.created_at < w\.board_set_at/); expect(cut(draft)).not.toMatch(/after_results|public\.histories/);
  });
  it('its check runs on the rule as applied, not on a copy that drifted', () => {
    const copy = read('supabase/tests/ontime1_local_rule.sql');
    expect(copy).toContain(between(read(M + '2026_12_16_late_boards_after_draw.sql'), 'CREATE FUNCTION public.board_before_draw', 'CREATE FUNCTION public.board_after_draw'));
    expect(copy).toContain(between(read(M + '2026_12_16_late_boards_counted.sql'), 'CREATE OR REPLACE FUNCTION public.board_after_draw', 'CREATE OR REPLACE FUNCTION public.member_record_counts'));
  });
});

describe('one test, and it is the server\'s', () => {
  it('no screen file carries the first-stored-result test', () => {
    for (const f of ['lib/memberMatch.ts', 'lib/memberData.ts', 'lib/phoneMemberRows.ts', 'lib/phoneMember.ts', 'lib/memberTicker.ts', 'lib/memberTriple.ts', 'scripts/member-sample.ts', 'console/today.ts']) expect(read(f)).not.toMatch(/after_results/);
  });
  it('the hand-off alerts stay a reminder: they read no board time and no draw, and nothing of the record reads them', () => {
    expect(read('lib/postingAlert.ts')).not.toMatch(/board_after_draw|board_set_at|onTime|member_board_times|histories/);
    for (const f of ['lib/memberMatch.ts', 'site/render.ts', 'site/data.ts', 'lib/boardImage.ts']) expect(read(f)).not.toMatch(/postingAlert|handed_off|posted_at/);
  });
  it('"As Pro saw it" and the site\'s graded board stay strict: on time for every draw the board covers', () => {
    expect(read('lib/memberMatch.ts')).toMatch(/return !t\.after_draw && !t\.late_draws\?\.length;/);
    expect(read('lib/memberMatch.ts')).toMatch(/scopes\.every\(scope => onTime\(\{ slate_date: d, scope \}, times\)\)/);
  });
});

describe('no fixed clock time is said of a board already posted (a plain schedule line may stay)', () => {
  const PAST = /(posted to Pro|Pro saw it|Pro had (it|them|this|all)|Pro read (it|them)|Open to Pro since|have had [^.']* since|uncovered|covered in here|on the board)[^.'`\n]{0,60}\b8:30/i;
  it.each(['lib/memberMatch.ts', 'lib/memberTicker.ts', 'constants/memberHomeCopy.ts', 'constants/tripleCopy.ts', 'components/member/ProCovered.tsx', 'site/render.ts', 'scripts/reel-captions.ts', 'scripts/render-captions-pdf.ts', 'lib/social/briefWebApp.ts', 'lib/leadEmail.ts'])('%s', f => {
    const hits = read(f).split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l) && PAST.test(l) && !/Tomorrow's boards|tomorrow's boards/.test(l));
    expect(hits).toEqual([]);
  });
  it('reels: plain "before the draw", never "hours" (Ledger 12/17 5:40 PM, check 3)', () => {
    for (const f of ['scripts/reel-captions.ts', 'scripts/render-captions-pdf.ts']) { expect(read(f)).not.toMatch(/hours before/i); expect(read(f)).toMatch(/uncovered,? before (the draw|it drew|they drew)/); }
  });
  it('site: "were posted this morning" only when the build can see today\'s Midday and Evening boards (check 4)', () => {
    const t = read('site/render.ts');
    expect(t).toMatch(/const bothPosted = \(\['midday', 'evening'\] as const\)\.every\(sc => ctx\.data\.boards\.some\(b => b\.slate_date === ctx\.today && b\.scope === sc\)\);/);
    expect(t).toContain("${bothPosted ? `<h2>${AFTER.proH}</h2>` : ''}<p>${AFTER.proP}</p>");
  });
  it('the app says "before the draws" where it said 8:30 AM', () => {
    expect(read('lib/memberMatch.ts')).toContain('Posted to Pro before the draws.');
    expect(read('lib/memberTicker.ts')).toContain('posted to Pro before the draws');
    expect(read('components/member/ProCovered.tsx')).toMatch(/boardAfter: 'Posted to Pro before the draws\.'/);
  });
  it('"before the draws" under an open board is shown only of an on-time board', () => {
    for (const f of ['MemberHome', 'MemberSlates', 'Wide']) { const t = read(`components/member/${f}.tsx`); expect((t.match(/PRO_COPY\.where\.boardAfter/g) ?? []).length).toBeGreaterThan(0); expect(t).toMatch(/onTime\([^)]*, times\) === true/); }
  });
});
