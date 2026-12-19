/**
 * One compact segmented control for the member screens (WEBAPP-UI-3 item 5, RECORD-2 Part 2): the control is at most 36 px tall, each part's
 * tap area is 44. It fills the width it is given; parts share it by the length of their words.
 */
import React from 'react';
import { Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';

export interface Segment<T extends string> { value: T; label: string }
export function Segmented<T extends string>({ options, value, onChange, label, testID, style, size = 13 }: { options: readonly Segment<T>[]; value: T; onChange: (v: T) => void; label: string; testID?: string; style?: ViewStyle; size?: number }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ flexDirection: 'row', height: 44, alignItems: 'center' }, style]}>
      {/* the 34 px frame is drawn behind; the parts stand over it at the full 44 */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 5, height: 34, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgElevated }} />
      {options.map(o => {
        const on = o.value === value;
        return (
          <TouchableOpacity key={o.value} testID={testID ? `${testID}-${o.value}` : undefined} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)} activeOpacity={0.8}
            style={{ flexGrow: 1, flexBasis: 'auto', height: 44, justifyContent: 'center', paddingHorizontal: 3 }}>
            <View style={{ height: 28, borderRadius: 7, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.primary + '2E' : 'transparent', borderWidth: on ? 1 : 0, borderColor: colors.primary + '99' }}>
              <Text numberOfLines={1} style={{ fontSize: size, fontWeight: on ? '900' : '700', color: on ? colors.text : colors.textSecondary }}>{o.label}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
