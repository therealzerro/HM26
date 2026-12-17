// MKT-107 R1c (Ledger ruling 2026-12-13) — the one-way valve. No Meta- or
// YouTube-bound string names or links the search site, on any tier.
import { lintCaption, lintSearchSite, type SocialTier } from '../lib/social/brandLint';
import { lintBanks } from '../lib/social/captionBanks';
import { lintYoutubeTitle, lintYoutubeDescription, lintInstagramCaption, lintPageText } from '../lib/social/bufferPlan';
import { scanSearchSiteLinks, scanText } from '../scripts/check-search-site-link';
import { JOIN_HOST, JOIN_LINK_LIVE, SEARCH_SITE_HOST, SEARCH_SITE_ORIGIN, valveHits } from '../constants/searchSite';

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
    for (const s of ['HitMaster ZK6', '#HitMasterZK6', 'HITMASTER ZK6 PRO', 'facebook.com/HitMasterapp']) {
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

// RULE CHANGE 2026-12-15 (Ledger order): the valve covers the member app; the join page is the one exception, once turned on.
describe('the valve covers the member app; the join page is the single exception', () => {
  const r = (t: string, live?: boolean) => valveHits(t, live).map(h => h.rule);
  it('the member app is blocked however it is addressed', () => {
    for (const s of [`app.${SEARCH_SITE_HOST}`, `https://app.${SEARCH_SITE_HOST}/home`, 'hitmasterzk-app.pages.dev', 'https://preview.hitmasterzk-app.pages.dev/sign-in']) {
      expect(r(`Sign in at ${s}`)).toEqual(['no-member-app-link']);
      for (const tier of TIERS) expect(lintCaption(`Sign in at ${s}`, tier).ok).toBe(false);
    }
  });
  it('our other test addresses are blocked too (site preview, join test address)', () => {
    for (const s of ['hitmasterzk.pages.dev', 'hitmasterzk-join.pages.dev']) expect(r(`see ${s}`)).toEqual(['no-member-app-link']);
  });
  it('the join address is blocked until the operator turns it on, and is the only one allowed after', () => {
    expect(JOIN_LINK_LIVE).toBe(true); // PW8 2026-12-17: the operator turned both Facebook switches on.
    expect(r(`Get the board by email: https://${JOIN_HOST}/?src=fb_group`, false)).toEqual(['join-link-not-live']);
    expect(r(`Get the board by email: https://${JOIN_HOST}/?src=fb_group`, true)).toEqual([]);
    // On (PW8): the join address passes on every tier; the site and the member app stay blocked.
    for (const tier of TIERS) expect(lintCaption(`https://${JOIN_HOST}`, tier).ok).toBe(true);
    for (const tier of TIERS) for (const h of [SEARCH_SITE_HOST, `app.${SEARCH_SITE_HOST}`]) expect(lintCaption(`https://${h}`, tier).ok).toBe(false);
  });
  it('turning the join page on opens nothing else', () => {
    for (const s of [SEARCH_SITE_HOST, `www.${SEARCH_SITE_HOST}`, `app.${SEARCH_SITE_HOST}`, `join.x.${SEARCH_SITE_HOST}`, `xjoin.${SEARCH_SITE_HOST}`, 'join dot hitmasterzk dot com', 'join . hitmasterzk.com']) expect(r(`see ${s}`, true).length).toBe(1);
    expect(r(`https://${JOIN_HOST} and ${SEARCH_SITE_ORIGIN}/today/`, true)).toEqual(['no-search-site-link']);
  });
});
