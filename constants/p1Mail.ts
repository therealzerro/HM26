/**
 * OPEN-TIMES-1 section 4: P1, the Pro member's own switch for "all three boards by email". The sentence a member agrees to is kept by its version with the
 * day and time (member_mail_optins). A changed sentence needs a new version here AND in member_p1_set (the database refuses any other).
 * DRAFT words for Ledger. R-B, R-4, R-C.
 */
import { PRO_TIME } from './openTimes';
export const P1_CONSENT_VERSION = 'p1-2026-12-19a';
export const P1_COPY = {
  title: "Today's 18 by email",
  consent: `Email me all three of today's boards with their ZK6 scores, at ${PRO_TIME} Eastern. I can turn this off here or unsubscribe in any email.`,
  on: 'On. It goes to the address on your account.', off: 'Off.', turnOn: 'Turn on', turnOff: 'Turn off',
  ends: 'It stops by itself if your Pro ends.',
  failed: 'That did not save. Try again in a minute.',
} as const;
