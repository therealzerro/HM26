/** The count in the copy is the count of the streams (constants/coverage.ts). */
import { COVERAGE_COUNT, FEED_COUNT } from '../constants/coverage';
import { BRIEF_STANDING } from '../lib/social/briefCaption';
import { STREAMS } from '../site/streams';

it('42 states and provinces, from the 39 feeds themselves', () => {
  expect(STREAMS).toHaveLength(FEED_COUNT);
  expect(STREAMS.filter(s => s.code !== 'DC').reduce((n, s) => n + (s.covers?.length ?? 1), 0)).toBe(COVERAGE_COUNT);
  expect(BRIEF_STANDING).toContain(`${COVERAGE_COUNT} states and provinces`);
});
