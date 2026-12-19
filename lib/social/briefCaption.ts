/**
 * BRIEF-CAPTIONS-1 (Ledger 12/19 6:10 AM ET): the caption of each framed daily brief, one text for the console's card and the captions PDF.
 * The address carries the brief's own code (bp / bf), the one its picture prints. Every opening time comes from the one clock file. Pure, no read:
 * nothing of a board is in it, so it can be copied at any hour. Copying it never starts the teaser email (console/app.ts briefCard).
 */
import { HELPLINE } from '../../constants/helpline';
import { FREE_TIME, PRO_TIME } from '../../constants/openTimes';
import { PRO_PRICE_DISPLAY } from '../../constants/proOffer';
import { SEARCH_SITE_HOST } from '../../constants/searchSite';
import { postLink } from './postLink';

export type BriefTier = 'pro' | 'free';
export const BRIEF_TIER_LINT = { pro: 4, free: 2 } as const;
const KIND: Record<BriefTier, string> = { pro: 'brief_pro', free: 'brief_free' };
/** The last lines of both: the standing line, the denial (STAT-01), the helpline. */
export const BRIEF_STANDING = 'Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record.';
export const BRIEF_DENIAL = 'No ranking makes any combination likelier.';
export const BRIEF_HELP = `If gambling is a problem for you or someone you know, call ${HELPLINE}.`;

const BODY: Record<BriefTier, (link: string) => string[]> = {
  pro: link => [
    `Today's three boards are in the app at ${PRO_TIME}.`,
    `All 18 in the app → ${link}`,
    'Subscribed on Facebook? Sign in with the same email. Pro turns on by itself.',
  ],
  free: link => [
    "The ZK6 score is how each of today's six sits across past draws in 42 states & provinces.",
    `Today's six open ${FREE_TIME.allday} in the app → ${link}`,
    `All 18 with Pro · ${PRO_PRICE_DISPLAY} · Pro opens ${PRO_TIME}.`,
  ],
};
/** `day` = the day it is posted, which is the day on the picture. */
export const briefCaption = (tier: BriefTier, day: string): string =>
  [BODY[tier](postLink(SEARCH_SITE_HOST, KIND[tier], day)).join('\n\n'), [BRIEF_STANDING, BRIEF_DENIAL].join(' '), BRIEF_HELP].join('\n\n');
/** Beside the card's title, as on a reel card. */
export const briefOpens = (tier: BriefTier): string => `opens ${(tier === 'pro' ? PRO_TIME : FREE_TIME.allday).replace(' ', '\u00a0')}`;
