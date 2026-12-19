/** MKT-108 — a held Pro Brief is uploaded only after all three of its day's boards are public. */
import { releasable } from '../scripts/site-pro-brief';

const et = (d: string, hm: string) => new Date(`${d}T${hm}:00-05:00`);

describe('Pro Brief release', () => {
  it("yesterday's brief is held until 9:30 AM Eastern, then released", () => {
    const held = ['2026-12-13', '2026-12-14'];
    expect(releasable(held, et('2026-12-14', '08:29'))).toEqual([]);
    expect(releasable(held, et('2026-12-14', '09:30'))).toEqual(['2026-12-13']);
  });
  it("today's brief is never released on its own day", () => {
    expect(releasable(['2026-12-14'], et('2026-12-14', '23:59'))).toEqual([]);
  });
  it('older held days are released newest first; days outside the lookback are left alone', () => {
    expect(releasable(['2026-12-10', '2026-12-12', '2026-12-12', '2026-11-01'], et('2026-12-14', '09:00'))).toEqual(['2026-12-12', '2026-12-10']);
  });
});
