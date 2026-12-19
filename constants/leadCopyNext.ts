/**
 * MKT-110 C2 (Ledger 2026-12-15) — DRAFTS FOR LEDGER. The lines that replace every "starts soon" and
 * "No email is sent yet" on the two forms and the two privacy texts, for the day the welcome email
 * is sent at once. NOT SHOWN ANYWHERE while LIST_MAIL_LIVE (supabase/functions/_shared/webLead.ts)
 * is off: the pages keep today's words until the operator turns it on with the first send.
 * The new consent sentence and its version ('2026-12-15b') sit in that file, beside the switch.
 *
 * Each draft assumes the ruled design: one email at once on sign-up (the latest posted board), then
 * one a day. If the daily email does not start with it, "then one a day" must come out first.
 * No line here names the site, the app or a price (the join page uses them, and its word list is stricter).
 */
/**
 * CONSENT-WORDS-1 (Ledger 12/18 7:00 PM): what the two privacy texts say TODAY. Every sentence is true of the live set-up: Brevo's own event
 * record shows opens and link taps for list mail and for sign-in mail (read 12/18), and our link redirect notes the day (web_leads.last_click_at).
 * If either setting is changed at the mail service, these lines change with it.
 */
export const LIST_PRIVACY = {
  why: 'For one purpose: to send you the board by email. We do not sell the list.',
  delivery: 'Our email is delivered by Brevo, which handles your address to deliver it. Our email service records whether an email is opened and which links are tapped. When you open a link in an email, we note the day and the network address it came from.',
  remove: 'Every email carries an Unsubscribe link. You can also write to {email} from the address you gave and we delete it.',
} as const;

export const LEAD_COPY_NEXT = {
  /** The site's email box, after a sign-up. Was: "The daily email starts soon. Until then, today's numbers are on this page every morning." */
  siteDone: "You're on the list. The latest board is on its way to your email. If it is not there in a few minutes, look in your spam folder.",
  /** The join page, after a sign-up. Was: "The daily email starts soon. Until then, the board is in the free group every morning." */
  joinDone: "You're on the list. The latest board is on its way to your email. The board is also in the free group every morning.",
  /** Replaces "to send you the daily email once it starts. No email is sent yet." */
  why: 'For one purpose: to send you the board by email, once when you sign up and then one email a day. We do not sell the list or pass it to anyone.',
  /** New: who delivers it and what the email carries. */
  delivery: 'The email is delivered for us by Amazon Web Services, which handles your address only to deliver it. The email carries one picture, the board, and nothing that reports whether you opened it. Its links carry a short tag so we can count visits that come from email; the tag is the same for everyone and does not identify you.',
  /** Replaces "write to {email} … Every email will carry a link to unsubscribe." */
  remove: 'Every email carries an Unsubscribe link. The same link lets you delete your address from the list. You can also write to {email} from the address you gave and we delete it.',
} as const;
