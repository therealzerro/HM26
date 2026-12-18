/**
 * HOME-GRADED-1 (Ledger 12/18 3:20 PM ET): Home's graded card. The result on six tiles, the scoring behind them, one way on.
 * Replaces "Yesterday's board, graded" (Pro) and "Yesterday, as Pro saw it" (Free) on Home; the Pro sheet keeps the latter.
 * No count of matches here, in any form. What is shown is decided in lib/homeGraded.ts.
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useTheme } from '@/lib/theme';
import { useScope } from '@/hooks/useScope';
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { readBoardTimes } from '@/components/member/boardTimes';
import { MatchMark, tagged, useLook } from '@/components/member/Match';
import { TripleMark } from '@/components/TripleMark';
import { TripleLegend } from '@/components/member/TripleDay';
import { useEmber } from '@/components/member/TripleArt';
import { go } from '@/components/member/parts';
import { gradedCard, type GradedTile } from '@/lib/homeGraded';
import { getSession, weekOpen } from '@/lib/memberAuth';
import { addDays, getMatches, getResults, type BoardRow, type BoardTime, type MatchRow, type ResultRow } from '@/lib/memberData';
import { sawLine } from '@/lib/memberMatch';
import { triplePast } from '@/lib/memberTriple';

const MONO = theme.typography.fontFamily.monoBold;

function Tile({ t, triple }: { t: GradedTile; triple: boolean }) {
  const { ember } = useEmber();
  const look = useLook(t.type ?? 'box');
  const hit = !!t.type, where = t.place ? `${t.place}${t.more ? ` +${t.more}` : ''}` : null;
  return (
    <View {...tagged(t.type ?? undefined)} testID="graded-tile" accessible accessibilityLabel={[t.digits.split('').join(' '), t.score == null ? null : `${C.scoreLabel} ${t.score}`, where ?? C.saw.noMatch, triple ? TRIPLE_COPY.number : null].filter(Boolean).join('. ')}
      style={{ flexBasis: '31%', flexGrow: 1, minHeight: 96, borderRadius: 10, borderWidth: triple ? 3 : 1.5, padding: 5, borderColor: triple ? ember : hit ? look.fill : 'rgba(167,139,250,0.45)', backgroundColor: hit ? look.fill : 'rgba(13,7,22,0.82)' }}>
      {/* The chip has its own row, so it can never sit on a digit. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 16 }}>
        {t.score == null ? <View /> : <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 14, fontWeight: '800', paddingHorizontal: 5, borderRadius: 6, overflow: 'hidden', color: hit ? look.ink : '#B9B0D0', borderWidth: 1, borderColor: hit ? look.ink + '88' : 'rgba(167,139,250,0.45)' }}>ZK6 {t.score}</Text>}
        {triple ? <TripleMark size={12} color={hit ? look.ink : ember} /> : null}
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 }}>
        <Text testID="graded-digits" style={{ fontSize: 24, lineHeight: 29, letterSpacing: 2, fontFamily: MONO, fontWeight: '900', color: hit ? look.ink : '#B9B0D0' }}>{t.digits}</Text>
        {where ? <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', textAlign: 'center', color: look.ink }}><MatchMark type={t.type!} size={10} color={look.ink} /> {where}</Text> : null}
      </View>
    </View>
  );
}

function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const rows = [['B', colors.cyan, 'box'], ['P', colors.rose, 'pburst'], ['C', colors.purple, 'co'], ['D', colors.gold, 'dgc']] as const;   // the Slates card's letters and colours
  const body = { fontSize: 14, lineHeight: 21, color: colors.textSecondary } as const;
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel={G.close}>
        <Pressable onPress={e => e.stopPropagation()} accessibilityViewIsModal style={{ maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: colors.bgElevated, borderTopLeftRadius: theme.borderRadius.sheet, borderTopRightRadius: theme.borderRadius.sheet, padding: 20, paddingBottom: 32 }}>
          <ScrollView contentContainerStyle={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 18, fontWeight: '900', color: colors.text }}>{G.sheetTitle}</Text>
              <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={G.close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={20} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            {rows.map(([letter, colour, key]) => (
              <View key={key} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1.5, borderColor: colour, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '900', fontFamily: MONO, color: colour }}>{letter}</Text></View>
                <View style={{ flex: 1 }}><Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{C.readings[key]}</Text><Text style={body}>{C.readingLines[key]}</Text></View>
              </View>
            ))}
            <Text style={body}>{G.sheetSum}</Text>
            <Text style={body}>{C.scoreNote}</Text>
            <Text style={{ ...body, fontWeight: '800', color: colors.text }}>{G.notPrediction}</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function HomeGraded({ today, pro, weekUsed, boards, matches, now }: { today: string; pro: boolean; /** this member has had, or has, the free week */ weekUsed: boolean; boards: readonly BoardRow[]; matches: readonly MatchRow[]; now: number }) {
  const { colors, scheme } = useTheme();
  const { setScope } = useScope();
  const [how, setHow] = useState(false);
  const [offer, setOffer] = useState(false);
  const [d, setD] = useState<{ results: ResultRow[]; before: MatchRow[]; times: BoardTime[] | null } | null>(null);
  const yesterday = addDays(today, -1), before = addDays(today, -2);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        const [results, m, times] = await Promise.all([getResults(ses, before, yesterday), getMatches(ses, before, before), readBoardTimes().catch(() => null)]);
        if (live) setD({ results, before: m, times });
      } catch { /* the card stays away */ }
    })();
    return () => { live = false; };
  }, [before, yesterday]);
  useEffect(() => { let live = true; if (!pro && !weekUsed) void weekOpen().then(x => { if (live) setOffer(x); }); return () => { live = false; }; }, [pro, weekUsed]);
  if (!d) return null;
  const rows = { boards, matches: [...matches, ...d.before], results: d.results };
  const card = gradedCard(yesterday, today, rows, d.times) ?? gradedCard(before, today, rows, d.times);
  if (!card) return null;
  const tripled = new Set((triplePast(today, boards).get(card.date) ?? []).map(t => t.digits));
  const small = { fontSize: 13, lineHeight: 19, color: colors.textSecondary } as const;
  return (
    <View testID="home-graded" style={{ gap: 12, borderRadius: 16, borderWidth: 1.5, borderColor: colors.premium + '88', backgroundColor: colors.surface, padding: 12, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 19, lineHeight: 25, fontWeight: '900', color: colors.text }}>{card.title}</Text>
        <Text style={small}>{card.sub.replace('Pick 3', 'Pick\u00a03')}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{card.tiles.map((t, i) => <Tile key={i} t={t} triple={tripled.has(t.digits)} />)}</View>
      {card.tiles.some(t => tripled.has(t.digits)) ? <TripleLegend label={TRIPLE_COPY.number} /> : null}
      {card.spot ? <View style={{ borderLeftWidth: 3, borderLeftColor: colors.cyan, backgroundColor: colors.cyan + '14', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}><Text style={{ fontSize: 15, lineHeight: 21, fontWeight: '800', color: colors.text }}>{card.spot}</Text></View> : null}
      <View>
        <Text style={small}>{G.line}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => setHow(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.text, textDecorationLine: 'underline' }}>{G.how}</Text></TouchableOpacity>
      </View>
      {/* CTA-2 item 5: one filled button on a screen. For Free that is the Pro offer at the foot of Home, so this one is outlined. */}
      <TouchableOpacity accessibilityRole="button" onPress={() => { if (!pro) setScope('allday' as never); go('/slates')(); }}
        style={{ minHeight: 50, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.premium, backgroundColor: pro ? colors.premium : 'transparent' }}>
        <Text style={{ fontSize: 15, lineHeight: 20, textAlign: 'center', fontWeight: '900', color: !pro ? colors.text : scheme === 'light' ? '#FFFFFF' : '#1A1200' }}>{pro ? G.pro : G.free}</Text>
      </TouchableOpacity>
      {offer && !pro && !weekUsed ? <Text style={{ ...small, textAlign: 'center' }}>{G.offer}</Text> : null}
      {card.onTime ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{sawLine('allday', card.date, now)}</Text> : null}
      <HowSheet visible={how} onClose={() => setHow(false)} />
    </View>
  );
}
