/**
 * PRO7-1 (Ledger 12/19 11:00 AM ET, the operator's word 10:53 AM): "Pro free for 7 days". The words of the offer page (join host) and of the app screen after the sign-in.
 * The quoted sentences are the order's; the rest are drafts (LEDGER CHECK). Never "risk-free", "no catch" or "guaranteed".
 */
import { PRO_TIME } from './openTimes';

const PRO_AT = `${PRO_TIME} ET`;

export const PRO7_PATH = '/pro7' as const;
export const PRO7_PAGE = {
  title: 'HitMaster ZK6: Pro free for 7 days',
  h1: 'Pro free for 7 days',
  sub: `All 18 signals (Midday, Evening, All-Day) at ${PRO_AT}`,
  button: 'Start my 7 days',
  line: 'No card, no password. We email you a sign-in link, and your 7 days start when you open it. Once per person. Ends by itself.',
  description: `All 18 signals (Midday, Evening, All-Day) at ${PRO_AT}, free for 7 days. No card.`,
  ogLine: 'All 18 signals. No card.',
  /** The switch is off: the same form, for the Free account. */
  offH1: 'This offer has ended',
  offSub: "You can still make a free account: today's six, every state's results, and your own record.",
  offLine: 'We email you a sign-in link. No password.',
} as const;

export const PRO7_APP = {
  title: 'Pro free for 7 days',
  wait: 'Starting your 7 days...',
  started: 'Your 7 days of Pro have started.',
  ends: 'They end {date}, {time}.',
  what: `All 18 signals open at ${PRO_AT} each day. Nothing to cancel.`,
  pro: 'You already have Pro.',
  used: "You've already had your 7 free days.",
  usedLine: 'You can still get Pro on our Facebook Page.',
  ended: 'This offer has ended.',
  endedLine: 'Your Free account is ready.',
  failed: 'That did not go through. Try again in a minute.',
  again: 'Try again', home: 'Go to Home', seePro: 'See Pro',
  /** The slim line on every screen while the week runs. {n} counts 24-hour days, rounded up, so the last day reads 1. */
  days: 'Pro week: {n} days left', day: 'Pro week: 1 day left', keep: 'Keep Pro',
} as const;
