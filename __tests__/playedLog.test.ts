/**
 * WEB-2 section 4: the Played log (plan accepted by Ledger 12/16 7:06 PM with change 2: plays close at the bet cutoff).
 * The SQL itself is checked on a throwaway Postgres: sh scripts/sqlcheck/run.sh (supabase/tests/played_log_local_check.sql, 34 checks).
 */
import fs from 'fs';
import path from 'path';
import { DRAW_TIMES } from '@/site/drawTimes';
import { PLAY_COPY, nextOpenSlot, playDigits, playTotals, playsByState, slotOpen, type Play, type PlaySlot, type TickerPlay } from '@/lib/memberPlays';
import { tickerLines, type TickerAsk } from '@/lib/memberTicker';
import { PRO_ORIGINS } from '@/lib/memberCount';
import { COPY } from '@/console/copy';
import { REACHES } from '@/lib/ladder';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const MIG = read('supabase/migrations/2026_12_17_web2_s4_played_log.sql');

describe('Played log: the close (change 2)', () => {
  it('the fallback closes are Ledger\'s rule, recomputed from the draw times on file', () => {
    // 12:00 PM / 6:00 PM ET, or the earliest known draw time for that slot in any state, whichever is earlier (Eastern, December)
    const OFF: Record<string, number> = { 'America/New_York': 0, 'America/Detroit': 0, 'America/Indiana/Indianapolis': 0, 'America/Chicago': -60, 'America/Denver': -120, 'America/Boise': -120, 'America/Los_Angeles': -180 };
    const et: number[] = [];
    for (const d of Object.values(DRAW_TIMES)) { expect(Object.keys(OFF)).toContain(d.clock); for (const x of d.draws) et.push(x.min - OFF[d.clock]); }
    const mid = Math.min(12 * 60, ...et.filter(m => m < 16 * 60)), eve = Math.min(18 * 60, ...et.filter(m => m >= 16 * 60));
    const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    expect([hm(mid), hm(eve)]).toEqual(['11:00', '18:00']);
    expect(MIG).toContain(`CASE WHEN p_session = 'midday' THEN TIME '${hm(mid)}' ELSE TIME '${hm(eve)}' END`);
  });
  it('the close is the bet cutoff (the earliest in that part of the day), never the result', () => {
    expect(MIG).toMatch(/play_close_at[\s\S]*COALESCE\(min\(c\.cutoff_et\)/);
    expect(MIG).toMatch(/IF now\(\) >= v_close THEN RAISE EXCEPTION/);
    expect(MIG).toMatch(/IF now\(\) >= v_old\.close_at THEN RAISE EXCEPTION 'This play is closed and can no longer be changed\.'/);
    expect(MIG).toMatch(/IF now\(\) >= v_close THEN RAISE EXCEPTION 'This play is closed and stays on your log\.'/);
    expect(MIG).toContain('CHECK (created_at < close_at AND updated_at < close_at)');
    // nothing closes a play on a result
    const save = MIG.slice(MIG.indexOf('FUNCTION public.member_play_save'), MIG.indexOf('FUNCTION public.member_play_delete'));
    expect(save).not.toMatch(/histories/);
  });
  it('only plays logged before close reach the ticker', () => {
    const t = MIG.slice(MIG.indexOf('FUNCTION public.ticker_plays'), MIG.indexOf('FUNCTION public.console_plays'));
    expect(t).toContain('p.created_at < p.close_at AND p.updated_at < p.close_at');
    expect(t).toContain('p.close_at = public.play_close_at(p.draw_date, p.jurisdiction, p.session)');
    expect(t).toContain('f.share_plays');
    expect(t).toContain('NOT public.is_internal_account(p.user_id)');
    expect(t).not.toMatch(/user_id\s*(,|AS|$)|email|amount/i);
  });
});

describe('Played log: storage', () => {
  it('no grade column and no money field; graded on read', () => {
    const table = MIG.slice(MIG.indexOf('CREATE TABLE IF NOT EXISTS public.member_plays'), MIG.indexOf('CREATE UNIQUE INDEX'));
    expect(table).not.toMatch(/\bgrade\b|price|amount|stake|cents|dollar|payout/i);
    expect(MIG).toMatch(/FUNCTION public\.member_plays[\s\S]*public\.play_grade\(/);
  });
  it('CTA-2 item 2: every signed-in member writes (the ladder migration takes the Pro rule out and puts the 7 days in); nothing is open to the public key; the inner functions are the server\'s', () => {
    const L = read('supabase/migrations/2026_12_17_cta2_ladder.sql');
    for (const f of ['member_play_save(', 'member_play_delete(', 'member_plays(']) { const b = L.slice(L.indexOf(`FUNCTION public.${f}`)); const body = b.slice(0, b.indexOf('$f$;')); expect(body).not.toContain('is_pro'); expect(body).toContain('auth.uid()'); }
    expect(L).toContain('p.draw_date BETWEEN greatest(p_from, public.member_log_from()) AND p_to');
    expect(MIG).toContain('REVOKE ALL ON public.member_plays FROM PUBLIC, anon, authenticated;');
    const grantAuth = MIG.slice(MIG.indexOf('GRANT EXECUTE ON FUNCTION public.member_play_slots'), MIG.indexOf('TO authenticated, service_role;'));
    expect(grantAuth).not.toMatch(/play_close_at|play_draw_refusal|play_grade|console_plays/);
    expect(MIG).not.toMatch(/TO[^;]*\banon\b/);
  });
  it('the moments that open the Pro sheet are counted and labelled (CTA-2 item 3)', () => {
    for (const r of REACHES) { expect(PRO_ORIGINS).toContain(r); expect(COPY.members.origin[r]).toBeTruthy(); }
    expect(PRO_ORIGINS as readonly string[]).not.toContain('played');
  });
});

describe('Played log: the app', () => {
  const now = Date.parse('2026-12-17T15:00:00Z');
  const slot = (d: string, s: 'midday' | 'evening', close: string, open = true): PlaySlot => ({ draw_date: d, session: s, close_at: close, open, refusal: null });
  it('three digits only', () => {
    expect(playDigits('045')).toBe('045');
    expect(playDigits(' 045 ')).toBe('045');
    for (const x of ['45', '0455', '4a5', '']) expect(playDigits(x)).toBeNull();
  });
  it('the next open draw, in order; a close that passed on this device counts as closed', () => {
    const slots = [slot('2026-12-18', 'evening', '2026-12-18T23:00:00Z'), slot('2026-12-17', 'midday', '2026-12-17T16:00:00Z'), slot('2026-12-17', 'evening', '2026-12-17T23:00:00Z'), slot('2026-12-18', 'midday', '2026-12-18T16:00:00Z')];
    expect(nextOpenSlot(slots, now)).toMatchObject({ draw_date: '2026-12-17', session: 'midday' });
    expect(nextOpenSlot(slots, Date.parse('2026-12-17T16:00:00Z'))).toMatchObject({ draw_date: '2026-12-17', session: 'evening' });
    expect(slotOpen(slot('2026-12-17', 'midday', '2026-12-17T14:59:59Z'), now)).toBe(false);
    expect(slotOpen(slot('2026-12-17', 'midday', '2026-12-17T16:00:00Z', false), now)).toBe(false);
    expect(nextOpenSlot([], now)).toBeNull();
  });
  it('the member\'s own totals and the by-state view', () => {
    const p = (j: string, grade: Play['grade']): Play => ({ id: j + grade, digits: '123', kind: 'straight', jurisdiction: j, session: 'evening', draw_date: '2026-12-10', source: 'typed', close_at: '', open: false, grade, results: [], created_at: '' });
    const plays = [p('FL', 'straight'), p('FL', 'none'), p('GA', 'any_order'), p('GA', 'pending'), p('GA', 'none')];
    expect(playTotals(plays)).toEqual({ n: 5, straight: 1, anyOrder: 1 });
    expect(playsByState(plays).map(x => [x.code, x.n, x.matched])).toEqual([['GA', 3, 1], ['FL', 2, 1]]);
  });
  it('words: no money, no win, hit or luck; a match is "Your played number matched."', () => {
    const text = JSON.stringify(PLAY_COPY) + read('components/member/PlaySheet.tsx').replace(/\/\*[\s\S]*?\*\//g, '') + read('components/member/MemberPlays.tsx').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(text).not.toMatch(/\$\s?\d|\bdollars?\b|\bodds\b|\bwin(s|ner|ning)?\b|\bhits?\b|\bluck(y)?\b|jackpot|guarantee|\bbet(s|ting)?\b|\bpayout\b/i);
    expect(PLAY_COPY.matched).toBe('Your played number matched.');
  });
  it('CTA-2 item 2: the button logs a play for every member; it never opens the Pro sheet', () => {
    const t = read('components/member/PlaySheet.tsx');
    expect(t).toContain('onPress={() => setOpen(true)}'); expect(t).not.toMatch(/useProSheet|useReach|\bpro\b *\?/);
    expect(read('components/member/MemberNumber.tsx')).toContain('<PlayedButton digits={digits} source="signal"');
    expect(read('components/member/MemberNumbers.tsx')).toContain('<PlayedButton digits={item.combo} source="number_book"');
  });
  it('member-only route; never on the site, the join page or an email', () => {
    expect(fs.existsSync(path.join(root, 'app/(member)/my-plays.tsx'))).toBe(true);
    expect(read('app/(member)/_layout.tsx')).toContain("'my-plays'");
    for (const dir of ['site', 'join']) for (const f of fs.readdirSync(path.join(root, dir), { recursive: true }) as string[])
      if (/\.(ts|tsx|html)$/.test(f) && !f.includes('dist')) expect([f, /memberPlays|PLAY_COPY|my-plays|ticker_plays/.test(read(path.join(dir, f)))]).toEqual([f, false]);
  });
});

describe('Played log: ticker line 6', () => {
  const base: TickerAsk = { pro: false, today: '2026-12-17', now: Date.parse('2026-12-17T15:00:00Z'), matches: [], boards: [], times: [], home: null, results: [], triples: [], triplesCovered: 0 };
  const tp = (o: Partial<TickerPlay>): TickerPlay => ({ tag: 'a1', digits: '312', grade: 'straight', jurisdiction: 'FL', session: 'evening', draw_date: '2026-12-16', ...o });
  const lines = (a: Partial<TickerAsk>) => tickerLines({ ...base, ...a }).filter(l => l.key.startsWith('p|'));
  it('a shared match shows as Member ••tag with the draw and the number; the door is that day\'s results, Free and Pro', () => {
    // two more real lines (a number drawn in two states yesterday, and the next moment), so the ticker runs at all
    const r = (j: string) => ({ date_et: '2026-12-16', jurisdiction: j, game: null, session: 'midday' as const, result_digits: '111', comboset_sorted: '111' });
    const l = lines({ plays: [tp({})], results: [r('GA'), r('TX')] });
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ tone: 'straight', lead: 'PLAYED NUMBER', door: { to: '/results/all?date=2026-12-16' } });
    expect(l[0].text).toMatch(/^Member ••a1 · Florida .+ · 312 · Dec 16$/);
  });
  it('at most two; exact order first; no line for no match, a bad tag or an old day; Pro opens that day\'s results', () => {
    const l = lines({ pro: true, plays: [tp({ grade: 'any_order', digits: '123' }), tp({ digits: '456' }), tp({ digits: '789' }), tp({ grade: 'none' as never, digits: '000' }), tp({ tag: 'zz!', digits: '111' }), tp({ draw_date: '2026-12-10', digits: '222' })] });
    expect(l.map(x => x.tone)).toEqual(['straight', 'straight']);
    expect(l[0].door).toEqual({ to: '/results/all?date=2026-12-16' });
    expect(JSON.stringify(l)).not.toMatch(/000|111|222/);
  });
});
