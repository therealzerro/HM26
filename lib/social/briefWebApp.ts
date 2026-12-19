/**
 * The morning brief captions while the web app switch is on (operator, 2026-12-17: "objective is web app cta").
 *
 * One job each: get the reader into the web app. Line one is the reason, line two is the door (above Facebook's "See more"
 * cut), then one supporting line and the launch offer while its window is open. One link, never two.
 *
 *   Free room    sign in free. The Pro week line only while the window is open (closed unless the caller says so).
 *   Pro room     they are Pro already: open your boards, with the subscriber email. Never commercial (MKT-82 F4).
 *   Public Page  no link in the post; the door is the first comment, posted by hand.
 *
 * Every claim is something the app does: All-Day opens to Free at its time in constants/openTimes.ts, the Free record is 45 days, the Pro record holds
 * the full history, all three boards open to Pro at theirs. R-A, R-B and R-C hold: no match count leads, nothing says a number
 * is likelier. Three texts a room; the day picks one.
 */
import { FREE_TIME } from '../../constants/openTimes';
import { postLink } from './postLink';
import { WEB_APP_CAPTION } from './webAppCaption';

export type BriefRoom = 'free' | 'pro' | 'public';
/** `dayISO`: with it the address carries the brief's own code (BRIEF-2), the one printed on its picture. */
export interface BriefWebAppData { dateLabel: string; dayISO?: string; proWeekOpen?: boolean }

const link = (kind: string, d: BriefWebAppData) => (d.dayISO ? postLink(WEB_APP_CAPTION.link, kind, d.dayISO) : WEB_APP_CAPTION.link);
const DOOR: Record<BriefRoom, (d: BriefWebAppData) => string> = {
  free: d => `👉 Sign in free: ${link('brief_free', d)}`,
  pro: d => `👉 Open your boards: ${link('brief_pro', d)}`,
  public: () => '👇 Sign in free: the link is in the first comment.',
};
const OFFER = `Sign in and get ${WEB_APP_CAPTION.proWeek}`;
const PRO_HOW = "Use the email you subscribed with. No password needed. Can't get in? Message us and we'll sort it out.";

interface Text { lead: string; more: string }
const TEXTS: Record<BriefRoom, (d: BriefWebAppData) => readonly Text[]> = {
  free: d => [
    { lead: "Every state's results, midday and evening, plus today's six. All in the HitMaster web app.", more: `The ${d.dateLabel} brief is on the card. Your state is in the app.` },
    { lead: "Yesterday's boards are graded. The web app keeps the last 45 days, every match and every miss.", more: `The ${d.dateLabel} brief is on the card. The full record is in the app.` },
    d.proWeekOpen
      ? { lead: "All three of today's boards are in the HitMaster web app, and Pro is free for 7 days.", more: `The ${d.dateLabel} brief is on the card. The boards themselves are in the app.` }
      : { lead: `Today's All-Day six open in the HitMaster web app at ${FREE_TIME.allday} Eastern, free.`, more: `The ${d.dateLabel} brief is on the card. The board itself is in the app.` },
  ],
  pro: d => [
    { lead: 'Your three boards are open in the web app: All-Day, Midday and Evening, all 18 signals.', more: `The ${d.dateLabel} Pro brief is on the card.` },
    { lead: 'Your Pro record holds the full history in the web app. Every match and every miss.', more: `The ${d.dateLabel} Pro brief is on the card. Today's three boards are open in the app too.` },
    { lead: "Today's three boards, every state's results and Pattern Explorer are in your web app.", more: `The ${d.dateLabel} Pro brief is on the card.` },
  ],
  public: d => [
    { lead: "The HitMaster web app is open: today's six signals and every state's results.", more: `${d.dateLabel} daily brief: yesterday graded, today's analysis live.` },
    { lead: 'Every match and every miss, on the record. See the last 45 days in the HitMaster web app.', more: `${d.dateLabel} daily brief: yesterday graded, today's analysis live.` },
    { lead: "Today's six signals are posted, before the draw. See them in the HitMaster web app.", more: `${d.dateLabel} daily brief: the methodology, working in the open.` },
  ],
};
export const BRIEF_VARIANTS = 3;

export function briefWebApp(room: BriefRoom, d: BriefWebAppData, variant: number, emoji: string): string {
  const t = TEXTS[room](d)[((variant % BRIEF_VARIANTS) + BRIEF_VARIANTS) % BRIEF_VARIANTS];
  return [
    `${emoji} ${t.lead}`, DOOR[room](d), '',
    ...(room === 'pro' ? [PRO_HOW, ''] : d.proWeekOpen ? [OFFER, ''] : []),
    t.more,
  ].join('\n');
}
