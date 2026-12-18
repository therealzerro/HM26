/**
 * SEO-2 C: the share picture of a state page (and its draw-part pages): site/assets/og/<slug>.png, drawn by scripts/site-og.ts
 * and committed. A state with no picture on disk keeps the site's general one.
 */
import { existsSync } from 'fs';
import { join } from 'path';
import type { Stream } from './streams';

/** The one line under the state and game name. No number, no count, no claim. LEDGER CHECK (words). */
export const OG_LINE = 'Results, updated after every draw';
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const ogFile = (s: Pick<Stream, 'slug'>): string => join(__dirname, 'assets', 'og', `${s.slug}.png`);
export const ogPath = (s: Pick<Stream, 'slug'>): string | null => (existsSync(ogFile(s)) ? `/og/${s.slug}.png` : null);
