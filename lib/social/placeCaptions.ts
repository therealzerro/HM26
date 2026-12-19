/**
 * ROUTES-1 (Ledger 12/19 1:20 AM ET): one caption per place a reel is posted to, each ending in that place's own code. The places are postLink.ts's map.
 * The Page and the groups take the reel caption; Instagram and YouTube take bufferPlan.ts's texts, with its titles and word checks.
 * Read by the reel run (stored on the reel's row for the console) and by the day's PDF. No RN imports.
 */
import { buildBufferTexts } from './bufferPlan';
import { placesOf, type Room } from './postLink';
import { stripWebApp, withWebApp } from './webAppCaption';

export interface PlaceCaption { room: Room; text: string; /** YouTube only. */ title?: string }
/** `caption`: the reel's words, with or without our own block. A YouTube or Instagram text that fails its word check is left out, and said. */
export function placeCaptions(o: { kind: string; caption: string; day: string; proWeek: boolean; live?: boolean; warn?: (line: string) => void }): PlaceCaption[] {
  const words = stripWebApp(o.caption);
  return placesOf(o.kind).flatMap((room): PlaceCaption[] => {
    if (room !== 'instagram' && room !== 'youtube') return [{ room, text: withWebApp(words, { kind: o.kind, proWeek: o.proWeek, day: o.day, live: o.live, room }) }];
    const t = buildBufferTexts({ kind: o.kind, reel_date: o.day, caption: words }, { proWeekOpen: o.proWeek }, o.day, o.live);
    const bad = room === 'instagram' ? t.lint.ig.problems : [...(t.lint.ytTitle?.problems ?? []), ...(t.lint.ytDescription?.problems ?? ['not a YouTube reel'])];
    if (bad.length) { o.warn?.(`${o.kind}: the ${room} caption is left out: ${bad.join(' | ')}`); return []; }
    return [room === 'instagram' ? { room, text: t.igCaption } : { room, text: t.ytDescription!, title: t.ytTitle! }];
  });
}
