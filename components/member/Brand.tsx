/**
 * P3 — brand pieces of the member web app (Ledger work order 2026-12-15 4:26 PM, 3.1–3.9).
 * Pictures are small WebP files made from assets already in the repo (assets/marketing/brief_frame_point.png,
 * two panels). Each is drawn only where it is used, so none loads before the first board is readable
 * (the avatar aside, which is on Account). No picture carries a number.
 */
import React from 'react';
import { Image, Platform, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Zap from 'lucide-react-native/dist/esm/icons/zap';
import { useTheme } from '@/lib/theme';

const FRAME = require('@/assets/member/anchor-frame.webp');
const CROP = require('@/assets/member/anchor-crop.webp');
const HELMET = require('@/assets/member/helmet.webp');
export const LEARN_PICTURES: Record<string, number> = {
  receipts: require('@/assets/member/learn-receipts.webp'),
  cadence: require('@/assets/member/learn-cadence.webp'),
};

/** 3.1 The Pro Brief frame: the anchor pointing at the screen, with the caller's covered tiles inside the screen. */
export function AnchorFrame({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ width: '100%', aspectRatio: 640 / 600, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0d0716' }}>
      <Image source={FRAME} accessibilityIgnoresInvertColors alt="" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} resizeMode="cover" />
      {/* The screen in the picture: 7% to 93% across, 5.3% to 58.7% down. */}
      <View style={{ position: 'absolute', left: '9%', right: '9%', top: '8%', height: '48%', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

/** 3.2 The same anchor, cropped, for empty states. Decorative: the words beside it carry the meaning. */
export function AnchorCrop({ width = 150, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width, aspectRatio: 360 / 280, borderRadius: 12, overflow: 'hidden', alignSelf: 'center' }, style]}>
      <Image source={CROP} alt="" style={{ width: '100%', height: '100%' }} resizeMode="cover" />
    </View>
  );
}

/** 3.3 The profile picture: the helmet. Never a trophy, cup or medal. */
export function Helmet({ size = 72 }: { size?: number }) {
  return <Image source={HELMET} alt="" style={{ width: size, height: size, borderRadius: size / 2 }} />;
}

/** 3.4 The bolt mark as the loading indicator. It pulses; under reduced motion it stands still (lib/memberWebCss.ts). */
export function BoltLoader({ size = 26, color, label = 'Loading' }: { size?: number; color?: string; label?: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} {...(Platform.OS === 'web' ? ({ dataSet: { hm: 'bolt' } } as object) : {})} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Zap size={size} color={color ?? colors.gold} strokeWidth={2.6} />
    </View>
  );
}

/** An empty state: the anchor, a title, a line, and whatever the screen adds under it. */
export function EmptyAnchor({ title, line, children }: { title?: string; line?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 28, gap: 8 }}>
      <AnchorCrop />
      {title ? <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center', marginTop: 6 }}>{title}</Text> : null}
      {line ? <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' }}>{line}</Text> : null}
      {children}
    </View>
  );
}

export { useStampPress } from '@/lib/memberStamp';
