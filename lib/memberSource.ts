/**
 * One switch between the web app and the phone app (operator, 2026-12-16: the phone app's Results and Track record follow the
 * web app's). The member screens ask lib/memberData.ts and lib/memberAuth.ts. In the web app those ask the server. In the phone
 * app lib/phoneMember.ts answers the same questions from the phone app's own reads. Nothing is set in the member web build.
 */
import type { MemberSession } from './memberAuth';
export interface LocalSource {
  session: MemberSession;
  answer(fn: string, args: Record<string, unknown>): Promise<unknown>;
  home(): Promise<string | null>;
  setHome(code: string): Promise<void>;
}
let local: LocalSource | null = null;
export const localSource = (): LocalSource | null => local;
export const setLocalSource = (s: LocalSource | null): void => { local = s; };

/** The address a link of a member screen has in this app. The web app uses them as written. */
export function appPath(path: string): string {
  if (!local) return path;
  const [p, q] = path.split('?');
  if (p === '/home') return '/(tabs)';
  if (p === '/slates') return '/(tabs)/explore';
  if (p === '/numbers') return '/(tabs)/book';
  if (p === '/my-account') return '/(tabs)/account';
  if (p === '/patterns') return '/pattern-explorer';
  if (p === '/check') return q ? `/draws?${q}` : '/pattern-explorer';
  return path;
}

/**
 * The phone app keeps the app's own voice (CLAUDE.md, Brand voice): no game name and no "lottery" on its screens, which the
 * reels also film. The web app's words are Ledger's and stay as written. `game` is the game's name, dropped in the phone app.
 */
export const appGame = (game: string): string => (local ? '' : game);
export const appWords = (web: string, phone: string): string => (local ? phone : web).replace(/ {2,}/g, ' ').trim();
