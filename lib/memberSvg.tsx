/**
 * SPEED-01 step C (Ledger 2026-12-16 3:35 PM) — the member WEB build only. metro.config.js points react-native-svg here.
 * The browser draws svg itself, so the full package (touch, transforms, file loading, a byte-buffer helper) is not needed:
 * the icons and the few drawings of the member screens use these plain shapes. A shape not listed here fails
 * __tests__/memberTrims.test.ts, so it cannot quietly go missing. Every other build keeps the real package.
 */
import React, { forwardRef } from 'react';
// @ts-expect-error react-native-web's own element maker (web only; the phone types do not list it)
import { unstable_createElement as createElement } from 'react-native';

type Shape = Record<string, unknown> & { children?: React.ReactNode };
const shape = (tag: string) => {
  const C = forwardRef<unknown, Shape>((props, ref) => createElement(tag, { ...props, ref }) as React.ReactElement);
  C.displayName = tag;
  return C;
};

export const Svg = shape('svg');
export const G = shape('g');
export const Path = shape('path');
export const Circle = shape('circle');
export const Ellipse = shape('ellipse');
export const Rect = shape('rect');
export const Line = shape('line');
export const Polyline = shape('polyline');
export const Polygon = shape('polygon');
export const Defs = shape('defs');
export const LinearGradient = shape('linearGradient');
export const Stop = shape('stop');
export default Svg;
