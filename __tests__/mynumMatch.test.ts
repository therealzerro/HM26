/** MYNUM-MATCH-1 (Ledger 12/19 9:45 AM): a tracked number's Straight and Box. The server's own counts are checked by scripts/mynum/check.sh. */
import fs from 'node:fs';
import path from 'node:path';
import { TRACK_COPY as T, drawnAlerts, matchType, trackedPlace, type Tracked } from '@/lib/memberTracked';
import { lintCaption } from '@/lib/social/brandLint';
import { matchLook } from '@/lib/memberMatch';
import { sampleAnswer } from '../scripts/member-sample';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
describe('the rule', () => {
  it('same order is a straight, the same digits in any other order are a box, never both', () => {
    expect(['123', '321', '132', '124', '112'].map(d => matchType('123', d))).toEqual(['straight', 'box', 'box', null, null]);
  });
  it('doubles and triples follow it', () => {
    expect(['112', '211', '121', '122'].map(d => matchType('112', d))).toEqual(['straight', 'box', 'box', null]); expect(matchType('777', '777')).toBe('straight');
  });
  it('gold for Straight, green for Box', () => {
    const c = { gold: 'G', success: 'S' }; expect([matchLook('straight', c).fill, matchLook('box', c).fill, T.type.straight, T.type.box]).toEqual(['G', 'S', 'Straight', 'Box']);
  });
});
describe('the list', () => {
  const list = sampleAnswer('member_tracked_list', {}, true) as Tracked[];
  it('three modes, the two counts add up to the draws, newest first', () => {
    expect([...new Set(list.map(t => t.mode))].sort()).toEqual(['all', 'mine', 'pick']); expect(list.every(t => !!trackedPlace(t))).toBe(true);
    for (const t of list) { const m = t.matches!; expect(t.straight! + t.box!).toBe(m.length); expect(m.filter(d => matchType(t.digits, d.digits) === 'straight')).toHaveLength(t.straight!); expect(m.map(d => d.date)).toEqual(m.map(d => d.date).sort().reverse()); }
  });
  it("Home's alert names each draw once, with its type", () => {
    const a = drawnAlerts(list); expect(new Set(a.map(x => x.key)).size).toBe(a.length); expect(a.map(x => [x.tracked, x.draw.digits, x.type])).toContainEqual(['904', '904', 'straight']); expect(a.map(x => [x.tracked, x.draw.digits, x.type])).toContainEqual(['112', '211', 'box']);
  });
});
describe('the words and the server', () => {
  it('no word on the avoid lists, and nothing about a number being due', () => {
    const said = [T.rule, T.quiet, T.quietWeek, T.since('Dec 1'), T.showAll(9), T.showLess, T.newest(60), ...Object.values(T.type)]; expect(said.flatMap(x => lintCaption(x, 2).violations.map(v => v.rule)).filter(r => !/cta|disclaimer|link|required/i.test(r))).toEqual([]); expect(said.join(' ')).not.toMatch(/\bdue\b|overdue|last hit|\bhits?\b/i);
  });
  it('only reads, and starts at the moment the number was tracked', () => {
    const sql = read('supabase/migrations/2026_12_19_tracked_matches.sql').replace(/--.*$/gm, ''); expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|CREATE TABLE|ALTER)\b/); expect(sql).toContain('public.play_close_at(h.date_et, h.jurisdiction, h.session) > t.created_at');
  });
});
