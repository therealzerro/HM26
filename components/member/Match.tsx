/**
 * M5-R2 (Ledger 2026-12-16) — the drawn pieces of a match, used by every member screen: the filled tiles, the stamp with its
 * words, the card of the matches strip, the legend and the classic app's straight stamp. Colours and words come from
 * lib/memberMatch.ts only. `data-match` on the web lets the checks read what was painted.
 */
import React from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Star from 'lucide-react-native/dist/esm/icons/star';
import Target from 'lucide-react-native/dist/esm/icons/target';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { RESULTS_COPY as R } from '@/constants/memberResultsCopy';
import { drawOf, isCoveredMatch, matchLook, proBoardLine, type MatchType } from '@/lib/memberMatch';
import { numberPath, type MatchRow } from '@/lib/memberData';
import { useBoardTimes } from '@/components/member/boardTimes';
import { useProSaw } from '@/components/member/ProCovered';

const MONO = theme.typography.fontFamily.monoBold;
/** What a check reads off the page: which kind this element was painted as. */
export const tagged = (type: MatchType | undefined) => (type && Platform.OS === 'web' ? ({ dataSet: { match: type } } as object) : {});
export const useLook = (type: MatchType) => { const { colors, scheme } = useTheme(); return matchLook(type, colors, scheme); };

/** The shape: a filled star for exact order, the target for any order. */
export function MatchMark({ type, size = 14, color }: { type: MatchType; size?: number; color?: string }) {
  const look = useLook(type);
  const c = color ?? look.fill;
  return look.mark === 'star' ? <Star size={size} color={c} {...({ fill: c } as object)} strokeWidth={2} /> : <Target size={size} color={c} strokeWidth={2.6} />;
}

/** A covered number: three blank blocks in the match colour. It is given no digits, so none can be drawn or read out. */
export function CoveredTiles({ type, w = 28, h = 40 }: { type: MatchType; w?: number; h?: number }) {
  const look = useLook(type);
  return <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={C.saw.covered}>{[0, 1, 2].map(i => <View key={i} {...tagged(type)} style={{ width: w, height: h, borderRadius: Math.min(7, h / 5), backgroundColor: look.fill, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: w / 2, height: 3, borderRadius: 2, backgroundColor: look.ink, opacity: 0.45 }} /></View>)}</View>;
}

/** Three digits as filled tiles. */
export function MatchTiles({ digits, type, w = 28, h = 40, size = 22 }: { digits: string; type: MatchType; w?: number; h?: number; size?: number }) {
  const look = useLook(type);
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={digits.split('').join(' ')}>
      {digits.split('').map((d, i) => (
        <View key={i} {...tagged(type)} style={{ width: w, height: h, borderRadius: Math.min(7, h / 5), backgroundColor: look.fill, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: look.ink, fontSize: size, fontWeight: '900' }}>{d}</Text>
        </View>
      ))}
    </View>
  );
}

/** The stamp word on its fill: "STRAIGHT MATCH" or "BOX MATCH". */
export function MatchPill({ type, size = 11 }: { type: MatchType; size?: number }) {
  const look = useLook(type);
  return (
    <View {...tagged(type)} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: look.fill }}>
      <MatchMark type={type} size={size + 1} color={look.ink} />
      <Text numberOfLines={1} style={{ color: look.ink, fontSize: size, fontWeight: '900', letterSpacing: 0.6, fontFamily: MONO }}>{look.stamp}</Text>
    </View>
  );
}

/** The classic app's stamp (components/SlatePosterCard.tsx): a tilted frame in the match colour with its glow. */
export function StampArt({ type, sub, size = 15 }: { type: MatchType; sub?: string; size?: number }) {
  const look = useLook(type);
  return (
    <View {...tagged(type)} style={{ alignSelf: 'flex-start', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderWidth: 2, borderRadius: 6, borderColor: look.fill, backgroundColor: look.fill, transform: [{ rotate: '-3deg' }], shadowColor: look.fill, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.7, shadowRadius: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <MatchMark type={type} size={size} color={look.ink} />
        <Text numberOfLines={1} style={{ color: look.ink, fontSize: size, fontWeight: '900', letterSpacing: 1.2, fontFamily: MONO }}>{look.stamp}</Text>
      </View>
      {sub ? <Text numberOfLines={1} style={{ color: look.ink, fontSize: 10, fontWeight: '800', letterSpacing: 0.6, fontFamily: MONO }}>{sub}</Text> : null}
    </View>
  );
}

/** "Midday board. Pro saw it before the draws." — a Pro board's match as a Free member sees it (3c); the board's name alone when it was late for a draw. */
export function ProSawLine({ m, size, lines }: { m: MatchRow; size: number; lines?: number }) {
  const { colors } = useTheme();
  const name = C.boardName[m.scope];
  return <Text numberOfLines={lines} style={{ fontSize: size, lineHeight: size + 5, color: colors.textSecondary }}>{proBoardLine(m, useBoardTimes(), { board: C.board[m.scope], onTime: C.saw.proSaw.replace('{board}', name) })}</Text>;
}
/** Where a tap on a match goes: a Pro board's match, for Free, opens that board's "As Pro saw it" card; any other opens Replay. */
export function useOpenMatch(pro: boolean): (m: MatchRow) => void {
  const saw = useProSaw();
  return m => { if ((!pro && m.scope !== 'allday') || m.rank == null) saw(m.slate_date, m.scope); else router.push(numberPath(m) as never); };
}

/** The label block (section 2): the stamp, "exact order" or "any order", then the board, the state and the draw. */
export function MatchLabel({ m, pro, art, replay }: { m: MatchRow; pro: boolean; art?: boolean; replay?: boolean }) {
  const { colors } = useTheme();
  const look = useLook(m.match_type);
  const open = useOpenMatch(pro);
  const proBoard = !pro && m.scope !== 'allday';
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${look.stamp}, ${look.under}. ${[C.board[m.scope], drawOf(m)].filter(Boolean).join(', ')}`} onPress={() => open(m)} style={{ minHeight: 44, justifyContent: 'center', gap: 4, flexShrink: 1 }}>
      {art && m.match_type === 'straight' ? <StampArt type="straight" sub={look.under} /> : (
        <>
          <MatchPill type={m.match_type} size={12} />
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>{look.under}</Text>
        </>
      )}
      <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.text }}>{[C.board[m.scope], drawOf(m)].filter(Boolean).join(' · ')}</Text>
      {proBoard ? <ProSawLine m={m} size={12} /> : null}
      {replay ? <Text style={{ fontSize: 13, fontWeight: '800', color: colors.cyan }}>{proBoard ? C.saw.open : R.replay}</Text> : null}
    </TouchableOpacity>
  );
}

/** One match as a card: the strip above the all-states table, and the lists. `digits` = what was drawn, in the drawn order. A board still covered for this member: the type and the board, nothing else. */
export function MatchCard({ m, pro, fixed, style }: { m: MatchRow; pro: boolean; fixed?: boolean; style?: StyleProp<ViewStyle> }) {
  const hid = isCoveredMatch(m);
  const { colors } = useTheme();
  const look = useLook(m.match_type);
  const open = useOpenMatch(pro);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${hid ? C.saw.covered : m.result_digits.split('').join(' ')}. ${look.stamp}, ${look.under}. ${[drawOf(m), C.board[m.scope]].filter(Boolean).join(', ')}`} onPress={() => open(m)}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: CARD_H, borderRadius: 12, borderWidth: 1.5, borderColor: look.fill, backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 8 }, fixed && { width: 264 }, style]}>
      {hid ? <CoveredTiles type={m.match_type} w={24} h={34} /> : <MatchTiles digits={m.result_digits} type={m.match_type} w={24} h={34} size={18} />}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <MatchPill type={m.match_type} size={10} />
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{hid ? C.board[m.scope] : drawOf(m)}</Text>
        {hid ? <Text numberOfLines={2} style={{ fontSize: 11, color: colors.textSecondary }}>{C.covered[m.scope]}</Text> : !pro && m.scope !== 'allday' && !fixed ? <ProSawLine m={m} size={11} lines={2} /> : <Text numberOfLines={fixed ? 1 : 2} style={{ fontSize: 11, color: colors.textSecondary }}>{`${C.board[m.scope]} · ${look.under}`}</Text>}
      </View>
    </TouchableOpacity>
  );
}
const CARD_H = 74;

/** 4a: the matches of a day, one line high, scrolling sideways. A day with none is a card of the same height and type size (3d). */
export function MatchStrip({ rows, pro, none = R.matchesNone }: { rows: readonly MatchRow[]; pro: boolean; none?: string }) {
  const { colors } = useTheme();
  if (!rows.length) return <View style={{ minHeight: CARD_H, justifyContent: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14 }}><Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{none}</Text></View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel={R.matchesH}>
      {rows.map((m, i) => <MatchCard key={i} m={m} pro={pro} fixed />)}
    </ScrollView>
  );
}

/** 4b: the legend, one line. */
export function MatchLegend() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 }}>
      {(['straight', 'box'] as const).map(t => <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Chip type={t} /><Text style={{ fontSize: 11, color: colors.textSecondary }}>{R.legend[t]}</Text></View>)}
    </View>
  );
}
/** A small filled chip with the shape in it. */
export function Chip({ type, size = 11 }: { type: MatchType; size?: number }) {
  const look = useLook(type);
  return <View {...tagged(type)} style={{ width: size + 9, height: size + 7, borderRadius: 5, backgroundColor: look.fill, alignItems: 'center', justifyContent: 'center' }}><MatchMark type={type} size={size} color={look.ink} /></View>;
}
