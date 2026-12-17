/**
 * TRIPLE BOARD SIGNAL, web app and phone app (operator, 2026-12-16). One exact order on all three of a day's boards.
 *  - TripleCard  Home: Pro sees the number and its place on each board; Free sees the same drawing covered, and one button.
 *                On the day after, Free sees yesterday's triple, whatever was drawn.
 *  - TripleSlim  Slates: one line, so the six picks of the grid still fit one screen.
 * How often a triple is posted is said on the Pro sheet only, never here: Home shows today's match count (Ledger 2026-12-16).
 * Free is told HOW MANY by the server (member_triple) and nothing else. Until that function is there Free sees nothing new.
 * The sheet opens from a tap only. Nothing here is on the public site, the join page or a signed-out screen.
 */
import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { TripleMark } from '@/components/TripleMark';
import { TripleArt, TripleCovered, TripleDigits, useEmber } from '@/components/member/TripleArt';
import { useProSheet } from '@/components/member/ProCovered';
import { useBoardTimes } from '@/components/member/boardTimes';
import { go } from '@/components/member/parts';
import { useWide } from '@/components/member/Wide';
import { TRIPLE_COPY as T, nth } from '@/constants/tripleCopy';
import { getSession } from '@/lib/memberAuth';
import { addDays, getTriple, getTripleDays, numberPath, type BoardRow } from '@/lib/memberData';
import { tripleCount, tripleDays, tripleYesterday, triplesOf, type Triple, type TripleDays, type TripleFacts } from '@/lib/memberTriple';
import { useTheme } from '@/lib/theme';

export interface TripleAsk { pro: boolean; today: string; boards: readonly BoardRow[]; /** when the boards were read: a new read asks again */ at: number; /** false where this screen does not show Free all six of the All-Day board */ showsSix?: boolean }

let rare: Promise<TripleDays | null> | null = null;
/** Read once a visit; a failure is asked again next time and shows no line. */
const readRare = async (): Promise<TripleDays | null> => {
  const s = await getSession(); if (!s) return null;
  rare = rare ?? getTripleDays(s).then(tripleDays);
  return rare.catch(() => { rare = null; return null; });
};

/** Exported for the Home ticker (WEB-2 section 3): Pro's numbers, or Free's covered count. */
export function useTriple({ pro, today, boards, at, showsSix = true }: TripleAsk): { mine: Triple[]; free: TripleFacts | null } {
  const [n, setN] = useState(0);
  const [days, setDays] = useState<TripleDays | null>(null);
  useEffect(() => {
    let live = true;
    if (pro) { setN(0); return; }
    void (async () => { try { const s = await getSession(); const a = s ? await getTriple(s) : null; if (live) setN(tripleCount(a)); } catch { if (live) setN(0); } })();
    return () => { live = false; };
  }, [pro, today, at]);
  const mine = pro ? triplesOf(today, boards) : [];
  const any = !pro && n > 0;
  useEffect(() => { let live = true; if (any) void readRare().then(d => { if (live) setDays(d); }); return () => { live = false; }; }, [any]);
  const near = showsSix && boards.filter(b => b.slate_date === today && b.scope === 'allday').length === 6;
  return { mine, free: !pro && n > 0 ? { n, near, days } : null };
}
const path = (t: Triple, date: string) => numberPath({ slate_date: date, scope: 'allday', rank: t.places.allday });

function Gold({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, scheme } = useTheme();
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 50, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.premium }}><Text style={{ fontSize: 16, fontWeight: '900', color: scheme === 'light' ? '#FFFFFF' : '#1A1200' }}>{label}</Text></TouchableOpacity>;
}

export function TripleCard(ask: TripleAsk & { inset?: number }) {
  const { colors } = useTheme();
  const { ember } = useEmber();
  const wide = useWide();
  const openPro = useProSheet();
  const times = useBoardTimes();
  const { mine, free } = useTriple(ask);
  const past = ask.pro ? [] : tripleYesterday(ask.today, ask.boards, times);
  if (!mine.length && !free && !past.length) return null;
  const box = { marginHorizontal: ask.inset ?? 0, marginTop: 10, borderRadius: 16, borderWidth: 1.5, borderColor: ember, backgroundColor: colors.surface, padding: 14, gap: 12 } as const;
  const head = (title: string) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><TripleMark size={18} color={ember} /><Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 14, fontWeight: '900', letterSpacing: 1.5, color: ember }}>{title}</Text></View>;
  const line = { fontSize: 15, lineHeight: 21, color: colors.text } as const, small = { fontSize: 13, lineHeight: 19, color: colors.textSecondary } as const;
  const side = wide ? ({ flex: 1, justifyContent: 'center', gap: 10 } as const) : ({ gap: 10 } as const);
  return (
    <>
      {mine.length > 0 ? (
        <View style={box}>
          {head(T.title)}
          <View style={wide ? { flexDirection: 'row', gap: 24, alignItems: 'center' } : { gap: 14 }}>
            {mine.map(t => <TouchableOpacity key={t.digits} accessibilityRole="link" accessibilityLabel={`${T.open}: ${t.digits.split('').join(' ')}`} onPress={go(path(t, ask.today))} style={wide ? { width: 330 } : undefined}><TripleArt t={t} /></TouchableOpacity>)}
            <View style={side}><Text style={line}>{nth(mine.length, T.pro, T.proMany)}</Text></View>
          </View>
        </View>
      ) : free ? (
        <View style={box}>
          {head(T.title)}
          <View style={wide ? { flexDirection: 'row', gap: 24, alignItems: 'center' } : { gap: 14 }}>
            <View style={wide ? { width: 330 } : undefined}><TripleCovered /></View>
            <View style={side}>
              <Text style={line}><Text style={{ fontWeight: '800' }}>{nth(free.n, T.free, T.freeMany)}</Text>{free.near ? ` ${nth(free.n, T.near, T.nearMany)}` : ''}</Text>
              <Gold label={nth(free.n, T.button, T.buttonMany)} onPress={() => openPro('triple', free)} />
            </View>
          </View>
        </View>
      ) : null}
      {past.length > 0 ? (
        <View style={[box, { borderWidth: 1, borderColor: ember + '88', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }]}>
          {past.map(t => <TouchableOpacity key={t.digits} accessibilityRole="link" accessibilityLabel={`${T.open}: ${t.digits.split('').join(' ')}`} onPress={go(path(t, addDays(ask.today, -1)))} style={{ minHeight: 44, justifyContent: 'center' }}><TripleDigits digits={t.digits} size={22} /></TouchableOpacity>)}
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 2 }}>
            <Text accessibilityRole="header" style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1.2, color: ember }}>{nth(past.length, T.yesterday.head, T.yesterday.headMany)}</Text>
            <Text style={small}>{nth(past.length, T.yesterday.line, T.yesterday.lineMany)}</Text>
          </View>
          {free ? null : <TouchableOpacity accessibilityRole="button" onPress={() => openPro('board')} style={{ minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: colors.premium, paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ fontSize: 14, fontWeight: '900', color: colors.text }}>{T.yesterday.button}</Text></TouchableOpacity>}
        </View>
      ) : null}
    </>
  );
}

/**
 * WEB-2 section 2 (Ledger 12/16 1:36 PM): Home's Triple Board Signal, a slim banner at most half the card's height:
 * the title, one line, one button. The rarity line is NOT here: it stays in the Pro sheet and on the number page.
 * One banner at a time: today's for Pro (the number opens), today's covered for Free (the Pro sheet), else yesterday's for Free.
 */
export function TripleBanner(ask: TripleAsk & { inset?: number }) {
  const { colors } = useTheme();
  const { ember } = useEmber();
  const openPro = useProSheet();
  const times = useBoardTimes();
  const { mine, free } = useTriple(ask);
  const past = ask.pro || mine.length || free ? [] : tripleYesterday(ask.today, ask.boards, times);
  if (!mine.length && !free && !past.length) return null;
  const title = past.length ? nth(past.length, T.yesterday.head, T.yesterday.headMany) : T.title;
  const line = mine.length ? nth(mine.length, T.pro, T.proMany) : free ? nth(free.n, T.free, T.freeMany) : nth(past.length, T.yesterday.line, T.yesterday.lineMany);
  // CTA-2 item 5: Home's one filled button is the offer at its foot, so this one is outlined.
  const gold = { minHeight: 44, borderRadius: 10, borderWidth: 1.5, borderColor: colors.premium, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' } as const;
  const goldText = { fontSize: 14, fontWeight: '900', color: colors.text } as const;
  return (
    <View style={{ marginHorizontal: ask.inset ?? 0, marginTop: 10, borderRadius: 14, borderWidth: 1.5, borderColor: ember, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><TripleMark size={16} color={ember} /><Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, fontWeight: '900', letterSpacing: 1.2, color: ember }}>{title}</Text></View>
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.text }}>{line}</Text>
      </View>
      {mine.length ? (
        <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${T.open}: ${mine[0].digits.split('').join(' ')}`} onPress={go(path(mine[0], ask.today))} style={{ minHeight: 44, justifyContent: 'center' }}><TripleDigits digits={mine[0].digits} size={18} /></TouchableOpacity>
      ) : free ? (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={nth(free.n, T.button, T.buttonMany)} onPress={() => openPro('triple', free)} style={gold}><Text style={goldText}>{T.slim}</Text></TouchableOpacity>
      ) : (
        <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${T.open}: ${past[0].digits.split('').join(' ')}`} onPress={go(path(past[0], addDays(ask.today, -1)))} style={{ minHeight: 44, justifyContent: 'center' }}><TripleDigits digits={past[0].digits} size={18} /></TouchableOpacity>
      )}
    </View>
  );
}

export function TripleSlim(ask: TripleAsk & { inset?: number }) {
  const { colors, scheme } = useTheme();
  const { ember } = useEmber();
  const openPro = useProSheet();
  const { mine, free } = useTriple(ask);
  const row = { marginHorizontal: ask.inset ?? 0, marginTop: 6, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1.5, borderColor: ember, backgroundColor: colors.surface, paddingHorizontal: 10 } as const;
  const title = <><TripleMark size={18} color={ember} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: '900', letterSpacing: 0.9, color: ember }}>{T.title}</Text></>;
  if (mine.length) return <View style={row}>{title}{mine.map(t => <TouchableOpacity key={t.digits} accessibilityRole="link" accessibilityLabel={`${T.open}: ${t.digits.split('').join(' ')}`} onPress={go(path(t, ask.today))} style={{ minHeight: 44, justifyContent: 'center' }}><TripleDigits digits={t.digits} size={16} /></TouchableOpacity>)}</View>;
  if (free) return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${T.title}. ${nth(free.n, T.free, T.freeMany)} ${nth(free.n, T.button, T.buttonMany)}`} onPress={() => openPro('triple', free)} style={row}>
      {title}<View style={{ borderRadius: 9, backgroundColor: colors.premium, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ fontSize: 13, fontWeight: '900', color: scheme === 'light' ? '#FFFFFF' : '#1A1200' }}>{T.slim}</Text></View>
    </TouchableOpacity>
  );
  return null;
}
