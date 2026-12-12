// MKT-95 (Ledger order 2026-12-12) — the Pro offer lint: no retired price, no
// stale Pro link, an exact sign-up link, and the one whitelisted price notice.
// Every price and link here comes from the mirror (constants/proOffer.ts).
import { lintCaption, lintProOffer, type SocialTier } from '../lib/social/brandLint';
import { lintBanks, CAPTION_BANKS } from '../lib/social/captionBanks';
import { assembleCaption } from '../lib/social/captionAssembler';
import { buildReelCaption, samedayProCta, MIDDAY_VERIFY_CTA } from '../scripts/reel-captions';
import { ENDCARDS } from '../scripts/endcard-config';
import { scanProOffer } from '../scripts/check-pro-offer';
import {
  PRO_PRICE_USD, PRO_PRICE_DISPLAY, PRO_PRICE_DISPLAY_CAPS, SOCIAL_PRO_URL, PRO_OFFER_CONFIG,
  RETIRED_PRICE_SAMPLES, STALE_PRO_LINK_SAMPLES, PRICE_NOTICE, priceNoticeActive,
} from '../constants/proOffer';

const TIERS: SocialTier[] = [1, 2, 3, 4];
const rules = (text: string, tier: SocialTier, blockId?: string) =>
  lintCaption(text, tier, { blockId }).violations.filter(v => v.blocking).map(v => v.rule);

describe('mirror', () => {
  it('the display strings are derived from one price', () => {
    expect(PRO_PRICE_DISPLAY).toBe(`$${PRO_PRICE_USD.toFixed(2)}/mo`);
    expect(PRO_PRICE_DISPLAY_CAPS).toBe(PRO_PRICE_DISPLAY.toUpperCase());
    expect(PRO_OFFER_CONFIG.social_pro_url).toBe(SOCIAL_PRO_URL);
    expect(SOCIAL_PRO_URL.endsWith('/subscribe/')).toBe(true);
  });
});

describe('no-old-price — blocking on every tier', () => {
  for (const tier of TIERS) for (const p of RETIRED_PRICE_SAMPLES) {
    it(`tier ${tier}: "${p}"`, () => { expect(rules(`Pro is ${p} today.`, tier)).toContain('no-old-price'); });
  }
  it('the current price is not a retired price', () => {
    expect(lintProOffer(`Pro is ${PRO_PRICE_DISPLAY}.`)).toEqual([]);
    expect(lintProOffer('12.49 and 2.495 and 42,490 are not the retired price')).toEqual([]);
  });
});

describe('no-stale-pro-link — blocking on every tier', () => {
  for (const tier of TIERS) for (const u of STALE_PRO_LINK_SAMPLES) {
    it(`tier ${tier}: ${u}`, () => { expect(rules(`Join: ${u}`, tier)).toContain('no-stale-pro-link'); });
  }
});

describe('pro-link-exact', () => {
  it('the official link passes, with or without sentence punctuation after it', () => {
    expect(lintProOffer(`Join the Pro room: ${SOCIAL_PRO_URL}`)).toEqual([]);
    expect(lintProOffer(`Pro reads them first: ${SOCIAL_PRO_URL}.`)).toEqual([]);
  });
  it('any other facebook sign-up link is blocked', () => {
    const noSlash = SOCIAL_PRO_URL.replace(/\/$/, '');
    for (const u of [noSlash, SOCIAL_PRO_URL.replace('https://www.', 'https://m.'), SOCIAL_PRO_URL.replace('https://', ''), `${SOCIAL_PRO_URL}?ref=x`, SOCIAL_PRO_URL.toLowerCase()]) {
      expect(lintProOffer(`Join: ${u}`).map(v => v.rule)).toContain('pro-link-exact');
    }
  });
  it('a non-sign-up facebook link is not its business', () => {
    expect(lintProOffer('Free group → https://www.facebook.com/groups/3851453614997541')).toEqual([]);
  });
});

describe('the one-time price notice (D4)', () => {
  it('passes tier 4 ONLY under its id and its exact text', () => {
    expect(rules(PRICE_NOTICE.text, 4, PRICE_NOTICE.id)).toEqual([]);
    expect(rules(PRICE_NOTICE.text, 4)).toEqual(expect.arrayContaining(['no-old-price', 'pro-no-pricing']));
    expect(rules(PRICE_NOTICE.text, 4, 'some-other-block')).toContain('no-old-price');
    expect(rules(PRICE_NOTICE.text + ' ', 4, PRICE_NOTICE.id)).toContain('no-old-price');
    expect(rules(PRICE_NOTICE.text.replace('next renewal', 'renewal'), 4, PRICE_NOTICE.id)).toContain('no-old-price');
  });
  it('carries the new price and prints 12/13 through 12/19 only', () => {
    expect(PRICE_NOTICE.text).toContain(`$${PRO_PRICE_USD.toFixed(2)}/month`);
    expect(priceNoticeActive('2026-12-12')).toBe(false);
    expect(priceNoticeActive('2026-12-13')).toBe(true);
    expect(priceNoticeActive('2026-12-19')).toBe(true);
    expect(priceNoticeActive('2026-12-20')).toBe(false);
  });
});

describe('every price-bearing surface reads the mirror', () => {
  it('caption banks: lint-clean, price is a token', () => {
    expect(lintBanks()).toEqual([]);
    expect(JSON.stringify(CAPTION_BANKS)).not.toMatch(/\$\d/);
  });
  it('assembled tier-2 captions carry the config price when given, the mirror otherwise', () => {
    const base = { kind: 'midday_free', facts: null, memory: { recent: [], todayQuestions: [] } };
    let sawPrice = false;
    for (let d = 1; d <= 14; d++) {
      const dateISO = `2026-12-${String(d + 12).padStart(2, '0')}`;
      const a = assembleCaption({ ...base, dateISO, links: { free: 'https://www.facebook.com/groups/3851453614997541', pro: SOCIAL_PRO_URL } });
      expect(a.text).not.toContain('{price_pro}');
      if (a.text.includes(PRO_PRICE_DISPLAY)) sawPrice = true;
      const b = assembleCaption({ ...base, dateISO, links: { free: 'x', pro: SOCIAL_PRO_URL, price: '$7.00/mo' } });
      expect(b.text).not.toContain(PRO_PRICE_DISPLAY);
    }
    expect(sawPrice).toBe(true);
  });
  it('legacy reel captions: free session kinds + same-day verify, 30 days, tier-2 clean', () => {
    const sd = { elapsed: '4h 12m', straights: 1, straightBoard: 'midday' } as any;
    let priced = 0;
    for (let d = 0; d < 30; d++) {
      const iso = new Date(Date.UTC(2026, 11, 13 + d)).toISOString().slice(0, 10);
      for (const k of ['midday_free', 'evening_free', 'verify_midday'] as const) {
        const text = buildReelCaption(k as any, iso, null, k === 'verify_midday' ? sd : null).replace(/\{pro_url\}/g, SOCIAL_PRO_URL);
        expect(lintProOffer(text)).toEqual([]);
        expect(rules(text, 2)).toEqual([]);
        if (text.includes(PRO_PRICE_DISPLAY)) priced++;
      }
    }
    expect(priced).toBeGreaterThan(0);
    expect(MIDDAY_VERIFY_CTA).toContain(PRO_PRICE_DISPLAY);
    expect(samedayProCta(null)).toContain(PRO_PRICE_DISPLAY);
  });
  it('endcards: every priced line carries the caps mirror; none carries a retired price', () => {
    const lines = Object.values(ENDCARDS).flatMap(v => [...v.lines, ...(v.cta?.lines ?? [])]);
    const priced = lines.filter(l => /\$/.test(l));
    expect(priced.length).toBe(5);
    for (const l of priced) expect(l.endsWith(`· ${PRO_PRICE_DISPLAY_CAPS}`)).toBe(true);
    for (const l of lines) expect(lintProOffer(l)).toEqual([]);
  });
});

describe('repo scan', () => {
  it('no retired price, stale link or hard-coded offer value outside the mirror', () => {
    expect(scanProOffer()).toEqual([]);
  });
});
