/** CTA-2 item 9. The server's rules: supabase/tests/cta2_invites_local_check.sql (29, throwaway Postgres). */
import fs from 'fs';
import path from 'path';
import { boardPicture, wrapWords } from '@/lib/boardImage';
import { INVITE_COPY, inviteLink } from '@/lib/memberInvite';
import { requestSignInLink, type Deps } from '@/lib/memberAuth';
import { safeSrc } from '@/lib/webMember';
import type { BoardRow, MatchRow } from '@/lib/memberData';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const D = '2026-12-10', NOW = Date.parse('2026-12-12T18:00:00Z');
const boards = ['580', '471', '233', '904', '126', '835'].map((p, i) => ({ slate_date: D, scope: 'midday', rank: i + 1, posted_order: p }) as unknown as BoardRow);
const m = (rank: number, posted: string, type: 'straight' | 'box', st: string) => ({ slate_date: D, scope: 'midday', rank, posted_order: posted, match_type: type, jurisdiction: st, session: 'midday', result_digits: posted }) as unknown as MatchRow;
const rows = { boards, matches: [m(1, '580', 'box', 'FL'), m(1, '580', 'box', 'GA'), m(2, '471', 'straight', 'NJ')], results: [{ date_et: D, session: 'midday' as const }], times: [] };

describe('the shareable board', () => {
  it('holds the whole board, every stamp with its state, the date and the site', () => {
    const p = boardPicture('midday', D, rows, NOW)!;
    expect(p.tiles.map(t => t.digits)).toEqual(['580', '471', '233', '904', '126', '835']);
    expect(p.tiles.map(t => t.type)).toEqual(['box', 'straight', null, null, null, null]);
    expect(p.lines).toHaveLength(2);
    expect(p.lines.find(l => l.digits === '580')!.places).toMatch(/Florida.*Georgia/);
    expect(p.site).toBe('hitmasterzk.com');
    expect(JSON.stringify(p)).not.toMatch(/\b\d+ (match|of)/i);   // no total
  });
  it('a board with no match is drawn too, whole', () => { const p = boardPicture('midday', D, { ...rows, matches: [] }, NOW)!; expect(p.tiles).toHaveLength(6); expect(p.lines).toEqual([]); });
  it('no picture: not graded, late, times unknown, not whole, not open to everyone', () => {
    expect(boardPicture('midday', D, { ...rows, results: [] }, NOW)).toBeNull();
    const late = [{ slate_date: D, scope: 'midday' as const, board_set_at: `${D}T20:00:00Z`, after_results: true, after_draw: true, late_draws: ['FL|midday'] }] as never;
    expect(boardPicture('midday', D, { ...rows, times: late }, NOW)).toBeNull();
    expect(boardPicture('midday', D, { ...rows, times: null }, NOW)).toBeNull();
    expect(boardPicture('midday', D, { ...rows, boards: boards.slice(0, 5) }, NOW)).toBeNull();
    expect(boardPicture('midday', D, rows, Date.parse(`${D}T13:00:00Z`))).toBeNull();
  });
  it('wraps long state lists and drops no word', () => { const t = 'Florida Midday, Georgia Midday, Ohio Midday'; const l = wrapWords(t, 16, x => x.length); expect(l.length).toBeGreaterThan(1); expect(l.join(' ')).toBe(t); });
});

describe('the invite link', () => {
  it('is the sign-in page with the tag, and the tag fits the sign-up source rule', () => {
    expect(inviteLink('https://app.example', 'inv_ab12cd34')).toBe('https://app.example/sign-in?mode=create&src=inv_ab12cd34');
    expect(safeSrc('inv_ab12cd34')).toBe('inv_ab12cd34'); expect(safeSrc('<x>')).toBeNull(); expect(safeSrc(['a'])).toBeNull();
  });
  it('rides on the sign-up request, and only when there is one', async () => {
    const sent: any[] = [];
    const d = { url: 'https://x.test', anonKey: 'k', fetch: async (_: string, o: any) => { sent.push(JSON.parse(o.body)); return { ok: true, status: 200 }; } } as unknown as Deps;
    await requestSignInLink('a@b.co', 'x', d, null, 'inv_ab12cd34'); await requestSignInLink('a@b.co', 'x', d, null, null);
    expect(sent[0].data).toEqual({ src: 'inv_ab12cd34' }); expect(sent[1].data).toBeUndefined();
  });
  it('is never tied to plays or matches, and the limit is said', () => {
    const sql = read('supabase/migrations/2026_12_17_cta2_invites.sql').replace(/--.*/g, '');
    const fns = sql.slice(sql.indexOf('FUNCTION public.member_free_months_start'), sql.indexOf('FUNCTION public.console_invites'));
    expect(fns).not.toMatch(/member_plays|play_grade|adaptive_tracking|histories/);
    expect(fns).toContain('< 12 THEN'); expect(INVITE_COPY.limit).toMatch(/12 free months/);
    expect(fns).toContain('v_n >= 3'); expect(INVITE_COPY.body).toMatch(/3 separate days/);
  });
});
