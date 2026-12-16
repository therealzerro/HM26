/** OPS-13 — every word the console shows. Operator surface: the app's member voice rules do not apply here. NOT RULED word for word. */
export const COPY = {
  title: 'HitMaster operator console',
  sample: 'SAMPLE DATA. Nothing on this page is a real member, and no button changes anything.',
  tabs: { pro: 'PRO', members: 'MEMBERS', list: 'LIST', log: 'LOG', payments: 'PAYMENTS' },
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
  failed: 'Could not load. Try again.',
  members: {
    totals: 'Members', total: 'members', pro: 'Pro', free: 'Free', active7: 'active in 7 days', active30: 'active in 30 days',
    neverOpened: 'Not counted: {n} addresses that asked for a sign-in link and never opened it.',
    activeNote: 'Active = opened the app, counted once a day, or signed in.',
    byDay: 'New per day, last 30 days', byStream: 'By state', byTag: 'By sign-up tag',
    find: 'Find a member', q: 'Part of an email, or the 8-character account id', search: 'Search', list: 'Member list', found: '{n} found', none: 'No member matches.',
    newer: 'Newer', older: 'Older', history: 'Pro history',
    col: { email: 'Email', id: 'Account', joined: 'Joined', seen: 'Last seen', stream: 'State', tag: 'Tag', tier: 'Tier' },
  },
  list: {
    totals: 'Daily email list', onList: 'on the list', unsubscribed: 'unsubscribed', members: 'also have an account', all: 'sign-ups in all',
    note: 'Counts only. No address is shown here. Operator and test accounts are left out.', byDay: 'New per day, last 30 days', byStream: 'By state', byPage: 'By page', byTag: 'By tag', none: 'None yet.',
  },
  log: {
    title: 'Every operator action', none: 'No action yet.', older: 'Older',
    action: { claim_approved: 'Claim approved', claim_rejected: 'Claim rejected', pro_granted: 'Pro granted by hand', pro_ended: 'Pro ended',
      order_created: 'Test order made', order_paid: 'Order marked paid', order_cancelled: 'Order cancelled', order_refunded: 'Order marked refunded' } as Record<string, string>,
    col: { at: 'When', by: 'Operator', action: 'Action', id: 'Account', reason: 'Reason' },
  },
  payments: {
    off: 'PAYMENTS ARE OFF. No member can reach any of this. Only a test provider exists.', on: 'Payments are on.',
    catalog: 'Pass catalog', noCatalog: 'Empty. Lengths and prices are the operator\'s to rule.', days: '{n} days',
    orders: 'Orders', noOrders: 'No orders.', make: 'Make a test order', pass: 'Pass', makeBtn: 'Make order',
    waits: 'Underpaid and late orders come first. Nothing is granted from them until you decide.',
    refundNote: 'A refund mark does not end Pro. To end it, use the PRO tab.',
    what: { mark_paid: 'Mark paid', cancel: 'Cancel', refund_mark: 'Mark refunded' } as Record<string, string>,
    col: { made: 'Made', member: 'Member', id: 'Account', pass: 'Pass', amount: 'Amount', state: 'State' },
  },
};
