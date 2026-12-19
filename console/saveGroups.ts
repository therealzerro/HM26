/**
 * SAVE-GROUP-1: which files one tap saves, and where a group splits. Pure: tested. Phones only; a computer keeps Download on each card.
 *
 * THE SPLIT: 40 MB in one share. On 12/19 a day's reels ran from 5 to 19 MB, so every pair (10 to 13 MB) and Verified + Track Record + Midday verify
 * (38 MB) still go in one. Past that the group gets a second button. No phone maker states a limit; a browser may refuse a share it finds too big, and
 * the whole share has to sit in the page's memory while the sheet is open, beside what is waiting for the next tap.
 * IN MEMORY: at most 64 MB wait for a tap (the groups in order, until that is full), plus the three files the single buttons may hold. A saved group lets
 * its files go and the next one loads. A whole day is about 90 MB, so it is never all held at once.
 */
import { REEL_ORDER, reelRank } from '../constants/reelOrder';
export const SHARE_MB = 40, HOLD_MB = 64, SHARE_FILES = 10, MB = 1_048_576;
export type GroupId = 'briefs' | 'allday' | 'midday' | 'results' | 'evening' | 'publics';
export interface SaveFile { id: string; kind: string; src: string; name: string; type: string; /** null = not known yet: counted at the biggest seen */ bytes: number | null }
export interface Part { group: GroupId; files: SaveFile[] }

export const groupOf = (kind: string): GroupId | null =>
  kind.startsWith('brief_') ? 'briefs' : kind === 'record_public' || kind === 'verify' || kind === 'verify_midday' ? 'results' : kind.endsWith('_public') ? 'publics'
    : (/^(allday|midday|evening)_(free|pro)$/.exec(kind)?.[1] as GroupId | undefined) ?? null;
/** In the order he posts: a group stands where its first reel stands. Briefs first. */
export const GROUPS: readonly GroupId[] = ['briefs', ...new Set(REEL_ORDER.flatMap(r => groupOf(r.kind) ?? []))];
export const sizeOf = (f: SaveFile): number => f.bytes ?? (f.type === 'image/png' ? 1 : 19) * MB;
export const total = (files: readonly SaveFile[]): number => files.reduce((n, f) => n + sizeOf(f), 0);
const rank = (f: SaveFile) => (f.kind === 'brief_pro' ? -2 : f.kind === 'brief_free' ? -1 : reelRank(f.kind));

/** Puts new files in. A file never moves from the button it is on, so a share that is open is never changed under his thumb. Returns what changed. */
export function place(parts: Part[], files: readonly SaveFile[]): Part[] {
  const touched = new Set<Part>();
  for (const f of [...files].sort((a, b) => rank(a) - rank(b))) {
    const group = groupOf(f.kind); if (!group || parts.some(p => p.files.some(x => x.id === f.id))) continue;
    const mine = parts.filter(p => p.group === group);
    let p = mine.find(x => total(x.files) + sizeOf(f) <= SHARE_MB * MB && x.files.length < SHARE_FILES);
    if (!p) { p = { group, files: [] }; const after = parts.findIndex(x => GROUPS.indexOf(x.group) > GROUPS.indexOf(group)); parts.splice(after < 0 ? parts.length : after, 0, p); }
    p.files.push(f); p.files.sort((a, b) => rank(a) - rank(b)); touched.add(p);
  }
  return [...touched];
}
/** What a tap shares: the files not saved yet; all of them once everything is saved. */
export const toSave = (p: Part, saved: ReadonlySet<string>): SaveFile[] => { const left = p.files.filter(f => !saved.has(f.id)); return left.length ? left : p.files; };
export const allSaved = (p: Part, saved: ReadonlySet<string>): boolean => p.files.every(f => saved.has(f.id));
