/**
 * MKT-107 — the stream verification helper: reading a pasted results page and
 * comparing it with the rows we hold. All text below is invented in several
 * common layouts; no lottery page is copied here.
 */
import { parsePaste } from '../lib/verify/parsePaste';
import { diffPaste, verifiedThrough, type HistoryRow } from '../lib/verify/diffPaste';
import { STREAM_SOURCES, officialSource } from '../lib/verify/streamSources';
import { STREAMS } from '../site/streams';

const draws = (t: string) => parsePaste(t).rows.map(r => `${r.date} ${r.bucket ?? '?'} ${r.digits}`);
let n = 0;
const h = (date_et: string, session: 'midday' | 'evening', result_digits: string, verified = false): HistoryRow =>
  ({ id: `id${++n}`, date_et, session, result_digits, source: 'lotterypost_manual', verified_at: verified ? '2026-12-01T00:00:00Z' : null, discrepancy: null });

describe('reading a pasted page', () => {
  it('reads a table row with both draws and extra balls', () => {
    expect(draws('12/12/2026   Midday 4 8 2  Fireball: 7   Evening 7-1-9  Fireball: 3')).toEqual(['2026-12-12 midday 482', '2026-12-12 evening 719']);
    expect(draws('12/12/26\t4 8 2 7\t7 1 9 3')).toEqual(['2026-12-12 midday 482', '2026-12-12 evening 719']);
  });
  it('reads a date heading followed by draw lines, with times and prizes ignored', () => {
    const t = 'Saturday, December 12, 2026\nMidday 12:29 PM   4, 8, 2\nEvening 7:29 p.m.  719   Top prize $500\n\nFriday, December 11, 2026\nDay\n0 0 7\nNight\n1 2 3';
    expect(draws(t)).toEqual(['2026-12-12 midday 482', '2026-12-12 evening 719', '2026-12-11 midday 007', '2026-12-11 evening 123']);
  });
  it('maps morning and day to midday, evening and night to evening', () => {
    expect(draws('2026-12-12 Morning 111\n2026-12-12 Day 222\n2026-12-12 Evening 333\n2026-12-12 Night 444')).toEqual(
      ['2026-12-12 midday 111', '2026-12-12 midday 222', '2026-12-12 evening 333', '2026-12-12 evening 444']);
  });
  it('reads other date forms and leaves an unnamed single draw unplaced', () => {
    expect(draws('Dec 3, 2026  9 0 1')).toEqual(['2026-12-03 ? 901']);
    expect(draws('3 December 2026 Evening 901')).toEqual(['2026-12-03 evening 901']);
  });
  it('reports what it could not read by line number only, and never without a date', () => {
    const p = parsePaste('Results\n4 8 2\n12/12/2026 Midday 1 2 3 4 5');
    expect(p.rows).toEqual([]);
    expect(p.unreadLines).toEqual([2, 3]);
    expect(JSON.stringify(p)).not.toContain('Results');
  });
  it('rejects impossible dates', () => {
    expect(draws('13/45/2026 Midday 4 8 2')).toEqual([]);
  });
});

describe('comparing with our rows', () => {
  const page = parsePaste('12/12/2026 Midday 482 Evening 719\n12/11/2026 Midday 007 Evening 123\n12/10/2026 Midday 555 Evening 646').rows;

  it('verifies only the slots that agree', () => {
    const ours = [h('2026-12-12', 'midday', '482'), h('2026-12-12', 'evening', '719'), h('2026-12-11', 'midday', '007'), h('2026-12-11', 'evening', '321'), h('2026-12-10', 'evening', '646')];
    const d = diffPaste(page, ours);
    expect(d.counts).toEqual({ match: 4, mismatch: 1, not_on_our_record: 1, not_in_paste: 0, session_differs: 0 });
    expect(d.verifyIds).toEqual([ours[4].id, ours[2].id, ours[0].id, ours[1].id]);
    expect(d.slots.find(s => s.status === 'mismatch')).toMatchObject({ date: '2026-12-11', session: 'evening', ours: ['321'], theirs: ['123'] });
    expect(d.slots.find(s => s.status === 'not_on_our_record')).toMatchObject({ date: '2026-12-10', session: 'midday', theirs: ['555'] });
  });
  it('treats several draws in one session as a set', () => {
    const p = parsePaste('12/12/2026 Midday 111\n12/12/2026 Evening 333\n12/12/2026 Night 444').rows;
    expect(diffPaste(p, [h('2026-12-12', 'midday', '111'), h('2026-12-12', 'evening', '444'), h('2026-12-12', 'evening', '333')]).counts.match).toBe(2);
    expect(diffPaste(p, [h('2026-12-12', 'midday', '111'), h('2026-12-12', 'evening', '444')]).counts).toMatchObject({ match: 1, mismatch: 1 });
  });
  it('does not verify a draw that sits under the other session, or a row the paste does not cover', () => {
    const d = diffPaste(parsePaste('12/12/2026 Midday 719 Evening 482').rows, [h('2026-12-12', 'midday', '482'), h('2026-12-12', 'evening', '719')]);
    expect(d.counts.session_differs).toBe(2);
    expect(d.verifyIds).toEqual([]);
    const e = diffPaste(parsePaste('12/12/2026 Evening 719\n12/10/2026 Evening 646').rows, [h('2026-12-12', 'evening', '719'), h('2026-12-11', 'evening', '123'), h('2026-12-10', 'evening', '646')]);
    expect(e.counts).toMatchObject({ match: 2, not_in_paste: 1 });
  });
  it('places an unnamed draw only when the whole day agrees', () => {
    expect(diffPaste(parsePaste('12/12/2026 719').rows, [h('2026-12-12', 'evening', '719')]).verifyIds.length).toBe(1);
    const d = diffPaste(parsePaste('12/12/2026 719').rows, [h('2026-12-12', 'evening', '718')]);
    expect(d.verifyIds).toEqual([]);
    expect(d.counts.mismatch).toBe(1);
  });
  it('skips rows already verified', () => {
    expect(diffPaste(parsePaste('12/12/2026 Evening 719').rows, [h('2026-12-12', 'evening', '719', true)]).verifyIds).toEqual([]);
  });
});

describe('verified through', () => {
  const day = (i: number) => new Date(Date.UTC(2026, 10, 1) + i * 86400000).toISOString().slice(0, 10);
  it('needs a full 30 days with every row verified', () => {
    const rows = Array.from({ length: 40 }, (_, i) => h(day(i), 'evening', '123', i >= 5));
    expect(verifiedThrough(rows)).toBe(day(39));
    rows[39].verified_at = null;
    expect(verifiedThrough(rows)).toBe(day(38));
    expect(verifiedThrough(rows.map(r => ({ ...r, verified_at: null })))).toBeNull();
    expect(verifiedThrough(Array.from({ length: 12 }, (_, i) => h(day(i), 'evening', '123', true)))).toBeNull();
  });
});

describe('stream sources', () => {
  it('names a page for every one of the 39 streams, and only New York is automated', () => {
    expect(STREAM_SOURCES.map(s => s.code).sort()).toEqual(STREAMS.map(s => s.code).sort());
    expect(STREAM_SOURCES.filter(s => s.automated).map(s => s.code)).toEqual(['NY']);
    for (const s of STREAM_SOURCES) expect(s.url).toMatch(/^https:\/\//);
    expect(STREAM_SOURCES.some(s => /lotterypost/i.test(s.url))).toBe(false);
    expect(officialSource('ME,NH,VT')).toBe('official_menhvt');
    expect(officialSource('W.Canada')).toBe('official_wcanada');
  });
});
