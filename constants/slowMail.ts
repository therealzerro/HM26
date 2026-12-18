/**
 * MAIL-DELAY-1 (Ledger 12/17 11:05 PM ET): Yahoo and AOL hold back the first email from a new sending domain, sometimes for
 * hours. Until our domain has a record with them, an address at one of their domains gets one more line on the check-your-email
 * screens, and a mark in the console's unfinished sign-ins. Pure: one pattern, used by the web app, the join page and the console.
 */
/** Mail run by Yahoo (which also runs AOL's and Verizon's, and AT&T's mail domains). Lower-case domain, whole match. */
export const SLOW_MAIL_DOMAIN = /^(?:yahoo\.[a-z]{2,3}(?:\.[a-z]{2})?|ymail\.com|rocketmail\.com|aol\.[a-z]{2,3}(?:\.[a-z]{2})?|aim\.com|verizon\.net|att\.net|sbcglobal\.net|bellsouth\.net)$/;
export function slowMail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  const at = email.lastIndexOf('@');
  return at > 0 && SLOW_MAIL_DOMAIN.test(email.slice(at + 1).trim().toLowerCase());
}
/** Ledger's line, word for word. */
export const SLOW_MAIL_LINE = 'Yahoo and AOL mail can be slow. If it has not arrived in two minutes, tap Send it again.';
/** The console's mark on an unfinished sign-in. */
export const SLOW_MAIL_MARK = 'mail may be delayed';
