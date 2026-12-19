/**
 * BRIEF-2 (Ledger 12/19 2:45 AM ET): what stands on the glass of the two framed daily briefs, Pro and Member. Pure: no read, tested.
 * The frames (the Anchor, the screen) are untouched. Every word the glass draws is in the model, and lintFrame() reads the model.
 *
 * What a tier may hold is settled in the DATA, not in the drawing: all three boards of a Member brief have a score and no digit field (OPEN-TIMES-1),
 * because the read never asked for one (lib/social/frameBriefData.ts). Yesterday comes whole from BEST-BOARD-1's one function, its opening rule
 * included: a Pro board not open to Free yet is covered, with "Straight" or "Box" and nothing else (lib/bestBoard.ts).
 */
import { BEST_COPY } from '@/constants/bestBoardCopy';
import { FREE_TIME, PRO_TIME } from '@/constants/openTimes';
import { PRO_PRICE_DISPLAY } from '@/constants/proOffer';
import { SEARCH_SITE_HOST } from '@/constants/searchSite';
import type { BestDay } from '@/lib/bestBoard';
import type { GradedTile } from '@/lib/homeGraded';
import type { Scope } from '@/lib/memberData';
import { lintStrings, type BriefLintResult } from './briefLint';
import { postLink } from './postLink';

export type FrameTier = 'pro' | 'free';
export const BRIEF_KIND: Record<FrameTier, string> = { pro: 'brief_pro', free: 'brief_free' };

/** The words. Ledger's, but where marked MINE. No count of matches, in any form. */
export const FRAME_COPY = {
  brand: 'HITMASTER', accent: 'ZK6', kicker: { pro: 'PRO BRIEF', free: 'MEMBER BRIEF' },
  board: { midday: 'MIDDAY', evening: 'EVENING', allday: 'ALL-DAY' } as Record<Scope, string>,
  score: 'ZK6 {n}', covered: 'PRO HAS THIS BOARD NOW',
  best: `${BEST_COPY.button} board`, bestDay: `${BEST_COPY.buttonDay} board`,
  noMatch: "Yesterday's results: {Board} board", noMatchDay: "{weekday}'s results: {Board} board",   // MINE: a day with no match on any board has no "best"
  kind: { straight: 'Straight', box: 'Box' }, legend: { straight: 'exact order', box: 'any order' },
  cta: { pro: 'All 18 in the app → {link}', free: `Today's six open ${FREE_TIME.allday} in the app → {link}` },
  /** Under the Member brief's All-Day row (Ledger 12/19 5:25 AM, word for word). */
  scoreLine: `ZK6 score: how each of today's six sits across past draws in 42 states & provinces. The numbers open at ${FREE_TIME.allday} in the app.`,
  sub: { pro: 'Subscribed on Facebook? Sign in with the same email. Pro turns on by itself.', free: `All 18 with Pro · ${PRO_PRICE_DISPLAY} · Pro opens ${PRO_TIME}` },
  foot: 'Picked by the ZK6 engine. Graded across 42 states & provinces. No ranking makes any combination likelier.',
  triple: '⚡ TRIPLE BOARD SIGNAL',   // MKT-87's title; the ember tiles show which number
} as const;

/** One tile as it was read. A covered one has no digits and no set at all. */
export type OpenPick = { score: number | null; digits: string; set: string; triple?: boolean };
export type CoveredPick = { score: number | null };
export interface FrameBriefData { tier: FrameTier; date: string; boards: ({ scope: Scope; covered: false; picks: OpenPick[] } | { scope: Scope; covered: true; picks: CoveredPick[] })[]; best: BestDay | null }

/** In the engine's order. No place is printed: the order is not the score's (Ledger 12/19 4:30 AM, fix 1). */
export interface FrameTile { score: string | null; digits?: string; set?: string; triple?: boolean }
/** `has`: the line beside a Pro board's name. `own`: Free's own board, still shut: purple, not gold. `line`: what stands under the row. */
export interface FrameBoard { label: string; covered: boolean; own?: boolean; has: string | null; line: string | null; tiles: FrameTile[] }
export interface FrameDone { digits: string | null; type: 'straight' | 'box' | null; under: string | null }
export interface FrameModel { tier: FrameTier; date: string; kicker: string; triple: string | null; boards: FrameBoard[]; yesterday: { title: string; covered: boolean; tiles: FrameDone[] } | null; cta: string; sub: string; foot: string }

/** Pro reads its boards in the day's order; the Member brief opens with Free's own board. */
export const boardOrder = (tier: FrameTier): readonly Scope[] => (tier === 'pro' ? ['midday', 'evening', 'allday'] : ['allday', 'midday', 'evening']);
const braces = (set: string) => `{${set.replace(/\D/g, '').split('').sort().join(',')}}`;
const score = (n: number | null) => (n == null ? null : FRAME_COPY.score.replace('{n}', String(Math.round(Math.min(100, n)))));

/** "GA evening" as the glass writes it: "GA Evening". Two names are too long for a small tile and lose only what their draw does not need. */
export function glassPlace(draw: string): string {
  const s = draw.replace(/ daily draw$/, ' Daily').replace(/ (evening|midday|day|night)$/, (_, w: string) => ` ${w[0].toUpperCase()}${w.slice(1)}`);
  return s.length <= 13 ? s : s.replace(/ Daily$/, '').replace(/ Evening$/, ' Eve');
}

const doneTile = (covered: boolean) => (t: GradedTile): FrameDone => covered
  ? { digits: null, type: t.type, under: t.type && FRAME_COPY.kind[t.type] }
  : { digits: t.digits, type: t.type, under: t.type && t.draw ? glassPlace(t.draw) : null };

export function frameModel(d: FrameBriefData): FrameModel {
  const b = d.best?.boards[d.best.best], prior = d.best && d.best.date !== new Date(Date.parse(d.date + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const words = d.best?.any ? (prior ? FRAME_COPY.bestDay : FRAME_COPY.best) : prior ? FRAME_COPY.noMatchDay : FRAME_COPY.noMatch;
  return {
    tier: d.tier, date: d.date, kicker: FRAME_COPY.kicker[d.tier],
    triple: d.tier === 'pro' && d.boards.some(x => !x.covered && x.picks.some(p => p.triple)) ? FRAME_COPY.triple : null,
    boards: boardOrder(d.tier).flatMap((scope): FrameBoard[] => {
      const x = d.boards.find(y => y.scope === scope); if (!x) return [];
      const own = x.covered && scope === 'allday';
      return [{ label: FRAME_COPY.board[scope], covered: x.covered, ...(own ? { own } : {}), has: x.covered && !own ? FRAME_COPY.covered : null, line: own ? FRAME_COPY.scoreLine : null, tiles: x.covered
        ? x.picks.map(p => ({ score: score(p.score) }))
        : x.picks.map(p => ({ score: score(p.score), digits: p.digits, set: braces(p.set), ...(p.triple && d.tier === 'pro' ? { triple: true } : {}) })) }];
    }),
    yesterday: d.best && b ? {
      title: words.replace('{Board}', BEST_COPY.board[d.best.best]).replace('{weekday}', new Date(`${d.best.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })),
      covered: b.covered, tiles: b.tiles.map(doneTile(b.covered)),
    } : null,
    cta: FRAME_COPY.cta[d.tier].replace('{link}', postLink(SEARCH_SITE_HOST, BRIEF_KIND[d.tier], d.date)), sub: FRAME_COPY.sub[d.tier], foot: FRAME_COPY.foot,
  };
}

/** Every string the glass draws, in reading order. */
export function frameStrings(m: FrameModel): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [], add = (where: string, text: string | null | undefined) => { if (text) out.push({ where, text }); };
  add('brand', `${FRAME_COPY.brand} ${FRAME_COPY.accent}`); add('kicker', m.kicker); add('triple', m.triple);
  for (const b of m.boards) { add('board', b.label); add('board.covered', b.has); for (const t of b.tiles) add('board.tile', [t.score, t.digits, t.set].filter(Boolean).join(' ')); add('board.line', b.line); }
  if (m.yesterday) { add('yesterday', m.yesterday.title); add('legend', FRAME_COPY.legend.straight); add('legend', FRAME_COPY.legend.box); for (const t of m.yesterday.tiles) add('yesterday.tile', [t.digits, t.under].filter(Boolean).join(' · ')); }
  add('cta', m.cta); add('cta.sub', m.sub); add('foot', m.foot);
  return out;
}
/** The word check, and the shape: the bar says "All 18" and "six", so a brief with a board missing or short is refused, never drawn. */
export function lintFrame(m: FrameModel): BriefLintResult {
  const r = lintStrings(m.tier === 'pro' ? 4 : 2, frameStrings(m), { webApp: true, brief: true });
  const bad = [...boardOrder(m.tier).map(s => FRAME_COPY.board[s]).filter(l => m.boards.find(b => b.label === l)?.tiles.length !== 6).map(l => ({ where: 'board', text: l, term: `${l} is not stored with six numbers yet`, rule: 'board-missing' })),
    ...m.boards.filter(b => b.covered ? b.tiles.some(t => t.digits || t.set) : m.tier === 'free').map(b => ({ where: 'board', text: b.label, term: "a board of today is not covered", rule: 'digit-on-member-brief' }))];
  return { ...r, ok: r.ok && !bad.length, violations: [...r.violations, ...bad] };
}
