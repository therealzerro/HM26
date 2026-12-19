/**
 * P4 (Ledger 2026-12-15 4:26 PM) — counting taps. One number per day per event name, kept on our own server.
 * Only the event's name is sent. The server checks that the caller is signed in, skips operator and test accounts, and
 * writes no account, address or device beside the count (supabase/migrations/2026_12_16_p4_member_events.sql).
 * Until that migration is applied the first call is refused, and nothing more is sent for that visit.
 */
import { localSource } from './memberSource';
import { defaultDeps, getSession, type Deps } from './memberAuth';

/** Where the Pro block was opened from (2.3 a-f, account, and Slates "More"). */
export const PRO_ORIGINS = ['board', 'pairs', 'patterns', 'budget', 'record', 'check', 'pill', 'account', 'more', 'triple', 'home', 'howto', 'log', 'track', 'track_state', 'search_days', 'search_state', 'states'] as const;   // 'home': the offer at the foot of Home (WEB-2 section 2); 'howto': another state's How to play, tapped by Free (LAUNCH-1 section 7); the last five: CTA-2 item 3, the moments a Free member reaches past the ladder (lib/ladder.ts). 'played' is gone: Free logs plays now
export type ProOrigin = typeof PRO_ORIGINS[number];
export const PRO_EVENTS = ['block_open', 'door_facebook', 'door_site', 'claim'] as const;
export type ProEvent = typeof PRO_EVENTS[number];
export type EventName = `${ProEvent}.${ProOrigin}` | 'number_saved' | 'state_picked';

let off = false;
/** For tests only. */
export const resetCounting = (): void => { off = false; };
/** Never waited for, never shown, never able to stop the tap it counts. */
export async function countEvent(name: EventName, d: Deps = defaultDeps()): Promise<void> {
  if (off || localSource()) return;   // the phone app counts nothing here
  try {
    const s = await getSession(d); if (!s) return;
    const r = await d.fetch(`${d.url}/rest/v1/rpc/member_count`, {
      method: 'POST', headers: { apikey: d.anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_name: name }),
    });
    if (r.status === 404) off = true;
  } catch { /* a count is never worth a member's screen */ }
}
