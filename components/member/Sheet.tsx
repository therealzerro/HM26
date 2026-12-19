/** A sheet from the foot of the screen: closed by X, by a swipe down on its head, by tapping outside it and by Escape (the Modal's own). */
import React, { useMemo } from 'react';
import { Modal, PanResponder, Platform, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import X from 'lucide-react-native/dist/esm/icons/x';
import { theme } from '@/constants/theme';
import { useEscape } from '@/hooks/useEscape';
import { useTheme } from '@/lib/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';

export const SWIPE_CLOSE = 60;
export function Sheet({ title, closeLabel, onClose, children, testID }: { title?: string; closeLabel: string; onClose: () => void; children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const still = useReduceMotion();
  useEscape(onClose);
  const pan = useMemo(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onPanResponderRelease: (_e, g) => { if (g.dy > SWIPE_CLOSE) onClose(); } }), [onClose]);
  return (
    <Modal transparent visible animationType={still ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={onClose} accessibilityLabel={closeLabel} />
        <View testID={testID} accessibilityViewIsModal style={{ maxHeight: '92%', width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.bgElevated, borderTopLeftRadius: theme.borderRadius.sheet, borderTopRightRadius: theme.borderRadius.sheet, borderTopWidth: 1.5, borderColor: colors.purple + '44' }}>
          <View {...pan.panHandlers} testID="sheet-head" style={[{ minHeight: 52, justifyContent: 'center', paddingLeft: 16, paddingRight: 56 }, Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as object) : null]}>
            <View style={{ position: 'absolute', top: 8, left: '50%', marginLeft: -18, width: 36, height: 4, borderRadius: 2, backgroundColor: colors.textTertiary }} />
            {title ? <Text accessibilityRole="header" aria-level={2} style={{ fontSize: 18, fontWeight: '900', color: colors.text, paddingTop: 8 }}>{title}</Text> : null}
          </View>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} style={{ position: 'absolute', top: 6, right: 6, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={20} color={colors.textSecondary} /></TouchableOpacity>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 28, gap: 12 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
