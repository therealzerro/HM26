/**
 * OPS-14 (Ledger 2026-12-15 8:57 PM, section 3) — who our email comes from, in one place.
 *
 * The sign-in email is sent by the sign-in service through the mail settings the OPERATOR types there; nothing in this
 * repo sends it. These values are what those settings must hold, and what every email this repo builds must use.
 * No key, password or host login belongs in this file.
 */
import { MEMBER_HELP_EMAIL, SEARCH_SITE_HOST } from './searchSite';

/** Sign-in mail only (authenticated at the mail provider 2026-12-15). */
export const MAIL_HOST = `mail.${SEARCH_SITE_HOST}`;
/**
 * List mail only: the daily board and every MAIL-1 email (Ledger 2026-12-15 9:36 PM), so a complaint about list mail never
 * touches sign-in delivery. NOT SET UP YET: it must be authenticated at the provider before any list email is sent.
 */
export const LIST_MAIL_HOST = `news.${SEARCH_SITE_HOST}`;
export const SENDER_NAME = 'HitMaster ZK6';
export const SIGN_IN_SENDER = `signin@${MAIL_HOST}`;
/** Where a reply goes, on every email we build. */
export const REPLY_TO = MEMBER_HELP_EMAIL;
/** The Amazon sender, kept for the switch back (docs/ops14_mail_switch_check.md). Not in use while Amazon's test mode stands. */
export const SIGN_IN_SENDER_FALLBACK = `signin@auth.${SEARCH_SITE_HOST}`;

/** Emails a day, all kinds together (the provider's free plan). */
export const MAIL_DAY_CAP = 300;
/** Kept back each day for sign-in links. List mail may never use it. */
export const SIGN_IN_RESERVE = 100;
/** The most list emails in one day. Past this the run stops and reports; nothing is queued to the next day. */
export const LIST_DAY_CAP = MAIL_DAY_CAP - SIGN_IN_RESERVE;
/** A list email's sender must sit on LIST_MAIL_HOST, never on the sign-in one. */
export const isListSender = (address: string): boolean => /^[a-z0-9._-]+@[a-z0-9.-]+$/.test(address) && address.endsWith(`@${LIST_MAIL_HOST}`);
