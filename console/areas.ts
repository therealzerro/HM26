/**
 * CONSOLE-3 (Ledger 12/17 9:45 PM): eleven tabs become five areas. A section is one screen inside an area.
 * Nothing lost: every tab the console had has a home in MOVED, and a test holds that (__tests__/console3.test.ts).
 * Looks and layout only: a section runs the same code its tab ran.
 */
export const AREAS = {
  today: ['today'],
  members: ['members', 'requests', 'pro', 'roster'],
  results: ['import', 'times', 'howto'],
  growth: ['counts', 'visits', 'list'],
  settings: ['switches', 'payments', 'log', 'session'],
} as const;
export type Area = keyof typeof AREAS;
export type Section = typeof AREAS[Area][number];
export const areaOf = (s: Section): Area => (Object.keys(AREAS) as Area[]).find(a => (AREAS[a] as readonly string[]).includes(s))!;

/** The eleven tabs of 12/17 and the two things that sat in the header, each with where it lives now. */
export const OLD_TABS = ['today', 'requests', 'import', 'switches', 'pro', 'members', 'roster', 'list', 'log', 'payments', 'howto'] as const;
export const MOVED: Record<string, { to: Section[]; note: string }> = {
  today: { to: ['today'], note: 'The same screen, with three fast paths added under the answer.' },
  requests: { to: ['requests'], note: 'Members, Requests. The waiting count shows on the Members place and on the section.' },
  import: { to: ['import'], note: 'Results, Import. Corrections and held results are on the same screen as before.' },
  switches: { to: ['switches'], note: 'Settings, Switches. The Pro-week card is still here.' },
  pro: { to: ['pro'], note: 'Members, Pro. Claims, grants by hand and the claim link.' },
  members: { to: ['members', 'counts', 'list'], note: 'Split in three: the member list and a member\'s page stay in Members; the count panels go to Growth, Counts; the one-address list check goes to Growth, Email list.' },
  roster: { to: ['roster'], note: 'Members, Roster.' },
  list: { to: ['list'], note: 'Growth, Email list.' },
  log: { to: ['log'], note: 'Settings, Log.' },
  payments: { to: ['payments'], note: 'Settings, Payments.' },
  howto: { to: ['howto'], note: 'Results, How to play. The where-to-play link is on the same screen as before.' },
  'sign out': { to: ['session'], note: 'Settings, Session: who is signed in, when the next code is asked, Sign out, Sign me out everywhere.' },
};
