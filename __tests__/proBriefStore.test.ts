/** MKT-108 — the morning Pro Brief is stored for /pro/ only while it is still the morning brief. */
import { storeDecision } from '../scripts/site-pro-brief';

describe('storeDecision', () => {
  const ok = { heldToday: true, drawsStoredToday: 0, bytes: 800_000 };
  it('stores a held brief when none of today\'s draws are stored', () => expect(storeDecision(ok)).toEqual({ store: true }));
  it('refuses once any of today\'s draws are stored: that is the later-state brief', () => {
    const d = storeDecision({ ...ok, drawsStoredToday: 1 });
    expect(d.store).toBe(false); expect((d as any).reason).toMatch(/not the morning brief/);
  });
  it('refuses when the state cannot be read, when nothing was held, and on a bad size', () => {
    expect(storeDecision({ ...ok, drawsStoredToday: null }).store).toBe(false);
    expect(storeDecision({ ...ok, heldToday: false }).store).toBe(false);
    expect(storeDecision({ ...ok, bytes: 10 }).store).toBe(false);
    expect(storeDecision({ ...ok, bytes: 5_000_000 }).store).toBe(false);
  });
});
