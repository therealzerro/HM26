/**
 * WEB-2 section 3 — the Home ticker. The lines come from lib/memberTicker.ts (real rows only); this only draws them.
 *  - It runs right to left at a reading pace and stops while a pointer is over it or a finger is on it (f).
 *  - With reduced motion it does not move: one line shows, and the arrow brings the next (f).
 *  - Every line is a door to the Track Record, all states, the last 7 days (RECORD-2 Part 6); a covered line opens the Pro sheet (b).
 *  - Gold for an exact-order match, green for any order, ember for the Triple Board Signal (d).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useProSheet } from '@/components/member/ProCovered';
import { MatchMark } from '@/components/member/Match';
import { TripleMark } from '@/components/TripleMark';
import { useEmber } from '@/components/member/TripleArt';
import { go } from '@/components/member/parts';
import { RECORD_LINK } from '@/constants/recordLinks';
import { RECORD_PATHS } from '@/lib/recordPath';
import { matchLook } from '@/lib/memberMatch';
import { TICKER_COPY as K, type TickerLine } from '@/lib/memberTicker';

const SPEED = 42;   // px a second

/** `wrap`: the still view (reduced motion) wraps the line instead of running it. */
function Line({ l, onTap, wrap = false }: { l: TickerLine; onTap: () => void; wrap?: boolean }) {
  const { colors, scheme } = useTheme();
  const { ember } = useEmber();
  const look = l.tone === 'straight' || l.tone === 'box' ? matchLook(l.tone, colors, scheme) : null;
  const ink = l.tone === 'triple' ? ember : look ? look.fill : l.tone === 'board' ? colors.premium : colors.textSecondary;
  const label = `${l.lead ? `${l.lead}, ` : ''}${l.text}${l.mine ? `, ${K.mine}` : ''}`;
  const body = (
    <View style={{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', alignItems: 'center', columnGap: 7, rowGap: 2, paddingHorizontal: 14, ...(wrap ? { minHeight: 44, paddingVertical: 8 } : { height: 44 }) }}>
      {look ? <MatchMark type={l.tone as 'straight' | 'box'} size={13} color={look.fill} /> : l.tone === 'triple' ? <TripleMark size={14} color={ember} /> : <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: ink }} />}
      {l.lead ? <Text numberOfLines={wrap ? undefined : 1} style={{ fontSize: 12, fontWeight: '900', letterSpacing: 1, color: ink }}>{l.lead}</Text> : null}
      <Text numberOfLines={wrap ? undefined : 1} style={{ flexShrink: wrap ? 1 : 0, fontSize: 13, fontWeight: '700', color: colors.text }}>{l.lead && !wrap ? '· ' : ''}{l.text}</Text>
      {l.mine ? <View style={{ borderRadius: 6, borderWidth: 1, borderColor: colors.gold, paddingHorizontal: 6, paddingVertical: 1 }}><Text style={{ fontSize: 10, fontWeight: '900', color: colors.gold }}>{K.mine}</Text></View> : null}
    </View>
  );
  return <TouchableOpacity accessibilityRole={l.door && 'pro' in l.door ? 'button' : 'link'} accessibilityLabel={label} onPress={onTap}>{body}</TouchableOpacity>;
}

export function Ticker({ lines, inset = 0 }: { lines: readonly TickerLine[]; inset?: number }) {
  const { colors } = useTheme();
  const openPro = useProSheet();
  const still = useReduceMotion();
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);            // the width of one run of lines
  const [held, setHeld] = useState(false);
  const [one, setOne] = useState(0);        // reduced motion: the line shown
  const tap = useMemo(() => (l: TickerLine) => () => {
    // RECORD-2 Part 6: the ticker is a door to the record. A line about a board still covered for Free keeps the Pro sheet.
    if (l.door && 'pro' in l.door) openPro(l.door.pro); else go(RECORD_PATHS.marquee())();
  }, [openPro]);

  useEffect(() => {
    if (still || held || w <= 0) return;
    // from where it stopped to one run's width left, then round again from the start
    const from = ((x as unknown as { _value: number })._value ?? 0) % w;
    x.setValue(from);
    const run = (start: number) => Animated.timing(x, { toValue: -w, duration: ((w + start) / SPEED) * 1000, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' });
    let live = true;
    const loop = (start: number) => run(start).start(({ finished }) => { if (finished && live) { x.setValue(0); loop(0); } });
    loop(from);
    return () => { live = false; x.stopAnimation(); };
  }, [still, held, w, x]);

  if (lines.length === 0) return null;
  const frame = { marginHorizontal: inset, marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' } as const;

  if (still) {
    const l = lines[one % lines.length];
    return (
      <View accessibilityRole="summary" accessibilityLabel={K.label} style={[frame, { flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ flex: 1, minWidth: 0 }}><Line l={l} onTap={tap(l)} wrap /></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Next line, ${(one % lines.length) + 1} of ${lines.length}`} onPress={() => setOne(n => n + 1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 18, fontWeight: '900', color: colors.cyan }}>›</Text>
        </TouchableOpacity>
      </View>
    );
  }
  const run = (k: string) => <View key={k} style={{ flexDirection: 'row' }}>{lines.map(l => <Line key={`${k}${l.key}`} l={l} onTap={tap(l)} />)}</View>;
  return (
    <Pressable accessibilityRole="summary" accessibilityLabel={K.label} style={frame}
      onHoverIn={() => setHeld(true)} onHoverOut={() => setHeld(false)} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
      // a finger on a line also stops it: the line's own tap still opens its door
      onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)}>
      <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: x }] }}>
        <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row' }}>{run('a')}</View>
        {run('b')}
      </Animated.View>
      {/* says it can be tapped, and is the same door */}
      <TouchableOpacity testID="ticker-open" accessibilityRole="link" accessibilityLabel={RECORD_LINK.see} onPress={go(RECORD_PATHS.marquee())} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderLeftWidth: 1, borderLeftColor: colors.border }}><Text style={{ fontSize: 18, fontWeight: '900', color: colors.cyan }}>›</Text></TouchableOpacity>
    </Pressable>
  );
}
