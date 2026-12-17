/** The Publish screen's offer line follows the launch window, and an unreadable window counts as closed. */
const mockFetch = jest.fn();
jest.mock('@/lib/supabase', () => ({ fetchFromSupabase: (...a: unknown[]) => mockFetch(...a) }));
import { readFileSync } from 'fs';
import { join } from 'path';
import { fetchProWeekOpen } from '@/lib/social/proWeekWindow';

test('open only on a plain yes', async () => {
  for (const [answer, want] of [[{ open: true }, true], [{ open: false }, false], [null, false], [{}, false]] as const) {
    mockFetch.mockResolvedValueOnce(answer);
    expect(await fetchProWeekOpen()).toBe(want);
  }
  mockFetch.mockRejectedValueOnce(new Error('down'));
  expect(await fetchProWeekOpen()).toBe(false);
});
test('the Publish screen asks it for a brief, never for the Pro room', () => {
  const src = readFileSync(join(__dirname, '..', 'components/admin/PublishView.tsx'), 'utf8');
  expect(src).toContain("if (cnt === 'brief' && FB_SITE_LINK_LIVE && srf !== 'pro') data.proWeekOpen = await fetchProWeekOpen();");
});
