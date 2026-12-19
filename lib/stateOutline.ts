/** RECORD-2 Part 5: the outline behind the ZK30 tiles, for the app (by stream code) and as the one small file the site and the join page serve (by page name). */
import { STATE_OUTLINES } from '@/constants/stateOutlines';
import { STREAMS } from '@/site/streams';

/** [width, height, path], or null: the explainer then shows the tiles alone. */
export const outlineOf = (code: string | null | undefined) => (code ? STATE_OUTLINES[code] ?? null : null);
export const outlinesJson = (): string => JSON.stringify(Object.fromEntries(STREAMS.filter(s => STATE_OUTLINES[s.code]).map(s => [s.slug, STATE_OUTLINES[s.code]]))) + '\n';
