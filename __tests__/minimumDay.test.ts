import { MINIMUM_DAY_ITEMS, briefStoragePath, parseMinimumOutcomes, parseMinimumSummary } from '@/lib/minimumDay';
import { supportsMinimumDay } from '@/lib/reelRun';

jest.mock('expo-constants', () => ({ expoConfig: { extra: {} } }));

describe('minimum day (R12: Pro brief + Free brief + Free All-Day reel)', () => {
  it('is exactly three pieces', () => {
    expect([...MINIMUM_DAY_ITEMS]).toEqual(['pro_brief', 'free_brief', 'allday_free']);
  });
  it('reads the runner outcome lines and drops anything else', () => {
    const items = parseMinimumOutcomes('pro_brief|built|\nfree_brief|failed|the app refused it | lint\nallday_free|skipped|already posted\nallday_pro|built|\nfree_brief|weird|x\n');
    expect(items).toEqual([
      { kind: 'pro_brief', status: 'built', why: '' },
      { kind: 'free_brief', status: 'failed', why: 'the app refused it | lint' },
      { kind: 'allday_free', status: 'skipped', why: 'already posted' },
    ]);
  });
  it('parses the stored row from a JSON string or an object, and rejects junk', () => {
    const s = { v: 1, day_et: '2026-12-13', finished_at: '2026-12-13T14:00:00Z', items: [{ kind: 'pro_brief', status: 'built', why: '', url: 'https://x/p.png' }, { kind: 'nope', status: 'built', why: '' }] };
    expect(parseMinimumSummary(JSON.stringify(s))?.items).toEqual([s.items[0]]);
    expect(parseMinimumSummary(s)?.day_et).toBe('2026-12-13');
    expect(parseMinimumSummary('not json')).toBeNull();
    expect(parseMinimumSummary({ items: [] })).toBeNull();
  });
  it('stores brief images under a dated folder', () => {
    expect(briefStoragePath('pro_brief', '2026-12-13')).toBe('briefs/2026-12-13/hm-pro-brief-2026-12-13.png');
  });
  it('keeps the button off for a server function that does not know the mode', () => {
    expect(supportsMinimumDay({ configured: true, run: null })).toBe(false);
    expect(supportsMinimumDay({ configured: true, run: null, modes: ['full'] })).toBe(false);
    expect(supportsMinimumDay({ configured: true, run: null, modes: ['full', 'minimum'] })).toBe(true);
    expect(supportsMinimumDay(null)).toBe(false);
  });
});
