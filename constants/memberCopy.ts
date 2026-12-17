/**
 * MKT-108 M2 — every word on the web-only sign-in and Account pages.
 * FINAL COPY, Ledger ruling 2026-12-14 (R-4 vocabulary). "No other text on these
 * pages. No price and no Pro line until M3." Do not add or reword a line here
 * without a ruling. The two lines under `unruled` have no ruled wording yet.
 */
// The address is spelled in constants/searchSite.ts only (MKT-107 R1 lint). These pages are never Meta-bound.
import { MEMBER_HELP_EMAIL } from './searchSite';

export const MEMBER_COPY = {
  // SIGN IN
  signInTitle: 'Sign in to HitMaster ZK6',
  signInSub: "Enter your email and we'll send you a sign-in link. No password.",
  emailLabel: 'Email address',
  sendButton: 'Email me a sign-in link',
  finePrint: '18 and over. We email you only to sign you in and about your own orders.',
  badAddress: "That doesn't look like an email address. Check it and try again.",
  tooMany: "We can't send another link right now. Check your inbox for one already sent, or try again in an hour.",
  /** LAUNCH-1 2c (Ledger 2026-12-15 11:57 PM), word for word: the provider's 300 a day are used up. */
  dayFull: "Today's sign-in links are all sent. Yours will work tomorrow morning.",
  sendFailed: "We couldn't send the link. Try again in a minute.",
  // CREATE ACCOUNT — OPERATOR ORDER 2026-12-15 ("there is no sign-up on the member page, only SIGN IN … repair
  // this path"). His order overrides the 12/14 "stay exactly as ruled" line for the sign-in page only. The words
  // below are drafted to his order and are NOT yet read by Ledger. The SIGN IN lines above are unchanged.
  createTitle: 'Create your HitMaster ZK6 account',
  createSub: "It's free. Enter your email and we'll send you a link. Tap it and your account is ready. No password.",
  createWhat: 'Your account opens the HitMaster ZK6 web app.',
  // P3 3.7 (Ledger 2026-12-15 4:26 PM): the canonical line (the join page's, word for word) and three lines of what is inside. No numbers on this page.
  canonical: 'Six signals a day. Graded the same day across 42 states and provinces. Every match and every miss on the record.',
  inside: ["Today's board", 'The 45-day record', 'Your saved numbers'],
  createButton: 'Create my account',
  haveAccount: 'I already have an account',
  haveAccountLead: 'Been here before?',
  newHere: 'Create a free account',
  newHereLead: 'New to HitMaster ZK6?',
  createSentBody: "We sent a link to {email}. Tap it and you're in. It works once and expires in one hour.",
  // LINK SENT
  sentTitle: 'Check your email',
  sentBody: 'We sent a sign-in link to {email}. It works once and expires in one hour.',
  sentHelp: "Didn't get it? Check your spam folder, or send it again.",
  sendAgain: 'Send it again',
  differentEmail: 'Use a different email',
  // LINK EXPIRED OR USED
  expired: 'That link has expired or was already used. Ask for a new one.',
  newLink: 'Send a new link',
  // ORDER 8c, scanner fix (Ledger 12/16 11:57 PM): the email's button lands on a page that waits for a tap; the email also carries the code.
  tapTitle: 'Tap to sign in',
  tapButton: 'Sign me in',
  codeLabel: 'Sign-in code',
  /** LEDGER CHECK: no ruled words for a code that is not accepted; this one says what to do. */
  codeWrong: "That code didn't work. Check it, or send a new link.",
  /** LEDGER CHECK: a network failure on the tap; nothing was spent. */
  tapFailed: "We couldn't reach the server. Tap again.",
  /** LEDGER CHECK: the service's limit on tries (429). */
  tooManyTries: 'Too many tries. Wait a few minutes, then try again.',
  // PICK YOUR STATE (first login)
  pickTitle: 'Pick your state',
  pickSub: "We'll show you this state first. You can change it any time.",
  save: 'Save',
  // ACCOUNT
  accountTitle: 'Your account',
  free: "You're on Free. You get the All-Day board every morning.",
  stateLine: 'Your state: {State} {Game}',
  change: 'Change',
  signOut: 'Sign out',
  signedOut: "You're signed out.",
  // ACCOUNT, Pro lines by source (Ledger ruling 2026-12-14; replaces 6.8's single Pro and Ended lines).
  // Never a date for Facebook.
  proFacebook: "You're on Pro through your Facebook subscription.",
  proDated: "You're on Pro through {date}.", // pass, or by hand
  endedFacebook: 'Your Pro access through Facebook has ended. You\'re on Free. Still subscribed? Tap "I subscribed on Facebook" again.',
  endedDated: "Your Pro pass ended {date}. You're on Free.",
  revoked: "You're on Free.",
  // 6.8 "5 days" line: OFF until passes are on sale (M4; ruled).
  ending: 'Your pass ends {date}. Add days now and you lose none.',
  // FACEBOOK CLAIM (work order 6.7; second After line added by ruling 2026-12-14, same for everyone)
  claimButton: 'I subscribed on Facebook',
  claimAfter: "Thanks. If the email on this account matches your Facebook subscription, Pro turns on right away. If it doesn't, we check by hand, usually within a day.",
  claimAfter2: `Subscribed with a different email? Write to ${MEMBER_HELP_EMAIL} from that address.`,
  // LAUNCH-1 6c, the page the Pro room's claim link opens. DRAFTS for Ledger.
  claimPage: {
    title: 'Connect your Pro',
    line: 'Type your name as it shows on Facebook. We match it to your Pro subscription.',
    field: 'Your Facebook name',
    send: 'Send',
    sent: 'Thanks. We match it by hand, usually within a day. Pro turns on in this account when it is done.',
    on: 'Pro is on in this account. There is nothing else to do.',
    old: 'This link is no longer in use. Open the newest one in the Pro room.',
    name: 'Type your full Facebook name.',
    open: 'Open the app',
  },
  // NOT RULED: shown only when the member's own row cannot be read or saved, or the claim cannot be sent.
  unruled: {
    claimFailed: 'We could not send that. Try again.',
    loadFailed: 'We could not load your account. Try again.',
    saveFailed: 'We could not save that. Try again.',
  },
} as const;
