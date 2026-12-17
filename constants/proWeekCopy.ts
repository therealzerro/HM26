/**
 * ORDER PRO-WEEK-1 (Ledger 2026-12-16 10:18 PM ET), member app words, exactly as ordered.
 * The price is the live constant (constants/proOffer.ts); the door is the existing Facebook Pro link. Never a countdown.
 */
import { PRO_PRICE_USD } from './proOffer';
import { PAY_COPY } from './payCopy';

export const PRO_WEEK_COPY = {
  /** The small header line while a member's Pro week runs. */
  header: 'Pro week: ends {weekday}, {date}.',
  /** Home, the day before the end date. */
  daySix: `Your Pro week ends tomorrow. Keep Pro for $${PRO_PRICE_USD.toFixed(2)} a month.`,
  daySixButton: PAY_COPY.main,   // PAY-2: the one main button, every Pro offer
  /** The Pro sheet, after the week has ended. */
  ended: 'Your Pro week ended {date}. Everything you saved is still here.',
} as const;
