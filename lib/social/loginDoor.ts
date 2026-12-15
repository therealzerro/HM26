/**
 * Ledger queued order 2026-12-15 12:47 PM, Part B7 — the Facebook line for the web app's log-in page.
 * It links the JOIN HOST's /login/ only (B6: no new exception to the valve). While the operator's
 * switch (JOIN_LINK_LIVE) is off, this returns null and no caption, sheet or post carries the line.
 * Not placed on the captions sheet by any script yet: the gates in the order come first.
 */
import { JOIN_HOST, JOIN_LINK_LIVE } from '../../constants/searchSite';

/** Ledger's words, exactly. */
export const LOGIN_DOOR_TEXT = 'See the HitMaster Web App. Log in now.';
export type LoginDoorSource = 'fb_group' | 'fb_page';
export const loginDoorUrl = (src: LoginDoorSource) => `https://${JOIN_HOST}/login/?src=${src}`;
/** The line for a Facebook post, or null while the switch is off. `live` is a parameter only so the rule can be tested both ways. */
export function loginDoorLine(src: LoginDoorSource, live: boolean = JOIN_LINK_LIVE): string | null {
  return live ? `${LOGIN_DOOR_TEXT} ${loginDoorUrl(src)}` : null;
}
