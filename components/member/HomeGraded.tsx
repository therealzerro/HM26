/**
 * HOME-GRADED-1 (Ledger 12/18 3:20 PM ET): the graded card. The result on six tiles, the scoring behind them, one way on.
 * RUN-ALL-1 (Ledger 12/18 11:45 PM ET): the card left Home. Home shows one slim button, "Yesterday's results"; a tap opens the card in a
 * sheet. The button's two counts are the one in-app exception to R-A (the operator, 12/18 10:53 PM); the card itself still carries none.
 * What is shown is decided in lib/homeGraded.ts.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useEscape } from '@/hooks/useEscape';
import { useTheme } from '@/lib/theme';
import { GRADED_COPY as G } from '@/constants/homeGradedCopy';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { TRIPLE_COPY } from '@/constants/tripleCopy';
import { readBoardTimes } from '@/components/member/boardTimes';
import { MatchMark, tagged, useLook } from '@/components/member/Match';
import { TripleMark } from '@/components/TripleMark';
import { TripleLegend } from '@/components/member/TripleDay';
import { useEmber } from '@/components/member/TripleArt';
import { go } from '@/components/member/parts';
import { Sheet } from '@/components/member/Sheet';
import { gradedCard, gradedCounts, type GradedCard, type GradedTile } from '@/lib/homeGraded';
import { RECORD_PATHS } from '@/lib/recordPath';
import { countVisitEvent } from '@/lib/visitCount';
import { getSession, weekOpen } from '@/lib/memberAuth';
import { addDays, getMatches, getResults, type BoardRow, type BoardTime, type MatchRow, type ResultRow } from '@/lib/memberData';
import { sawLine } from '@/lib/memberMatch';
import { triplePast } from '@/lib/memberTriple';

const MONO = theme.typography.fontFamily.monoBold;

function Tile({ t, triple, onOpen }: { t: GradedTile; triple: boolean; /** a lit tile opens that number's match on the record */ onOpen?: () => void }) {
  const { ember } = useEmber();
  const look = useLook(t.type ?? 'box');
  const hit = !!t.type, where = t.place ? `${t.place}${t.more ? ` +${t.more}` : ''}` : null;
  return (
    <TouchableOpacity {...tagged(t.type ?? undefined)} testID="graded-tile" accessible disabled={!onOpen} onPress={onOpen} accessibilityRole={onOpen ? 'link' : undefined} accessibilityLabel={[t.digits.split('').join(' '), t.score == null ? null : `${C.scoreLabel} ${t.score}`, where ?? C.saw.noMatch, triple ? TRIPLE_COPY.number : null].filter(Boolean).join('. ')}
      style={{ flexBasis: '31%', flexGrow: 1, minHeight: 96, borderRadius: 10, borderWidth: triple ? 3 : 1.5, padding: 5, borderColor: triple ? ember : hit ? look.fill : 'rgba(167,139,250,0.45)', backgroundColor: hit ? look.fill : 'rgba(13,7,22,0.82)' }}>
      {/* The chip has its own row, so it can never sit on a digit. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 16 }}>
        {t.score == null ? <View /> : <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 14, fontWeight: '800', paddingHorizontal: 5, borderRadius: 6, overflow: 'hidden', color: hit ? look.ink : '#B9B0D0', borderWidth: 1, borderColor: hit ? look.ink + '88' : 'rgba(167,139,250,0.45)' }}>ZK6 {t.score}</Text>}
        {triple ? <TripleMark size={12} color={hit ? look.ink : ember} /> : null}
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 }}>
        <Text testID="graded-digits" style={{ fontSize: 24, lineHeight: 29, letterSpacing: 2, fontFamily: MONO, fontWeight: '900', color: hit ? look.ink : '#B9B0D0' }}>{t.digits}</Text>
        {where ? <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', textAlign: 'center', color: look.ink }}><MatchMark type={t.type!} size={10} color={look.ink} /> {where}{onOpen ? ' ›' : ''}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  useEscape(onClose, visible);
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

type GradedAsk = { today: string; boards: readonly BoardRow[]; matches: readonly MatchRow[] };
/** The newest fully graded day, yesterday's or the one before. Null until it is read, and when there is none. */
function useGradedDay({ today, boards, matches }: GradedAsk): GradedCard | null {
  const [d, setD] = useState<{ results: ResultRow[]; before: MatchRow[]; times: BoardTime[] | null } | null>(null);
  const yesterday = addDays(today, -1), before = addDays(today, -2);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ses = await getSession(); if (!ses) return;
        const [results, m, times] = await Promise.all([getResults(ses, before, yesterday), getMatches(ses, before, before), readBoardTimes().catch(() => null)]);
        if (live) setD({ results, before: m, times });
      } catch { /* the button stays away */ }
    })();
    return () => { live = false; };
  }, [before, yesterday]);
  return useMemo(() => {
    if (!d) return null;
    const rows = { boards, matches: [...matches, ...d.before], results: d.results };
    return gradedCard(yesterday, today, rows, d.times) ?? gradedCard(before, today, rows, d.times);
  }, [d, boards, matches, today, yesterday, before]);
}

/** Home's slim button. A number that came up in several places counts once; a miss is not counted. A day with no match says only that it was graded. */
export function YesterdayResults(p: GradedAsk & { pro: boolean; weekUsed: boolean; now: number }) {
  const { colors } = useTheme();
  const card = useGradedDay(p);
  const [open, setOpen] = useState(false);
  if (!card) return null;
  const { box, straight } = gradedCounts(card), B = G.button;
  const title = card.date === addDays(p.today, -1) ? B.title : B.titleDay.replace('{weekday}', new Date(`${card.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }));
  const count = (type: 'box' | 'straight', n: number) => (n ? <Count key={type} type={type} text={B[type].replace('{n}', String(n))} /> : null);
  return (
    <>
      <TouchableOpacity testID="yesterday-results" accessibilityRole="button" onPress={() => { setOpen(true); countVisitEvent('yesterday_open'); }} activeOpacity={0.85}
        style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.premium + '88', backgroundColor: colors.surface, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, flexGrow: 1, fontSize: 15, fontWeight: '800', color: colors.text }}>{title}{box + straight ? '' : ` · ${B.none}`}</Text>
        {count('box', box)}{count('straight', straight)}
        <ChevronRight size={18} color={colors.textSecondary} />
      </TouchableOpacity>
      {open ? <Sheet testID="yesterday-sheet" title={card.title} closeLabel={G.close} onClose={() => setOpen(false)}><GradedBody {...p} card={card} onLeave={() => setOpen(false)} /></Sheet> : null}
    </>
  );
}
function Count({ type, text }: { type: 'box' | 'straight'; text: string }) {
  const { colors } = useTheme();
  const look = useLook(type);
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: look.fill }} /><Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{text}</Text></View>;
}

/** The card as it stood on Home, in the sheet: the same tiles, strip, scoring sheet and lines. Its one way on is the full record. */
function GradedBody({ card, today, pro, weekUsed, boards, now, onLeave }: { card: GradedCard; today: string; pro: boolean; /** this member has had, or has, the free week */ weekUsed: boolean; boards: readonly BoardRow[]; now: number; onLeave: () => void }) {
  const { colors, scheme } = useTheme();
  const [how, setHow] = useState(false);
  const [offer, setOffer] = useState(false);
  useEffect(() => { let live = true; if (!pro && !weekUsed) void weekOpen().then(x => { if (live) setOffer(x); }); return () => { live = false; }; }, [pro, weekUsed]);
  const tripled = new Set((triplePast(today, boards).get(card.date) ?? []).map(t => t.digits));
  const small = { fontSize: 13, lineHeight: 19, color: colors.textSecondary } as const;
  const leave = (to: string) => () => { onLeave(); go(to)(); };
  return (
    <View testID="home-graded" style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ ...small, color: colors.text }}>{G.notRandom.replace('Pick 3', 'Pick\u00a03')}</Text>
        <Text style={small}>{card.sub.replace('Pick 3', 'Pick\u00a03')}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{card.tiles.map((t, i) => <Tile key={i} t={t} triple={tripled.has(t.digits)} onOpen={t.type ? leave(RECORD_PATHS.tile(card.date, t.digits)) : undefined} />)}</View>
      {card.tiles.some(t => tripled.has(t.digits)) ? <TripleLegend label={TRIPLE_COPY.number} /> : null}
      {card.spot ? <View style={{ borderLeftWidth: 3, borderLeftColor: colors.cyan, backgroundColor: colors.cyan + '14', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}><Text style={{ fontSize: 15, lineHeight: 21, fontWeight: '800', color: colors.text }}>{card.spot}</Text></View> : null}
      <View>
        <Text style={small}>{G.line}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => setHow(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.text, textDecorationLine: 'underline' }}>{G.how}</Text></TouchableOpacity>
      </View>
      {/* RUN-ALL-1: "See the full record" stands where "Open today's board" stood. Filled for Pro, outlined for Free, as before (CTA-2 item 5). */}
      <TouchableOpacity testID="full-record" accessibilityRole="link" onPress={leave(RECORD_PATHS.yesterday(card.date))}
        style={{ minHeight: 50, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.premium, backgroundColor: pro ? colors.premium : 'transparent' }}>
        <Text style={{ fontSize: 15, lineHeight: 20, textAlign: 'center', fontWeight: '900', color: !pro ? colors.text : scheme === 'light' ? '#FFFFFF' : '#1A1200' }}>{G.full} ›</Text>
      </TouchableOpacity>
      {offer && !pro && !weekUsed ? <Text style={{ ...small, textAlign: 'center' }}>{G.offer}</Text> : null}
      {card.onTime ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{sawLine('allday', card.date, now)}</Text> : null}
      <HowSheet visible={how} onClose={() => setHow(false)} />
    </View>
  );
}
