/**
 * Ledger queued order 2026-12-15 12:47 PM, Part B7 — the Facebook line for the web app's log-in page.
 * It links the JOIN HOST's /login/ only (B6: no new exception to the valve). While the operator's
 * switch is off (JOIN_LINK_ON in constants/searchSite.ts), this returns null and no caption, sheet or post carries the line.
 *
 * LAUNCH-1 5a: when FB_SITE_LINK_LIVE is on, the Free group link leaves the body of every Facebook text and this line goes
 * in the first comment instead, never in the post. The Pro subscribe link stays where it is. YouTube keeps its own text.
 */
import { FB_SITE_LINK_LIVE, JOIN_HOST, JOIN_LINK_ON } from '../../constants/searchSite';

/** Ledger's words, exactly. */
export const LOGIN_DOOR_TEXT = 'See the HitMaster Web App. Log in now.';
/** PRO-WEEK-1 (Ledger 12/16 10:18 PM): the line while the launch offer window is open (public.pro_week_window). Brand-lint clean. */
export const PRO_WEEK_CAPTION = 'The web app is open. 7 days of everything, free.';
export type LoginDoorSource = 'fb_group' | 'fb_page';
export const loginDoorUrl = (src: LoginDoorSource) => `https://${JOIN_HOST}/login/?src=${src}`;
/** The line for a Facebook post, or null while the switch is off. `live` is a parameter only so the rule can be tested both ways.
 *  `proWeek`: the offer window is open, so the line is the Pro week line (still only with the switch on). */
export function loginDoorLine(src: LoginDoorSource, live: boolean = JOIN_LINK_ON, proWeek = false): string | null {
  return live ? `${proWeek ? PRO_WEEK_CAPTION : LOGIN_DOOR_TEXT} ${loginDoorUrl(src)}` : null;
}

const FREE_GROUP = String.raw`https?:\/\/(?:www\.|m\.)?facebook\.com\/groups\/3851453614997541\/?(?:\?[^\s]*)?`;
/** A line that is nothing but a pointer to the Free group: it goes whole. */
const POINTER = /^(?:\W*|\W*(?:free group|full reports, free|free board(?: every morning)?)\W*)$/iu;
/** The text of a Facebook post without the Free group link. Off: unchanged. `open` is a parameter only so it can be tested both ways. */
export function withoutFreeLink(text: string, open: boolean = FB_SITE_LINK_LIVE): string {
  if (!open || !new RegExp(FREE_GROUP, 'i').test(text)) return text;
  return text.split('\n').flatMap(l => {
    if (!new RegExp(FREE_GROUP, 'i').test(l)) return [l];
    if (POINTER.test(l.replace(new RegExp(FREE_GROUP, 'gi'), ''))) return [];
    return [l.replace(new RegExp(`[\\s:→👇]*${FREE_GROUP}`, 'giu'), '.').replace(/([.!?])\.+/g, '$1')];
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
