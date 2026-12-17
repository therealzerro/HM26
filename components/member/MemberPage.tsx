/**
 * Shared shell of the signed-in member screens. Carries the classic app's DARK look
 * (operator ruling 2026-12-14: the web build looks and works as the app). Colours are the
 * app's own dark palette (lib/theme/palettes.ts darkColors). The names are kept from the
 * first build so every screen changes at once: INK = text, PAPER = page, NIGHT = raised
 * surface, GOLD and LINK = the app's gold and cyan. The app's light / dark switch is not
 * wired here yet (it lives on the app's Account screen; restore plan step 9).
 * The tab bar is app/(member)/_layout.tsx.
 */
import { darkColors as D } from '@/lib/theme/palettes';
import React, { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { ProWeekLine } from '@/components/member/ProWeek';

export const INK = D.text, PAPER = D.background, GOLD = D.gold, NIGHT = D.surface2, LINK = D.cyan;
/** Text that sits on gold or on a white chip. */
export const ON_LIGHT = D.background;

export function MemberPage({ title, children, bar }: { title: string; children: React.ReactNode; /** optional link at the right of the top bar */ bar?: React.ReactNode }) {
  // The app shell paints a 1024 px backdrop image behind every screen, which lets a phone scroll sideways.
  // Stop that on these pages (the shell itself is M5's to fix).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const el = document.documentElement; const was = el.style.overflowX;
    el.style.overflowX = 'hidden';
    return () => { el.style.overflowX = was; };
  }, []);
  // These pages exist on the web app only. A phone app that lands here goes home.
  if (Platform.OS !== 'web') return <Redirect href="/" />;
  return (
    <View style={m.root}>
      <Stack.Screen options={{ headerShown: false, title }} />
      <View style={[m.bar, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}><Text style={m.brand}>HitMaster ZK6</Text>{bar}</View>
      <ProWeekLine />
      <ScrollView contentContainerStyle={m.col}>{children}</ScrollView>
    </View>
  );
}

export const m = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  bar: { backgroundColor: D.bgElevated, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: D.border },
  brand: { color: D.text, fontSize: 18, fontWeight: '700' },
  col: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, paddingBottom: 48 },
  h1: { color: INK, fontSize: 28, lineHeight: 34, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  h2: { color: INK, fontSize: 20, lineHeight: 26, fontWeight: '700', marginTop: 28, marginBottom: 8 },
  p: { color: INK, fontSize: 18, lineHeight: 28, marginBottom: 12 },
  small: { color: D.textSecondary, opacity: 1, fontSize: 15, lineHeight: 22, marginTop: 12 },
  label: { color: INK, fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: D.borderMed, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontSize: 18, color: INK, backgroundColor: 'rgba(255,255,255,0.06)' },
  btn: { backgroundColor: GOLD, borderRadius: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  btnText: { color: ON_LIGHT, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  btnPlain: { backgroundColor: D.text, borderWidth: 0 },
  err: { color: '#ff8a80', fontSize: 16, lineHeight: 24, marginTop: 12, fontWeight: '700' },
  card: { borderWidth: 1, borderColor: D.borderMed, backgroundColor: D.card, borderRadius: 16, padding: 20, marginTop: 16 },
  linkRow: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: LINK, fontSize: 18, textDecorationLine: 'underline' },
  row: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: D.border },
});
