/**
 * MKT-108 M2 — every word on the web-only sign-in and Account pages.
 * FINAL COPY, Ledger ruling 2026-12-14 (R-4 vocabulary). "No other text on these
 * pages. No price and no Pro line until M3." Do not add or reword a line here
 * without a ruling. The two lines under `unruled` have no ruled wording yet.
 */
export const MEMBER_COPY = {
  // SIGN IN
  signInTitle: 'Sign in to HitMaster ZK6',
  signInSub: "Enter your email and we'll send you a sign-in link. No password.",
  emailLabel: 'Email address',
  sendButton: 'Email me a sign-in link',
  finePrint: '18 and over. We email you only to sign you in and about your own orders.',
  badAddress: "That doesn't look like an email address. Check it and try again.",
  tooMany: 'Too many requests. Wait a minute and try again.',
  sendFailed: "We couldn't send the link. Try again in a minute.",
  // LINK SENT
  sentTitle: 'Check your email',
  sentBody: 'We sent a sign-in link to {email}. It works once and expires in one hour.',
  sentHelp: "Didn't get it? Check your spam folder, or send it again.",
  sendAgain: 'Send it again',
  differentEmail: 'Use a different email',
  // LINK EXPIRED OR USED
  expired: 'That link has expired or was already used. Ask for a new one.',
  newLink: 'Send a new link',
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
  // NOT RULED: shown only when the member's own row cannot be read or saved.
  unruled: {
    loadFailed: 'We could not load your account. Try again.',
    saveFailed: 'We could not save that. Try again.',
  },
} as const;
