/** MAIL-1 sample context: made-up numbers and addresses, for tests and previews only. Never sent. */
import type { MailCtx, Scored, Stamped } from '../lib/mail1';
import { LIST_MAIL_HOST } from '../constants/mail';
import { SEARCH_SITE_HOST } from '../constants/searchSite';
import { SOCIAL_PRO_URL } from '../constants/proOffer';
import { FREE_GROUP_URL } from '../constants/social';

const st = (n: string, m?: [string, string, boolean]): Stamped => ({ n, match: m ? { state: m[0], draw: m[1], exact: m[2] } : null });

/** Made-up scores for made-up numbers. */
export const sampleScores = (numbers: readonly string[]): Scored[] => numbers.map((n, i) => ({ n, score: 94 - i * 3, b: 89 - i * 4, p: 97 - i * 5, c: 73 + i * 3, d: 84 - i * 9 }));
export function sampleCtx(over: Partial<MailCtx> = {}): MailCtx {
  const app = `https://app.${SEARCH_SITE_HOST}`;
  return {
    date: '2026-12-17', state: 'Ohio',
    today: { numbers: ['418', '905', '273', '660', '137', '582'], graded: false },
    scores: { allday: sampleScores(['418', '905', '273', '660', '137', '582']), midday: sampleScores(['061', '447', '928', '305', '712', '859']), evening: sampleScores(['230', '674', '519', '088', '946', '127']), cover: sampleScores(['418', '905', '273', '660', '137', '582']) },
    yesterday: [st('274', ['Florida', 'Midday', true]), st('016'), st('583'), st('729', ['Texas', 'Evening', false]), st('340'), st('891')],
    three: { allday: ['418', '905', '273', '660', '137', '582'], midday: ['061', '447', '928', '305', '712', '859'], evening: ['230', '674', '519', '088', '946', '127'] },
    threeYesterday: {
      allday: [st('274', ['Florida', 'Midday', true]), st('016'), st('583'), st('729', ['Texas', 'Evening', false]), st('340'), st('891')],
      midday: [st('152'), st('638'), st('407', ['Ohio', 'Midday', false]), st('925'), st('361'), st('780')],
      evening: [st('513'), st('094'), st('826'), st('247'), st('670'), st('358')],
    },
    proOpen: true, middayToday: ['061', '447', '928', '305', '712', '859'],
    midday: { code: 'OH', number: '407', date: '2026-12-16' }, did: { plays: 3, tracked: 2 },
    drawn: { n: '580', as: '058', state: 'Ohio', draw: 'Evening', date: '2026-12-16' },
    giftDays: 30, tracked: 2, paused: 0, proWeekEnds: '2026-12-23', stepsDone: 2,
    week: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((day, i) => ({
      day, boards: 3, matches: i === 2 ? [{ state: 'Florida', draw: 'Midday', n: '274', exact: true }] : i === 5 ? [{ state: 'Texas', draw: 'Evening', n: '729', exact: false }] : [],
    })),
    theirDrawn: ['517'], statesFollowed: ['Ohio', 'Florida'],
    proWeekOpen: true, features: ['tracking', 'search_all', 'my_states', 'history_tools', 'checklist'],
    urls: {
      signIn: `${app}/sign-in`, app: `${app}/home`, proSheet: `${app}/home?pro=1`, record: `https://${SEARCH_SITE_HOST}/record/`,
      freeGroup: FREE_GROUP_URL, proFacebook: SOCIAL_PRO_URL,
      track: `${app}/track`, states: `${app}/states`, search: `${app}/check`, gift: `${app}/gift`,
      unsubscribe: 'https://example.com/u/SAMPLE', settings: 'https://example.com/s/SAMPLE', anchor: `https://${SEARCH_SITE_HOST}/anchor.jpg`,
    },
    postalAddress: '100 Sample Street, Sample City, ST 00000',
    sender: `board@${LIST_MAIL_HOST}`,
    ...over,
  };
}
