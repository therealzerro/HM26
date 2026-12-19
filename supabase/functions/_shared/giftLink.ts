/**
 * GIFT-PRO-1: the one-use link of a gift. PURE (Web Crypto only): the two server functions, the web app and the tests share it.
 * The token is 32 random bytes. It exists in the link alone: the database keeps its one-way hash, and it stands after the #, which a browser
 * never sends to a server and our page counts cut off. It is in no log, no answer but the one that makes the link, and no list.
 */
export const GIFT_DAYS = [7, 30, 60, 90] as const;
export type GiftDays = (typeof GIFT_DAYS)[number];
export const GIFT_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const GIFT_MARK = '#g=';
/** The link in the operator's own test email. It fits no gift; the page says it was a test. */
export const GIFT_TEST_TOKEN = 'test'.padEnd(43, '_');
export const giftToken = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const giftHash = async (token: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(b => b.toString(16).padStart(2, '0')).join('');
/** `app` = the web app's address. */
export const giftLink = (app: string, token: string): string => `${app}/gift${GIFT_MARK}${token}`;
