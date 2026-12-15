/** OPS-13 — every word the console shows. Operator surface: the app's member voice rules do not apply here. NOT RULED word for word. */
export const COPY = {
  title: 'HitMaster operator console',
  sample: 'SAMPLE DATA. Nothing on this page is a real member, and no button changes anything.',
  tabs: { pro: 'PRO', members: 'MEMBERS', list: 'LIST', log: 'LOG', payments: 'PAYMENTS' },
  notBuilt: 'Not built yet.',
  gate: {
    signIn: 'Sign in', email: 'Email', send: 'Email me a sign-in link', sent: 'If that address may sign in here, a link is on its way. Open it on this device.',
    code: 'Authenticator code', codeHelp: 'Enter the 6-digit code from your authenticator app.', verify: 'Verify',
    enrol: 'Set up the authenticator', enrolHelp: 'Scan this with an authenticator app, or type the key in by hand. Then enter the code it shows.',
    closed: 'Closed.', closedHelp: 'This address is for the operator. You have been signed out.', signOut: 'Sign out',
    expired: 'Your 12-hour session has ended. Enter a new code.',
  },
  pro: {
    totals: 'Pro now', leftOut: 'Left out of every count: {n} operator and test accounts, and preview rows.',
    source: { facebook: 'Facebook', pass: 'Pass', admin: 'By hand', crypto: 'Crypto', iap: 'Store' } as Record<string, string>,
    claims: 'Claims queue', noClaims: 'No open claims.', approve: 'Approve', reject: 'Reject',
    approveReason: 'Facebook subscription confirmed',   // Ledger 2026-12-15 6:33 PM: pre-filled, editable, one tap to accept, still logged
    grant: 'Grant by hand', account: 'Email or 8-character account id', days: 'Days', reason: 'Reason', grantBtn: 'Grant Pro',
    active: 'Active Pro', noActive: 'No active Pro.', end: 'End', openEnded: 'open-ended', linked: 'on the roster', notLinked: 'not on the roster',
    history: 'Entitlement history', find: 'Find', notFound: 'No single account matches.', proNow: 'Pro now', freeNow: 'Free now', internal: 'operator or test account',
    reasonFor: 'Reason for: {what}', confirm: 'Confirm', cancel: 'Cancel', needReason: 'A reason is required.', done: 'Done.',
    col: { asked: 'Asked', member: 'Member', id: 'Account', source: 'Source', from: 'From', until: 'Until', state: 'State', by: 'By', note: 'Note' },
  },
};
