/** The mark of a Triple Board Signal: three rings that meet. Ember, because gold means a drawn straight (operator, MKT-88). */
import React from 'react';
import { View } from 'react-native';

export function TripleMark({ size = 14, color }: { size?: number; color: string }) {
  const d = Math.round(size * 0.62), b = Math.max(1.5, size / 11);
  const ring = (left: number, top: number) => <View style={{ position: 'absolute', left, top, width: d, height: d, borderRadius: d / 2, borderWidth: b, borderColor: color }} />;
  return <View style={{ width: size, height: size }}>{ring(0, size - d)}{ring(size - d, size - d)}{ring((size - d) / 2, 0)}</View>;
}
