/**
 * PROFILE-1 (Ledger 12/17 2:35 AM ET): the Profile tab's new lines. Ledger's words where the order gives them; the rest flagged
 * LEDGER CHECK on #3. Member app voice (CLAUDE.md brand rules).
 */
export const PROFILE_COPY = {
  emailLabel: 'Email',
  changeEmail: 'Change email',
  // Ruled fallback (the order): see-only plus a "Change email" request through Contact support.
  changeEmailNote: 'Tell us the new address. We change it by hand, so your Pro through Facebook stays on this account.',
  changeEmailStart: 'Please change my email to: ',
  since: 'Member since {month}',
  planFree: 'Plan: Free',
  planTrial: 'Plan: Pro trial, ends {date}',
  planPro: 'Plan: Pro',
  photoAdd: 'Add a photo', photoChange: 'Change photo', photoRemove: 'Remove photo',
  photoNote: 'Only you see your photo.',
  photoTooBig: 'That file is over 5 MB. Choose a smaller photo.',
  photoNotImage: 'That file is not a photo.',
  photoFailed: 'The photo did not save. Try again.',
  supportTitle: 'Contact support',
  topicLabel: 'Topic',
  topics: [['signin', 'Sign-in'], ['pro', 'Pro or payment'], ['results', 'Results'], ['other', 'Something else'], ['delete_account', 'Delete my account']] as const,
  // CONSOLE-2. LEDGER CHECK: the topic's own note.
  deleteNote: 'We delete the account by hand, and it is final. It does not cancel a Facebook subscription: do that in Facebook.',
  deleteStart: 'Please delete my account.',
  emailChangeTopic: 'Change email',
  messageLabel: 'Message',
  messageHint: 'Up to 1,000 characters.',
  from: 'We reply to {email}.',
  send: 'Send', cancel: 'Cancel', close: 'Close',
  sent: "Sent. We'll reply to {email}.",
  limit: 'You have sent 5 messages today. Try again tomorrow.',
  sendFailed: 'The message did not send. Try again.',
} as const;
export type SupportTopic = 'signin' | 'pro' | 'results' | 'other' | 'email_change' | 'delete_account';
