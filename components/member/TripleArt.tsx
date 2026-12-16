/**
 * The drawn part of a Triple Board Signal: the three boards as rings, joined to one number.
 *  - TripleArt     Pro: the number and its place on each board.
 *  - TripleCovered Free: the same drawing with nothing in it. It takes NO property at all, so no value can be handed to it.
 *  - TripleTop     what stands above the Pro block when the sheet was opened from a triple. It takes a count, never a number.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import Lock from 'lucide-react-native/dist/esm/icons/lock';
import { TripleMark } from '@/components/TripleMark';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { TRIPLE_COPY as T, nth } from '@/constants/tripleCopy';
import { theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { easternClock, fmtDay, freeReleased, type Scope } from '@/lib/memberData';
import type { Triple, TripleDays, TripleFacts } from '@/lib/memberTriple';
import { useTheme } from '@/lib/theme';

const MONO = theme.typography.fontFamily.monoBold;
const ORDER: readonly Scope[] = ['midday', 'evening', 'allday'];
/** The ember of this theme, and the text that sits on it. */
export const useEmber = () => { const { colors, scheme } = useTheme(); return { ember: colors.orange, ink: scheme === 'light' ? '#FFFFFF' : '#0A0613' }; };

function Glow({ children }: { children: React.ReactNode }) {
  const { ember } = useEmber();
  const still = useReduceMotion();
  const v = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    if (still) { v.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 0.8, duration: 1800, useNativeDriver: false }), Animated.timing(v, { toValue: 0.35, duration: 1800, useNativeDriver: false })]));
    loop.start();
    return () => loop.stop();
  }, [still, v]);
  return <Animated.View style={{ borderRadius: 14, shadowColor: ember, shadowOffset: { width: 0, height: 0 }, shadowRadius: 18, shadowOpacity: v as unknown as number, flexDirection: 'row', gap: 8 }}>{children}</Animated.View>;
}

function Drawing({ ring, centre, label }: { ring: (s: Scope) => React.ReactNode; centre: React.ReactNode; label: string }) {
  const { colors } = useTheme();
  const { ember } = useEmber();
  const stem = (h: number) => <View style={{ width: 2, height: h, backgroundColor: ember }} />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 330, alignSelf: 'center', alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', width: '100%' }}>
        {ORDER.map(s => (
          <View key={s} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textSecondary, marginBottom: 5 }}>{C.boardName[s]}</Text>
            <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: ember, backgroundColor: ember + '1C', alignItems: 'center', justifyContent: 'center' }}>{ring(s)}</View>
            {stem(9)}
          </View>
        ))}
      </View>
      <View style={{ width: '66.8%', height: 2, backgroundColor: ember }} />
      {stem(9)}
      <Glow>{centre}</Glow>
    </View>
  );
}
const tile = { width: 50, height: 58, borderRadius: 11, alignItems: 'center', justifyContent: 'center' } as const;

export function TripleArt({ t }: { t: Triple }) {
  const { colors } = useTheme();
  const { ember, ink } = useEmber();
  return (
    <Drawing label={`${t.digits.split('').join(' ')}. ${ORDER.map(s => T.place.replace('{place}', C.posted[t.places[s] - 1]).replace('{board}', C.boardName[s])).join('. ')}`}
      ring={s => <Text style={{ fontSize: 15, fontFamily: MONO, fontWeight: '900', color: colors.text }}>{C.posted[t.places[s] - 1]}</Text>}
      centre={t.digits.split('').map((d, i) => <View key={i} style={[tile, { backgroundColor: ember }]}><Text style={{ fontSize: 32, lineHeight: 38, fontFamily: MONO, fontWeight: '900', color: ink }}>{d}</Text></View>)} />
  );
}

export function TripleCovered() {
  const { ember } = useEmber();
  return (
    <Drawing label={T.covered} ring={() => <Lock size={17} color={ember} strokeWidth={2.6} />}
      centre={[0, 1, 2].map(i => <View key={i} style={[tile, { backgroundColor: ember + '24', borderWidth: 2, borderColor: ember }]}><Text style={{ fontSize: 28, lineHeight: 34, fontWeight: '900', color: ember }}>?</Text></View>)} />
  );
}

/** Small ember tiles, in a row of text. */
export function TripleDigits({ digits, size = 18 }: { digits: string; size?: number }) {
  const { ember, ink } = useEmber();
  return <View accessible accessibilityLabel={digits.split('').join(' ')} style={{ flexDirection: 'row', gap: 3 }}>{digits.split('').map((d, i) => <View key={i} style={{ width: size * 1.25, height: size * 1.55, borderRadius: 6, backgroundColor: ember, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: size, lineHeight: size * 1.3, fontFamily: MONO, fontWeight: '900', color: ink }}>{d}</Text></View>)}</View>;
}

export const rareLine = (d: TripleDays): string => T.rare.replace('{d}', String(d.days)).replace('{of}', String(d.of)).replace('{from}', fmtDay(d.from));

export function TripleTop({ facts, now = Date.now() }: { facts: TripleFacts; now?: number }) {
  const { colors } = useTheme();
  const { ember } = useEmber();
  const { n, near, days } = facts, today = easternClock(now).date;
  const opens = [nth(n, T.sheet.number, T.sheet.numberMany), ...(freeReleased('midday', today, now) ? [] : [T.sheet.midday]), T.sheet.evening];
  return (
    <View style={{ gap: 12, paddingHorizontal: 12, paddingBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -30, marginRight: 44, minHeight: 30 }}><TripleMark size={18} color={ember} /><Text style={{ fontSize: 13, fontWeight: '900', letterSpacing: 1.4, color: ember }}>{T.title}</Text></View>
      <Text accessibilityRole="header" style={{ fontSize: 21, lineHeight: 27, fontWeight: '900', color: colors.text }}>{near ? nth(n, T.sheet.near, T.sheet.nearMany) : nth(n, T.sheet.head, T.sheet.headMany)}</Text>
      <TripleCovered />
      <View style={{ gap: 5 }}>
        <Text accessibilityRole="header" aria-level={3} style={{ fontSize: 13, fontWeight: '900', color: colors.textSecondary }}>{T.sheet.opens}</Text>
        {opens.map(l => <View key={l} style={{ flexDirection: 'row', gap: 9 }}><View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: ember }} /><Text style={{ flex: 1, fontSize: 15, lineHeight: 21, color: colors.text }}>{l}</Text></View>)}
      </View>
      <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textSecondary }}>{days ? `${rareLine(days)} ` : ''}{T.sheet.plain}</Text>
    </View>
  );
}
