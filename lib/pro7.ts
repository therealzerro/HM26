/**
 * PRO7-1: the 7-day offer in the member app. The mark travels in the sign-in link's return address (?offer=pro7, with the channel it came from), so it works
 * in any browser and for an account that exists already. It gives nothing by itself: the server decides (member_pro7_claim), once per person.
 */
import { PRO7_APP } from '@/constants/pro7Copy';

export type Pro7From = 'pro7' | 'ig' | 'yt';
export type Pro7Answer = { state: 'started'; ends: string } | { state: 'pro' | 'used' | 'ended' };

/** The mark in a return address, or null. `pro7_ig` and `pro7_yt` keep the profile link a person came by. */
export function offerFromUrl(url: string): Pro7From | null {
  const m = /[?&]offer=pro7(?:_(ig|yt))?(?=[&#]|$)/.exec(url);
  return m ? (m[1] as Pro7From | undefined) ?? 'pro7' : null;
}
export const pro7Address = (from: Pro7From): string => `/pro7?from=${from}`;

const ET = 'America/New_York';
/** "They end Saturday, Dec 26, 3:05 PM ET." */
export function pro7Ends(iso: string): string {
  const d = new Date(iso);
  return PRO7_APP.ends.replace('{date}', d.toLocaleDateString('en-US', { timeZone: ET, weekday: 'long', month: 'short', day: 'numeric' }))
    .replace('{time}', `${d.toLocaleTimeString('en-US', { timeZone: ET, hour: 'numeric', minute: '2-digit' })} ET`);
}
/** "Pro week: 3 days left". Whole 24-hour days, rounded up; null once it is over. */
export function pro7DaysLeft(iso: string, nowMs: number): string | null {
  const n = Math.ceil((Date.parse(iso) - nowMs) / 86_400_000);
  return !(n > 0) ? null : n === 1 ? PRO7_APP.day : PRO7_APP.days.replace('{n}', String(Math.min(n, 7)));
}
