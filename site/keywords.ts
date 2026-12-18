/**
 * ORDER SEO-1 (Ledger 12/16 11:18 PM): state pages lead with the phrase people type (Google Keyword Planner, US monthly
 * averages, from Market's file). Only the states Ledger listed are here; every other state keeps its own name and game
 * ("Arkansas Cash 3") until section 8 of Market's report is in the repo. LEDGER CHECK: section 8 is not in the repo.
 *   lead   the phrase the title and the first line open with.
 *   aka    the other names people type, said once in the first paragraph ("Also called …").
 *   part   the words before the part-of-day names on the two latest-result headings ("NC Pick 3" → "NC Pick 3 Evening").
 *   parts  where players say another word for the part of the day than the page's own ("Day" in North Carolina).
 *   title / h1  only where the general form cannot carry the phrase (New York: "Win 3").
 * Ruling 4: Cash 3 first in Georgia, Mississippi, Arkansas and Tennessee; both names on Florida's page.
 * Ruling 5: never the name of the results site Ledger named. The site lint blocks it (no-results-site-name).
 */
import type { Stream } from './streams';

export interface Search { lead: string; aka?: string[]; part?: string; parts?: { midday?: string; evening?: string }; title?: string; h1?: string }

export const SEARCH: Record<string, Search> = {
  NC: { lead: 'NC Pick 3', aka: ['NC Lottery Pick 3'], part: 'NC Pick 3', parts: { midday: 'Day' } },
  SC: { lead: 'SC Pick 3', part: 'SC Pick 3' },
  NJ: { lead: 'NJ Pick 3', part: 'NJ Pick 3' },
  KY: { lead: 'KY Pick 3', aka: ['Kentucky Pick 3', 'KY Lottery Pick 3'], part: 'KY Pick 3' },
  GA: { lead: 'Georgia Lottery Cash 3', aka: ['Georgia Cash 3', 'GA Lottery Pick 3'], part: 'GA Cash 3' },
  FL: { lead: 'Florida Lottery Pick 3', aka: ['Florida Pick 3', 'Florida Cash 3'], part: 'Florida Pick 3' },
  NY: {
    lead: 'Win 3', aka: ['Pick 3 NY', 'NY Numbers'], part: 'Win 3',
    title: 'Win 3 Evening & Midday Today: NY Numbers Results',
    h1: 'Win 3 Evening and Midday: New York Numbers results today',
  },
  VA: { lead: 'VA Lottery Pick 3', aka: ['Virginia Lottery Pick Three'], part: 'VA Pick 3' },
  TX: { lead: 'Texas Pick 3', aka: ['Texas Lottery Pick 3'], part: 'Texas Pick 3' },
  PA: { lead: 'PA Pick 3', aka: ['PA Lottery Pick 3'], part: 'PA Pick 3' },
  IL: { lead: 'IL Pick 3', aka: ['Illinois Lottery Pick 3'], part: 'IL Pick 3' },
  OH: { lead: 'Ohio Lottery Pick 3', aka: ['Ohio Pick 3'], part: 'Ohio Pick 3' },
  MI: { lead: 'Michigan Lottery Daily 3', aka: ['Michigan Daily 3', 'Michigan 3 digit'], part: 'Michigan Daily 3' },
  // Ruling 4: Cash 3 first. "TN Pick 3" draws more searches, so it stays on the page as the second name. LEDGER CHECK: "outside
  // Nashville" cannot be told apart on one page; the page leads with Cash 3 for everyone.
  TN: { lead: 'TN Lottery Cash 3', aka: ['Tennessee Cash 3', 'TN Pick 3'], part: 'TN Cash 3' },
  MD: { lead: 'MD Pick 3', aka: ['Maryland Pick 3'], part: 'MD Pick 3' },
};

/** The phrase a page leads with, for every stream. */
export const leadOf = (s: Stream): string => SEARCH[s.code]?.lead ?? `${s.name} ${s.game}`;
export const akaOf = (s: Stream): string[] => SEARCH[s.code]?.aka ?? (s.abbr ? [`${s.abbr} ${s.game}`] : []);
export const partOf = (s: Stream): string => SEARCH[s.code]?.part ?? (s.abbr ? `${s.abbr} ${s.game}` : `${s.name} ${s.game}`);

/**
 * "Prediction" only as the searcher's own question, with our answer after it (order item 3). These whole lines, and nothing
 * else, are spared by the site lint; the word stays barred everywhere else.
 */
export const SEARCH_QUESTIONS = ['Is there a Pick 3 prediction for today?'] as const;
/** SEO-2 A: the same question on a state page, with the state's own game name. The lint spares this exact form for the game names we follow, and nothing else. */
export const predictionQuestion = (game: string): string => `Is there a ${game} prediction for today?`;
