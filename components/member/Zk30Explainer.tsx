/**
 * RECORD-2 Part 5: the ZK30 stamp and its explainer in the app. Every word, colour and measure is constants/zk30Copy.ts, the same the site
 * and the join page draw from. The tiles are empty shapes: nothing of the ZK30 engine is read. A signed-in member closes it; there is no offer.
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { ZK30_COPY as Z, ZK30_GRID as G, ZK30_LOOK as L } from '@/constants/zk30Copy';
import { useEscape } from '@/hooks/useEscape';
import { useTheme } from '@/lib/theme';
import { outlineOf } from '@/lib/stateOutline';
import { countVisitEvent } from '@/lib/visitCount';

export function Zk30Stamp({ state, from }: { /** the first of the chosen states */ state: string | null; from: string }) {
  const { colors, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity testID="stamp-state" accessibilityRole="button" accessibilityLabel={Z.stamp} onPress={() => setOpen(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, backgroundColor: colors.blue, transform: [{ rotate: '-2deg' }] }}>
          <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 0.6, fontFamily: theme.typography.fontFamily.monoBold, color: scheme === 'light' ? '#FFFFFF' : '#0A0613' }}>{Z.stamp}</Text>
        </View>
      </TouchableOpacity>
      {open ? <Zk30Explainer state={state} from={from} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function Zk30Explainer({ state, from, onClose }: { state: string | null; from: string; onClose: () => void }) {
  const land = outlineOf(state), height = G.rows * G.height + (G.rows - 1) * G.gap;
  useEscape(onClose);
  useEffect(() => { countVisitEvent('zk30_explainer_open', { from }); }, [from]);
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
        <Pressable onPress={onClose} accessibilityLabel={Z.close} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.68)' }} />
        <View testID="zk30-explainer" accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, borderRadius: 18, borderWidth: 1.5, borderColor: L.edge, backgroundColor: L.panel, padding: 16 }}>
          <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 22, lineHeight: 28, fontWeight: '900', color: L.text, marginRight: 44, marginBottom: 8 }}>{Z.title}</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, color: L.text, marginBottom: 8 }}>{Z.line}</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: '800', color: L.pale }}>{Z.soon}</Text>
          <View accessible accessibilityRole="image" accessibilityLabel={Z.sample} style={{ height, marginVertical: 14 }}>
            {land ? <Svg testID="zk30-outline" width="100%" height={height} viewBox={`-4 -4 ${land[0] + 8} ${land[1] + 8}`} style={{ position: 'absolute' }}><Path d={land[2]} fill={L.land} stroke={L.blue} strokeWidth={2} /></Svg> : null}
            <View style={{ gap: G.gap }}>
              {Array.from({ length: G.rows }, (_, r) => (
                <View key={r} style={{ flexDirection: 'row', gap: G.gap }}>
                  {Array.from({ length: G.cols }, (_c, i) => (
                    <View key={i} testID="zk30-tile" style={{ flex: 1, height: G.height, borderRadius: G.radius, borderWidth: 1, borderColor: L.edge, backgroundColor: L.tile, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      {[0, 1, 2].map(k => <View key={k} style={{ width: 7, height: 14, borderRadius: 3, backgroundColor: L.pale, opacity: 0.75 }} />)}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ minHeight: 50, borderRadius: 12, backgroundColor: L.blue, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 17, fontWeight: '800', color: '#06121E' }}>{Z.close}</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={Z.close} onPress={onClose} style={{ position: 'absolute', top: 8, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={22} color={L.text} /></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
