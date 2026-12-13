// MKT-107 R1c (Ledger ruling 2026-12-13) — the one-way valve. No Meta- or
// YouTube-bound string names or links the search site, on any tier.
import { lintCaption, lintSearchSite, type SocialTier } from '../lib/social/brandLint';
import { lintBanks } from '../lib/social/captionBanks';
import { lintYoutubeTitle, lintYoutubeDescription, lintInstagramCaption, lintPageText } from '../lib/social/bufferPlan';
import { scanSearchSiteLinks, scanText } from '../scripts/check-search-site-link';
import { SEARCH_SITE_HOST, SEARCH_SITE_ORIGIN } from '../constants/searchSite';

const TIERS: SocialTier[] = [1, 2, 3, 4];
const rules = (text: string, tier: SocialTier) =>
  lintCaption(text, tier).violations.filter(v => v.blocking).map(v => v.rule);

const SPELLINGS = [
  SEARCH_SITE_HOST,
  SEARCH_SITE_ORIGIN,
  `www.${SEARCH_SITE_HOST}/today/`,
  'HitMasterZK.com',
  'hitmasterzk . com',
  'hitmasterzk dot com',
  'hitmasterzk(dot)com',
];

describe('no-search-site-link — blocking on every tier', () => {
  for (const tier of TIERS) for (const s of SPELLINGS) {
    it(`tier ${tier}: "${s}"`, () => {
      expect(rules(`Today's board is at ${s} every morning.`, tier)).toContain('no-search-site-link');
      expect(lintCaption(`See ${s}`, tier).ok).toBe(false);
    });
  }
});

describe('what the rule leaves alone', () => {
  it('the wordmark and the hashtag', () => {
    for (const s of ['HitMaster ZK6', '#HitMasterZK6', 'HITMASTER ZK6 PRO', 'facebook.com/groups/hitmasterzk']) {
      expect(lintSearchSite(s)).toEqual([]);
    }
  });
  it('the free group link', () => {
    expect(lintSearchSite('https://www.facebook.com/groups/3851453614997541')).toEqual([]);
  });
});

describe('the surfaces that carry text to Meta and YouTube', () => {
  it('YouTube title and description, Instagram caption and Page text refuse it', () => {
    const g = 'https://www.facebook.com/groups/3851453614997541';
    expect(lintYoutubeTitle(`The record at ${SEARCH_SITE_HOST}`).problems.join(' ')).toMatch(/no-search-site-link/);
    expect(lintYoutubeDescription(`Full record: ${SEARCH_SITE_ORIGIN} ${g}`, g).problems.join(' ')).toMatch(/no-search-site-link/);
    expect(lintInstagramCaption(`Record on ${SEARCH_SITE_HOST}`).problems.join(' ')).toMatch(/no-search-site-link/);
    expect(lintPageText(`Record on ${SEARCH_SITE_HOST}`).ok).toBe(false);
  });
  it('every caption bank is clean today', () => {
    expect(lintBanks().filter(l => /no-search-site-link/.test(JSON.stringify(l)))).toEqual([]);
  });
});

describe('the repo at rest', () => {
  it('a caption string with the host is a finding; a comment is not', () => {
    expect(scanText('lib/social/x.ts', `const c = 'see ${SEARCH_SITE_HOST}';`).map(f => f.rule)).toEqual(['no-search-site-link']);
    expect(scanText('lib/social/x.ts', `// history: ${SEARCH_SITE_HOST} was parked`)).toEqual([]);
  });
  it('a read of app_config.brand_domain is a finding (R1f)', () => {
    expect(scanText('lib/social/x.ts', `const k = cfg['brand_domain'];`).map(f => f.rule)).toEqual(['brand-domain-unused']);
  });
  it('the tracked repo has no finding', () => {
    expect(scanSearchSiteLinks()).toEqual([]);
  });
});
