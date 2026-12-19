/** OPEN-TIMES-1 sections 4, 5 and 7, the emails: one clock, and a wait that is taken up again. */
import fs from 'fs';
import path from 'path';
import { wakeMail } from '../supabase/functions/_shared/mailWake';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sql = (f: string) => read(`supabase/migrations/${f}`).replace(/--.*/g, '');

describe('L1 at the later of the Free opening and ten minutes after the copy', () => {
  it('reads the opening from the one clock and types no time', () => {
    const m = sql('2026_12_19_open_times_mail.sql');
    expect(m).toContain("greatest(now() + interval '10 minutes', public.board_opens_at(v_day, 'allday', 'free'))");
    expect(m).not.toMatch(/time '\d|\d:\d\d|cron|pg_net|http_post/i);
  });
  it('a broken wait is taken up by a page call, only with a ticket from the database, and never fails the page', async () => {
    const asked: string[] = []; const real = globalThis.fetch;
    const go = async (ticket: unknown) => { asked.length = 0; globalThis.fetch = (async (u: string) => { asked.push(u.split('/').pop()!); return new Response(JSON.stringify(ticket), { status: u.endsWith('list-mail') ? 202 : 200 }); }) as never; return wakeMail('http://x', 'k'); };
    expect([await go(null), [...asked]]).toEqual([false, ['list_mail_teaser_lost']]);
    expect([await go('t'), [...asked]]).toEqual([true, ['list_mail_teaser_lost', 'list-mail']]);
    globalThis.fetch = (async () => { throw new Error('down'); }) as never; expect(await wakeMail('http://x', 'k')).toBe(false);
    globalThis.fetch = real;
    const board = read('supabase/functions/site-board/index.ts');
    expect(board.indexOf("error: 'limited'")).toBeLessThan(board.indexOf('afterAnswer(wakeMail('));   // only a caller under the hourly limit
  });
});
