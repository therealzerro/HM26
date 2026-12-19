/**
 * P6 (Ledger 2026-12-15 4:26 PM) — the layout for 1024 px and wider: one capped column, the three boards side by side,
 * the Check button in the header where it covers nothing. Under 1024 px nothing here is drawn.
 * Draws only what the server returned; a board Free may not see yet is the same covered board as on a phone.
 */
import { TripleMark } from '@/components/TripleMark';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { triplesOf } from '@/lib/memberTriple';
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { theme } from '@/constants/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { SlatePosterCard } from '@/components/SlatePosterCard';
import { PickCard, type PickItem } from '@/components/PickCard';
import { useBoardTimes } from '@/components/member/boardTimes';
import { MatchPill, MatchTiles } from '@/components/member/Match';
import { MATCH_WORDS, bestOf, coveredFinds, drawOf, onTime, postedLine } from '@/lib/memberMatch';
import { PRO_COPY } from '@/components/member/ProCovered';
import { ClosedBoard, OpeningHead, useBoardOpenView } from '@/components/member/Opening';
import { showsOpening } from '@/lib/memberOpening';
import { go } from '@/components/member/parts';
import { boardState, numberPath, waitingLine, type BoardRow, type MatchRow, type MemberAccess, type Scope } from '@/lib/memberData';
import { toPickItem } from '@/lib/memberBoardView';

const THREE = ['midday', 'evening', 'allday'] as const;
export const WIDE_FROM = 1024, WIDE_COL = 1160;
export const useWide = (): boolean => useWindowDimensions().width >= WIDE_FROM;
/** The side padding that keeps a full-width band's content on the capped column. */
export const useGutter = (): number => { const { width } = useWindowDimensions(); return width >= WIDE_FROM ? Math.max(16, (width - WIDE_COL) / 2 + 16) : 16; };
export const wideCol = { width: '100%', maxWidth: WIDE_COL, alignSelf: 'center' } as const;

export function CheckButton() {
  const { colors } = useTheme();
  return (
    <TouchableOpacity accessibilityRole="button" onPress={go('/check')} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 99, borderWidth: 1.5, borderColor: colors.amber }}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{C.tools.check}</Text>
    </TouchableOpacity>
  );
}

/** Midday, Evening and All-Day beside each other. `rows` = one line a number (Home); `grid` and `list` = the Slates screen's two views. */
export function BoardsRow({ access, boards, matches, at, view, date, graded = () => false, pick = x => x }: { /** the day drawn; today when absent (Slates keeps the last posted day until today's is written) */ date?: string; graded?: (s: Scope) => boolean; access: MemberAccess; boards: readonly BoardRow[]; matches: readonly MatchRow[]; at: number; view: 'rows' | 'grid' | 'list'; pick?: (items: PickItem[]) => PickItem[] }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const times = useBoardTimes();
  const today = date ?? access.today_et, held = today !== access.today_et, pro = access.pro;
  const tripled = new Set(triplesOf(today, boards).map(t => t.digits));
  useBoardOpenView(pro, held ? '' : today, THREE.filter(sc => boardState(sc, today, boards, pro, at).kind === 'open'));
  const column = (scope: Scope) => {
    const st = boardState(scope, today, boards, pro, at);
    if (st.kind !== 'open') {
      const wait = waitingLine(st, held ? undefined : access.boards_today?.[scope]);
      if ((!pro && wait === 'before') || showsOpening(st, wait, scope, pro, today, at)) return <ClosedBoard st={st} waiting={wait} scope={scope} day={today} pro={pro} at={at} finds={coveredFinds(matches, scope, today)} eveningToday={held} bare={pro} />;
      return <View style={s.board}><Text accessibilityRole="header" style={s.title}>{C.board[scope]}</Text><Text style={s.none}>{wait === 'notYet' ? (pro ? C.proNotYet : C.freeNotYet) : held ? C.none : C.noBoard}</Text></View>;
    }
    const items = pick(st.picks.map(r => toPickItem(r, [...matches], times)));
    const open = (rank: number) => { const r = st.picks.find(x => x.rank === rank); return r ? go(numberPath(r)) : undefined; };
    const posted = postedLine(st.picks[0], times);
    return (
      <View style={view === 'list' ? { gap: 10 } : s.board}>
        <View style={s.head}><Text accessibilityRole="header" style={s.title}>{C.board[scope]}</Text><View style={{ flexShrink: 1 }}>{posted ? <Text style={s.posted}>{posted}</Text> : null}</View></View>
        {view === 'rows' ? items.map(x => {
          const m = bestOf(matches.filter(y => y.slate_date === today && y.scope === scope && y.rank === x.rank));
          return (
            <TouchableOpacity key={x.rank} accessibilityRole="link" accessibilityLabel={`${C.posted[x.rank - 1]}: ${(x.bestOrder ?? x.combo).split('').join(' ')}${m ? `, ${MATCH_WORDS[m.match_type].stamp}, ${drawOf(m)}` : ''}`} onPress={open(x.rank)} style={s.row}>
              <Text style={s.place}>{C.posted[x.rank - 1]}</Text>
              {m ? <MatchTiles digits={x.bestOrder ?? x.combo} type={m.match_type} w={22} h={32} size={19} /> : <Text style={s.digits}>{x.bestOrder ?? x.combo}</Text>}
              {tripled.has(x.bestOrder ?? '') ? <View accessible accessibilityLabel={TRIPLE_COPY.title}><TripleMark size={17} color={colors.orange} /></View> : null}
              <View style={s.match}>{m ? <><MatchPill type={m.match_type} size={9} /><Text numberOfLines={1} style={{ fontSize: 11, color: colors.text }}>{drawOf(m)}</Text></> : null}</View>
              <Text style={s.score}>{`ZK6 ${Math.round(x.energy)}`}</Text>
            </TouchableOpacity>
          );
        }) : view === 'grid' ? [0, 1, 2].map(r => (
          <View key={r} style={s.gridRow}>{items.slice(r * 2, r * 2 + 2).map(x => <SlatePosterCard key={x.rank} pick={x} triple={tripled.has(x.bestOrder ?? '')} onPress={open(x.rank)} />)}{items.slice(r * 2, r * 2 + 2).length === 1 ? <View style={{ flex: 1 }} /> : null}</View>
        )) : items.map(x => <PickCard key={x.rank} pick={x} triple={tripled.has(x.bestOrder ?? '')} noMatch={graded(scope)} onTap={open(x.rank)} />)}
        {!pro && scope !== 'allday' && onTime(st.picks[0], times) === true ? <Text style={s.after}>{PRO_COPY.where.boardAfter}</Text> : null}
      </View>
    );
  };
  const row = <View style={s.three}>{THREE.map(sc => <View key={sc} style={{ flex: 1, minWidth: 0 }}>{column(sc)}</View>)}</View>;
  // Pro before the opening: one line and one countdown over the three boards, not three of each.
  const soon = pro && THREE.some(sc => { const st = boardState(sc, today, boards, pro, at); return showsOpening(st, st.kind === 'open' ? null : waitingLine(st, held ? undefined : access.boards_today?.[sc]), sc, pro, today, at); });
  return soon ? <View style={{ gap: 14 }}><OpeningHead pro day={today} />{row}</View> : row;
}

export interface WideRow { key: string; cells: readonly React.ReactNode[]; label?: string; onPress?: () => void; dim?: boolean; /** the day, or the match, a link asked for */ asked?: 'day' | 'match'; onY?: (y: number) => void }
/** A plain table: a head row and cells, the first column widest by `flex`. Rows that go somewhere are links. */
export function WideTable({ head, flex, rows }: { head: readonly string[]; flex: readonly number[]; rows: readonly WideRow[] }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const cell = (x: React.ReactNode, i: number, style: object) => <View key={i} role="cell" style={{ flex: flex[i], minWidth: 0, paddingRight: 12 }}>{typeof x === 'string' ? <Text numberOfLines={1} style={style}>{x}</Text> : x}</View>;
  const extra = (r: WideRow) => ({ ...(r.asked ? { testID: `asked-${r.asked}` } : {}), ...(r.onY ? { onLayout: (e: { nativeEvent: { layout: { y: number } } }) => r.onY!(e.nativeEvent.layout.y) } : {}) });
  const mark = (r: WideRow) => (r.asked ? { borderLeftWidth: 4, borderLeftColor: colors.cyan, backgroundColor: colors.cyan + (r.asked === 'match' ? '22' : '0D') } : null);
  return (
    <View role="table" style={s.table}>
      <View role="row" style={[s.tr, { minHeight: 40 }]}>{head.map((h, i) => <View key={i} role="columnheader" style={{ flex: flex[i], paddingRight: 12 }}><Text style={s.th}>{h}</Text></View>)}</View>
      {rows.map(r => r.onPress
        ? <TouchableOpacity key={r.key} role="row" {...extra(r)} accessibilityLabel={r.label} onPress={r.onPress} style={[s.tr, mark(r)]}>{r.cells.map((x, i) => cell(x, i, s.td))}</TouchableOpacity>
        : <View key={r.key} role="row" {...extra(r)} style={[s.tr, r.dim && { opacity: 0.7 }, mark(r)]}>{r.cells.map((x, i) => cell(x, i, s.td))}</View>)}
    </View>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  three: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  board: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  posted: { fontSize: 12, color: colors.textTertiary },
  none: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12, paddingHorizontal: 8, borderRadius: 8, borderTopWidth: 1, borderTopColor: colors.border },
  place: { width: 30, fontSize: 12, color: colors.textTertiary },
  digits: { fontSize: 24, fontWeight: '900', letterSpacing: 4, color: colors.text, fontFamily: theme.typography.fontFamily.monoBold },
  match: { flex: 1, minWidth: 0, gap: 2 },
  score: { fontSize: 12, color: colors.textSecondary, fontFamily: theme.typography.fontFamily.mono },
  gridRow: { flexDirection: 'row', gap: 8, height: 190 },
  after: { fontSize: 12, color: colors.textTertiary, marginTop: 6 },
  table: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  th: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  td: { fontSize: 14, color: colors.text },
});
