/**
 * LAUNCH-1 section 4 — "As Pro saw it": a WHOLE graded board, every tile stamped, a tile with no match the same size as one
 * with a match. Never a matches-only list, never a match total, never money (R-A, STAT-01).
 *  - SawBoard   one board in the Pro Brief frame, its matches written out, and when Pro and Free could see it.
 *  - SawWeek    seven finished days, newest first, one row per day, all three boards, all stamps.
 *  - SawDay     loads one day's board (the sheet a Pro board's match opens, M5-R2 3c).
 * A tile that was on all three boards keeps its stamp and size and gets an ember frame and mark (Ledger 2026-12-16, 9:57 AM, 4).
 * ON-TIME BOARDS ONLY (Ledger 2026-12-16, 10:35 AM): "Pro saw it" is said of no board that came after a draw it covers. When the
 * day asked for had one, the nearest earlier day stands in, under its own date. If the times cannot be read, no card is drawn.
 *  - RecordBlock  4d. Built, not drawn: RECORD_BLOCK_ON stays false until Ledger has ruled its wording.
 * A board still covered for this member shows its matched numbers and blank tiles: the server sends nothing else of it.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { AnchorFrame, BoltLoader } from '@/components/member/Brand';
import { readBoardTimes } from '@/components/member/boardTimes';
import { Chip, MatchMark, MatchPill, StampArt, tagged, useLook } from '@/components/member/Match';
import { TripleMark } from '@/components/TripleMark';
import { TripleLegend } from '@/components/member/TripleDay';
import { useEmber } from '@/components/member/TripleArt';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { triplePast } from '@/lib/memberTriple';
import { getSession } from '@/lib/memberAuth';
import { addDays, fmtDay, fmtShort, freeReleased, getAccess, getBoards, getMatches, getRecordCounts, getResults, type BoardRow, type BoardTime, type MatchRow, type RecordCounts, type ResultRow, type Scope } from '@/lib/memberData';
import { drawOf, gradedOn, sawDays, sawLine, sawTiles, stripOrder, type SawTile } from '@/lib/memberMatch';

const MONO = theme.typography.fontFamily.monoBold;
const ORDER: readonly Scope[] = ['midday', 'evening', 'allday'];
/** 4d: Ledger rules the wording before this shows. */
export const RECORD_BLOCK_ON: boolean = false;

export interface SawRows { boards: readonly BoardRow[]; matches: readonly MatchRow[]; results: readonly Pick<ResultRow, 'date_et' | 'session'>[] }

/** The numbers of one finished day that were on all three boards. */
const tripledOn = (date: string, today: string, rows: SawRows): ReadonlySet<string> => new Set((triplePast(today, rows.boards).get(date) ?? []).map(t => t.digits));

function Tile({ t, graded, triple }: { t: SawTile; graded: boolean; triple: boolean }) {
  const { ember } = useEmber();
  const look = useLook(t.match?.match_type ?? 'box');
  const hit = t.match;
  const word = hit ? (hit.match_type === 'straight' ? 'STRAIGHT' : 'BOX') : t.digits === null ? C.saw.covered : graded ? C.saw.noMatch : C.saw.notGraded;
  return (
    <View {...tagged(hit?.match_type)} accessible accessibilityLabel={`${t.digits ? t.digits.split('').join(' ') : C.saw.covered}. ${hit ? `${look.stamp}, ${look.under}` : word}${triple ? `. ${TRIPLE_COPY.number}` : ''}`}
      style={{ flexBasis: '31%', flexGrow: 1, height: 58, borderRadius: 10, borderWidth: triple ? 3 : 1.5, alignItems: 'center', justifyContent: 'center', gap: 2, borderColor: triple ? ember : hit ? look.fill : 'rgba(167,139,250,0.45)', backgroundColor: hit ? look.fill : 'rgba(13,7,22,0.82)' }}>
      {t.digits ? <Text style={{ fontSize: 22, lineHeight: 26, letterSpacing: 2, fontFamily: MONO, fontWeight: '900', color: hit ? look.ink : '#FFFFFF' }}>{t.digits}</Text>
        : <View style={{ flexDirection: 'row', gap: 4, height: 26, alignItems: 'center' }}>{[0, 1, 2].map(i => <View key={i} style={{ width: 13, height: 20, borderRadius: 4, backgroundColor: 'rgba(167,139,250,0.35)' }} />)}</View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        {hit ? <MatchMark type={hit.match_type} size={10} color={look.ink} /> : null}
        <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '900', letterSpacing: 0.5, fontFamily: MONO, color: hit ? look.ink : '#D6CFEA' }}>{word.toUpperCase()}</Text>
      </View>
      {triple ? <View style={{ position: 'absolute', top: 3, right: 3 }}><TripleMark size={12} color={hit ? look.ink : ember} /></View> : null}
    </View>
  );
}

/** `compact` (Home, Ledger 12/16 5:52 PM): the 3x2 tiles only, no anchor art and no match lines under them; the stamps, fills and ember frame stay. */
export function SawBoard({ scope, date, rows, now, tripled, compact = false, noHead = false }: { scope: Scope; date: string; rows: SawRows; now: number; tripled: ReadonlySet<string>; compact?: boolean; noHead?: boolean }) {
  const { colors } = useTheme();
  const { open, tiles } = sawTiles(scope, date, rows.boards, rows.matches);
  const graded = gradedOn(scope, date, rows.results);
  const setAt = rows.boards.find(b => b.scope === scope && b.slate_date === date)?.board_set_at ?? null;
  const mine = stripOrder(rows.matches.filter(m => m.scope === scope && m.slate_date === date));
  const numbers = [...new Set(mine.map(m => `${m.match_type}|${m.posted_order}`))];
  // Open to everyone by now and nothing came back: none was posted. A covered board is drawn covered.
  const missing = !open && !mine.length && freeReleased(scope, date, now);
  return (
    <View style={{ gap: 8 }}>
      {noHead ? null : <Text accessibilityRole="header" aria-level={3} style={{ fontSize: 13, fontWeight: '900', letterSpacing: 1.2, color: colors.textSecondary, textTransform: 'uppercase' }}>{C.board[scope]} · {fmtShort(date)}</Text>}
      {missing ? <Text style={{ fontSize: 14, color: colors.textSecondary }}>{C.saw.none}</Text> : (
        <>
          {(() => { const grid = <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{tiles.map((t, i) => <Tile key={i} t={t} graded={graded} triple={!!t.digits && tripled.has(t.digits)} />)}</View>; return compact ? grid : <AnchorFrame>{grid}</AnchorFrame>; })()}
          {compact ? null : numbers.map(k => {
            const [type, posted] = k.split('|') as [MatchRow['match_type'], string];
            const at = mine.filter(m => m.match_type === type && m.posted_order === posted);
            return (
              <View key={k} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 }}>
                {type === 'straight' ? <StampArt type="straight" size={12} /> : <MatchPill type="box" size={11} />}
                <Text style={{ flexShrink: 1, fontSize: 13, lineHeight: 19, color: colors.text }}><Text style={{ fontFamily: MONO, fontWeight: '900' }}>{posted}</Text> · {at.map(drawOf).join(', ')}</Text>
              </View>
            );
          })}
          <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{sawLine(scope, date, setAt, now)}</Text>
        </>
      )}
    </View>
  );
}

/** The card: a title, the boards, and the one button. Used on Home (4b), in the Pro sheet (4c) and in the sheet a match opens (3c). */
export function SawCard({ date, today, scopes, rows, now, onSeePro, own, compact = false, oneAtATime = false }: { date: string; today: string; scopes: readonly Scope[]; rows: SawRows; now: number; onSeePro?: () => void; /** Pro's own boards: titled as graded, not "as Pro saw it" */ own?: boolean; /** Home: tiles only */ compact?: boolean; /** Home at phone width: one board, a switch on top. Default: the board with a straight match, else the first. */ oneAtATime?: boolean }) {
  const { colors, scheme } = useTheme();
  const tripled = tripledOn(date, today, rows);
  const lead = scopes.find(sc => rows.matches.some(m => m.slate_date === date && m.scope === sc && m.match_type === 'straight')) ?? scopes[0];
  const [pick, setPick] = useState<Scope | null>(null);
  const one = oneAtATime && scopes.length > 1, shownScopes = one ? [pick && scopes.includes(pick) ? pick : lead] : scopes;
  return (
    <View style={{ gap: compact ? 10 : 14, borderRadius: 16, borderWidth: 1.5, borderColor: colors.premium + '88', backgroundColor: colors.surface, padding: compact ? 12 : 14 }}>
      <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 17, lineHeight: 23, fontWeight: '900', color: colors.text }}>{date === addDays(today, -1) ? (own ? C.saw.own : C.saw.title) : (own ? C.saw.ownDay : C.saw.titleDay).replace('{day}', fmtDay(date))}</Text>
      {one ? (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6 }}>
          {scopes.map(sc => { const on = sc === shownScopes[0]; return (
            <TouchableOpacity key={sc} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setPick(sc)} style={{ flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: on ? colors.cyan : colors.border, backgroundColor: on ? colors.cyan + '1A' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '800', color: on ? colors.cyan : colors.textSecondary }}>{C.board[sc]}</Text>
            </TouchableOpacity>
          ); })}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>{shownScopes.map(s => <View key={s} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 280, maxWidth: 520 }}><SawBoard scope={s} date={date} rows={rows} now={now} tripled={tripled} compact={compact} noHead={one} /></View>)}</View>
      {tripled.size > 0 ? <TripleLegend label={TRIPLE_COPY.number} /> : null}
      {onSeePro ? (
        <TouchableOpacity accessibilityRole="button" onPress={onSeePro} style={{ minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: compact ? 'transparent' : colors.premium }}>
          {/* CTA-2 item 5: on Home (compact) the offer at the foot is the one filled button, so this is a text link. */}
          <Text style={{ fontSize: 15, fontWeight: '900', color: compact ? colors.text : scheme === 'light' ? '#FFFFFF' : '#1A1200', textDecorationLine: compact ? 'underline' : 'none' }}>{C.seePro}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** A number in the seven-day strip: the same box whether it matched or not. */
function Mini({ t, triple }: { t: SawTile; triple: boolean }) {
  const { ember } = useEmber();
  const { colors } = useTheme();
  const look = useLook(t.match?.match_type ?? 'box');
  const hit = t.match;
  return (
    <View {...tagged(hit?.match_type)} accessible accessibilityLabel={`${t.digits ? t.digits.split('').join(' ') : C.saw.covered}${hit ? `, ${look.stamp}` : t.digits ? `, ${C.saw.noMatch}` : ''}${triple ? `, ${TRIPLE_COPY.number}` : ''}`}
      style={{ flex: 1, height: 34, borderRadius: 6, borderWidth: triple ? 2.5 : 1, alignItems: 'center', justifyContent: 'center', borderColor: triple ? ember : hit ? look.fill : colors.border, backgroundColor: hit ? look.fill : colors.background }}>
      <Text style={{ fontSize: 12, lineHeight: 15, fontFamily: MONO, color: hit ? look.ink : colors.text }}>{t.digits ?? '•••'}</Text>
      {hit ? <MatchMark type={hit.match_type} size={9} color={look.ink} /> : <Text style={{ fontSize: 8, lineHeight: 9, color: colors.textTertiary }}>–</Text>}
    </View>
  );
}
export function SawWeek({ days, today, rows, now }: { days: readonly string[]; today: string; rows: SawRows; now: number }) {
  const { colors } = useTheme();
  const run = days.length === 7 && days.every((d, i) => d === addDays(today, -1 - i));   // "The last 7 days" only when they are
  const tripled = new Map(days.map(d => [d, tripledOn(d, today, rows)] as const));
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 15, fontWeight: '900', color: colors.text }}>{run ? C.saw.week : C.saw.recent}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
        {(['straight', 'box'] as const).map(t => <Key key={t} type={t} />)}
        <Text style={{ fontSize: 11, color: colors.textSecondary }}>–  {C.saw.noMatch}</Text>
        {[...tripled.values()].some(x => x.size > 0) ? <TripleLegend label={TRIPLE_COPY.number} /> : null}
      </View>
      {days.map(date => (
        <View key={date} style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>{fmtShort(date)}</Text>
          {ORDER.map(scope => {
            const { open, tiles } = sawTiles(scope, date, rows.boards, rows.matches);
            const graded = gradedOn(scope, date, rows.results);
            return (
              <View key={scope} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={{ width: 54, fontSize: 11, color: colors.textSecondary }}>{C.boardName[scope]}</Text>
                {open && !graded ? <Text style={{ flex: 1, fontSize: 12, lineHeight: 34, color: colors.textTertiary }}>{C.saw.notGraded}</Text>
                  : !open && !tiles.some(t => t.digits) && freeReleased(scope, date, now) ? <Text style={{ flex: 1, fontSize: 12, lineHeight: 34, color: colors.textTertiary }}>{C.saw.none}</Text>
                    : tiles.map((t, i) => <Mini key={i} t={t} triple={!!t.digits && !!tripled.get(date)?.has(t.digits)} />)}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
function Key({ type }: { type: MatchRow['match_type'] }) {
  const { colors } = useTheme();
  const look = useLook(type);
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Chip type={type} size={9} /><Text style={{ fontSize: 11, color: colors.textSecondary }}>{look.stamp}</Text></View>;
}

/** Loads what a sheet shows, on the tap that opened it. Nothing is read before that. `pick` = the days it shows, newest first. */
function useSaw(pick: (today: string, history: string, times: readonly BoardTime[]) => string[]) {
  const [s, setS] = useState<{ rows: SawRows; days: string[]; today: string; pro: boolean; now: number } | 'failed' | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) throw new Error('no session');
        const [a, times] = await Promise.all([getAccess(ses), readBoardTimes()]); if (!a) throw new Error('no access');
        const days = pick(a.today_et, a.history_from, times), hi = days[0], lo = days[days.length - 1];
        const [boards, matches, results] = hi ? await Promise.all([getBoards(ses, lo, hi), getMatches(ses, lo, hi), getResults(ses, lo, hi)]) : [[], [], []];
        if (live) setS({ rows: { boards, matches, results }, days, today: a.today_et, pro: a.pro, now: Date.now() });
      } catch { if (live) setS('failed'); }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return { s, retry: () => { setS(null); setN(x => x + 1); } };
}
function Waiting({ s, retry }: { s: 'failed' | null; retry: () => void }) {
  const { colors } = useTheme();
  return s === 'failed'
    ? <TouchableOpacity accessibilityRole="button" onPress={retry} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ fontSize: 14, color: colors.textSecondary }}>{C.saw.failed}</Text></TouchableOpacity>
    : <View style={{ padding: 24 }}><BoltLoader label={C.saw.loading} /></View>;
}
/** 3c: one board of one day, or of the nearest earlier day it was on time. */
export function SawDay({ date, scope, onSeePro }: { date: string; scope: Scope; onSeePro: () => void }) {
  const { colors } = useTheme();
  const { s, retry } = useSaw((_, history, times) => sawDays([scope], date, history, times));
  if (!s || s === 'failed') return <Waiting s={s} retry={retry} />;
  if (!s.days.length) return <Text style={{ padding: 16, fontSize: 14, color: colors.textSecondary }}>{C.saw.none}</Text>;
  return <SawCard date={s.days[0]} today={s.today} scopes={[scope]} rows={s.rows} now={s.now} onSeePro={s.pro ? undefined : onSeePro} />;
}
/** 4c: yesterday's two Pro boards, then the seven days. Sits on top of the Pro sheet. */
export function SawInSheet() {
  const { s, retry } = useSaw((today, history, times) => sawDays(ORDER, addDays(today, -1), history, times, 7));
  if (!s || s === 'failed') return <Waiting s={s} retry={retry} />;
  const days = s.days;
  if (!days.length) return null;
  return <View style={{ gap: 16 }}><SawCard date={days[0]} today={s.today} scopes={['midday', 'evening']} rows={s.rows} now={s.now} /><SawWeek days={days} today={s.today} rows={s.rows} now={s.now} /></View>;
}
/** 4b: Home, Free. Yesterday's boards and matches are the ones Home already holds; an earlier day, when yesterday's were late, is read here. */
/** WEB-2 section 2: Pro sees the same card for the boards it chose (no button); Free keeps 4b, the two Pro boards and See Pro. */
export function SawYesterday({ today, history, boards, matches, now, onSeePro, scopes = ['midday', 'evening'], compact = false, oneAtATime = false }: { today: string; history: string; boards: readonly BoardRow[]; matches: readonly MatchRow[]; now: number; onSeePro?: () => void; scopes?: readonly Scope[]; compact?: boolean; oneAtATime?: boolean }) {
  const [d, setD] = useState<{ date: string; results: ResultRow[]; own?: Pick<SawRows, 'boards' | 'matches'> } | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        const yesterday = addDays(today, -1), date = sawDays(scopes, yesterday, history, await readBoardTimes())[0]; if (!date) return;
        const [results, b, m] = await Promise.all([getResults(ses, date, date), date === yesterday ? null : getBoards(ses, date, date), date === yesterday ? null : getMatches(ses, date, date)]);
        if (live) setD({ date, results, ...(b && m ? { own: { boards: b, matches: m } } : {}) });
      } catch { /* the card stays away */ }
    })();
    return () => { live = false; };
  }, [today, history, scopes.join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  return <SawCard own={!onSeePro} compact={compact} oneAtATime={oneAtATime} date={d.date} today={today} scopes={scopes} rows={{ boards: d.own?.boards ?? boards, matches: d.own?.matches ?? matches, results: d.results }} now={now} onSeePro={onSeePro} />;
}

/** 4d: below the offer, never the headline. Three numbers, one size. */
export function RecordBlock() {
  const { colors } = useTheme();
  const [r, setR] = useState<RecordCounts | null>(null);
  useEffect(() => { let live = true; void (async () => { try { const ses = await getSession(); if (ses) { const x = await getRecordCounts(ses); if (live) setR(x); } } catch { /* absent until its function exists */ } })(); return () => { live = false; }; }, []);
  if (!r) return null;
  const K = C.saw.record, n = (x: number) => x.toLocaleString('en-US');
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
      <Text style={{ fontSize: 13, color: colors.textSecondary }}>{K.head.replace('{n}', n(r.boards))}. {K.through.replace('{date}', fmtDay(r.through))}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([[r.straight, K.straight], [r.any_order, K.box], [r.no_match, K.none]] as const).map(([v, label]) => (
          <View key={label} style={{ flex: 1, gap: 2 }}><Text style={{ fontSize: 18, fontWeight: '900', color: colors.text, fontFamily: MONO }}>{n(v)}</Text><Text style={{ fontSize: 12, lineHeight: 16, color: colors.textSecondary }}>{label}</Text></View>
        ))}
      </View>
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{K.built}</Text>
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{K.line}</Text>
    </View>
  );
}
