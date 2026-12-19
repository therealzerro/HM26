/**
 * CONTENT-LEDGER-1 part C: the Content -> revenue card's sums. Pure: tested. The console takes nothing from the app, so the two letters of each
 * reel kind are written here again; a test holds them equal to lib/social/postLink.ts.
 */
import type { ContentData, WeekData } from './types';

export type Room = 'free_group' | 'pro_group' | 'public_page' | 'instagram' | 'youtube';
export const KIND_CODES: Record<string, [kind: string, room: Room]> = {
  af: ['allday_free', 'free_group'], ap: ['allday_pro', 'pro_group'], aw: ['allday_public', 'public_page'], mf: ['midday_free', 'free_group'], mp: ['midday_pro', 'pro_group'],
  ef: ['evening_free', 'free_group'], ep: ['evening_pro', 'pro_group'], vf: ['verify', 'free_group'], vp: ['verify_pro', 'pro_group'], vw: ['verify_public', 'public_page'],
  sf: ['verify_midday', 'free_group'], rx: ['record_public', 'free_group'], bp: ['brief_pro', 'pro_group'], bf: ['brief_free', 'free_group'],
};
/** ROUTES-1: the reels he posts somewhere else than the room their two letters mean, or to more than one place. */
export const PLACES: Record<string, readonly Room[]> = { allday_free: ['public_page'], verify_midday: ['public_page', 'free_group'], record_public: ['free_group', 'youtube', 'instagram'] };
export const placesOf = (kind: string): readonly Room[] => PLACES[kind] ?? Object.values(KIND_CODES).filter(k => k[0] === kind).map(k => k[1]);
/** Pictures, not reels. */
export const BRIEFS: readonly string[] = ['brief_pro', 'brief_free'];
/** The two fixed links in our channel profiles. */
export const PROFILES = { yt: 'youtube_profile', ig: 'instagram_profile' } as const;
const AWAY: Record<string, Room> = { w: 'public_page', i: 'instagram', y: 'youtube' };
/** Ledger's and the operator's own figures (12/18): a usual day is 18 batches of 10 groups, a full day 47, about 17 clicks a batch. Worked out, never counted. */
export const CROSS = { usual: 18, full: 47, clicks: 17, minutes: [40, 120] as const };

export interface Sums { signups: number; accounts: number; weeks: number }
export interface Post extends Sums { kind: string; room: Room; day: string; posted_at: string | null }
export interface Money { n: number; usd: number; unknown: number; sale: number }
export interface Week extends Sums, Money { from: string; to: string; posts: number }
export type From = Room | 'youtube_profile' | 'instagram_profile' | /** PRO7-1: /pro7 */ 'pro7_offer' | 'elsewhere' | 'none';
export interface ContentView { now: Week; before: Week; posts: Post[]; rooms: (Sums & { room: From; posts: number })[]; days: (Sums & Money & { day: string; posts: number })[] }

/** A stored source read back: one of our posts, another tag of ours, or nothing stored. `on` = the day the person arrived, which gives the year. */
export function readTag(tag: string, on: string): { room: From; kind?: string; day?: string } {
  if (!tag) return { room: 'none' };
  if (tag === 'yt' || tag === 'ig') return { room: PROFILES[tag] };
  if (tag === 'pro7') return { room: 'pro7_offer' };
  const m = /^([a-z]{2})([wiy]?)(\d{2})(\d{2})$/.exec(tag), k = m && KIND_CODES[m[1]]; if (!m || !k) return { room: 'elsewhere' };
  const md = `${m[3]}-${m[4]}`, y = Number(on.slice(0, 4));
  return { room: m[2] ? AWAY[m[2]] : k[1], kind: k[0], day: `${md > on.slice(5) ? y - 1 : y}-${md}` };
}
const back = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
export function contentView(d: ContentData, days = 7): ContentView {
  const from = back(d.to, days - 1), zero = (): Sums => ({ signups: 0, accounts: 0, weeks: 0 });
  const add = (a: Sums, t: Sums) => { a.signups += t.signups; a.accounts += t.accounts; a.weeks += t.weeks; };
  const week = (a: string, b: string): Week => {
    const w: Week = { from: a, to: b, posts: 0, ...zero(), n: 0, usd: 0, unknown: 0, sale: 0 }, on = (x: string) => x >= a && x <= b;
    w.posts = d.posts.filter(p => on(p.day)).length; d.tags.filter(t => on(t.day)).forEach(t => add(w, t));
    d.paying.filter(p => on(p.day)).forEach(p => { w.n += p.n; w.usd += p.usd; w.unknown += p.unknown; w.sale += p.sale ?? 0; }); return w;
  };
  const posts: Post[] = d.posts.filter(p => p.day >= from).flatMap(p => placesOf(p.kind).map(at => ({ kind: p.kind, room: at, day: p.day, posted_at: p.posted_at, ...zero() })));   // one row a place
  // BRIEF-2: the two framed briefs are pictures, not reels, so no reel row holds them. The reel run makes both: each day with a reel gets their two rows. Never in "Reels made".
  for (const day of new Set(posts.map(p => p.day))) for (const kind of BRIEFS) posts.push({ kind, room: placesOf(kind)[0], day, posted_at: null, ...zero() });
  const rooms = new Map<From, Sums & { room: From; posts: number }>();
  const room = (r: From) => { let x = rooms.get(r); if (!x) rooms.set(r, x = { room: r, posts: 0, ...zero() }); return x; };
  posts.forEach(p => { if (!BRIEFS.includes(p.kind)) room(p.room).posts++; });
  for (const t of d.tags) {
    if (t.day < from) continue;
    const at = readTag(t.tag, t.day); add(room(at.room), t);
    if (!at.kind) continue;
    let p = posts.find(x => x.kind === at.kind && x.day === at.day && x.room === at.room);   // an older post still bringing people in gets its own row
    if (!p) posts.push(p = { kind: at.kind, room: at.room as Room, day: at.day!, posted_at: null, ...zero() });
    add(p, t);
  }
  const score = (p: Sums) => p.weeks * 1e6 + p.accounts * 1e3 + p.signups;
  const order: From[] = ['free_group', 'pro_group', 'public_page', 'youtube', 'youtube_profile', 'instagram', 'instagram_profile', 'pro7_offer', 'elsewhere', 'none'];
  return {
    now: week(from, d.to), before: week(back(from, days), back(from, 1)), posts: posts.sort((a, b) => score(b) - score(a) || (a.day < b.day ? 1 : -1)),
    rooms: order.flatMap(r => rooms.get(r) ?? []),
    days: Array.from({ length: days }, (_, i) => { const day = back(d.to, i), { from: _a, to: _b, ...w } = week(day, day); void _a; void _b; return { day, ...w }; }),
  };
}
/** "$12.46", "$4.99 + 2 at a price not known", "price not known", or nothing sold. `words` from copy.ts. */
export const money = (m: Money, words: { unknown: string; plus: string }): string => {
  const known = m.n - m.unknown, usd = `$${m.usd.toFixed(2)}`;
  return !m.n ? '$0' : !m.unknown ? usd : !known ? words.unknown : words.plus.replace('{usd}', usd).replace('{n}', String(m.unknown));
};

/** PART D. The baseline week (the operator's word, 12/18): Sat 12/19 to Fri 12/25. The ruling on what to automate is read from it on 12/26. */
export const BASE_WEEK = { from: '2026-12-19', to: '2026-12-25' } as const;
export interface StepLine { id: string; times: string; who: string; minutes: string }
/** Reels marked posted, by the places each is meant for. A mark does not say which of them he used. */
export const markedAt = (w: WeekData, rooms: readonly Room[]): number => w.posted.reduce((n, p) => n + (placesOf(p.kind).some(r => rooms.includes(r)) ? p.n : 0), 0);
/** Each step of Step 0 with what is stored about it. What is not stored says so; nothing is worked out from something else. */
export function weekSteps(w: WeekData, W: { none: string; machine: string; n: Record<string, string>; who: Record<string, string>; mins: Record<string, string> }): StepLine[] {
  const t = (k: string, n: number, m = 0) => W.n[n === 1 && W.n[k + '1'] ? k + '1' : k].replace('{n}', String(n)).replace('{m}', String(m));
  const split = (all: number, mine: number) => (!all ? '' : mine >= all ? W.who.you : !mine ? W.who.admin : W.who.both.replace('{a}', String(mine)).replace('{b}', String(all - mine)));
  const line = (id: string, times = W.none, who = W.none, minutes = W.none): StepLine => ({ id, times, who, minutes }), hand = W.who.hand;
  const runs = w.runs.day, marks = w.marks.admin + w.marks.console;
  return [
    line('import', t('times', w.imports.all), split(w.imports.all, w.imports.console)),
    line('workflow', t('times', w.workflow.all), split(w.workflow.all, w.workflow.console), W.mins.press),
    line('site', w.site === null ? W.n.github : t('times', w.site), W.who.machine, W.machine),
    line('run', t('runs', runs, w.reels.made), runs ? W.who.run : W.who.unknown, w.runs.minutes === null ? W.mins.press : W.mins.run.replace('{n}', String(w.runs.minutes))),
    line('pdf', t('days', w.pdfs), W.who.machine, W.machine),
    line('read', W.none, hand),
    line('save', W.none, hand),
    line('groups', t('marked', markedAt(w, ['free_group', 'pro_group'])), hand),
    line('page', t('marked', markedAt(w, ['public_page'])), hand),
    line('pinned', W.none, hand),
    line('away', t('marked', markedAt(w, ['instagram', 'youtube'])), hand),
    line('cross', w.shared ? t('shared', w.shared) : W.none, hand, W.mins.cross.replace('{a}', String(CROSS.minutes[0])).replace('{b}', String(CROSS.minutes[1]))),
    line('log', t('times', marks), split(marks, w.marks.console)),
    line('sameday', t('midday', w.reels.midday, w.runs.midday), w.runs.midday ? W.who.run : w.reels.midday ? W.who.unknown : ''),
  ];
}
