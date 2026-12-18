/**
 * SEO-2 C: the share picture of a state page (and its draw-part pages): site/assets/og/<slug>.png, drawn by scripts/site-og.ts
 * and committed. A state with no picture on disk keeps the site's general one.
 */
import { existsSync } from 'fs';
import { join } from 'path';
import type { Stream } from './streams';

/** The one line under the state and game name (Ledger 12/18 1:00 AM, ruled). No number, no count, no claim, no promise of a time. */
export const ogLine = (s: Pick<Stream, 'name' | 'game'>): string => `${s.name} ${s.game} results and draw history.`;
/** The site's general share picture, for every page that is not a state's: a PNG, because Facebook, X and iMessage draw no SVG. */
export const OG_SITE_LINE = 'Six signals a day, graded in the open';
export const OG_SITE_PATH = '/og.png';
export const ogSiteFile = (): string => join(__dirname, 'assets', 'og', '_site.png');
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const ogFile = (s: Pick<Stream, 'slug'>): string => join(__dirname, 'assets', 'og', `${s.slug}.png`);
export const ogPath = (s: Pick<Stream, 'slug'>): string | null => (existsSync(ogFile(s)) ? `/og/${s.slug}.png` : null);
