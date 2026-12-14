/**
 * The light shell of the two signed-OUT pages (sign-in, the link's return page). Web-only pages,
 * not app screens, so they keep the light look of the public site. Signed-in screens use
 * MemberPage.tsx, which carries the app's dark look.
 */
import React, { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';

export const INK = '#15132E', PAPER = '#F7F6FC', GOLD = '#FBBF24', NIGHT = '#1E1B4B', LINK = '#6D28D9';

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
      <ScrollView contentContainerStyle={m.col}>{children}</ScrollView>
    </View>
  );
}

export const m = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  bar: { backgroundColor: NIGHT, paddingHorizontal: 16, paddingVertical: 14 },
  brand: { color: PAPER, fontSize: 18, fontWeight: '700' },
  col: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, paddingBottom: 48 },
  h1: { color: INK, fontSize: 28, lineHeight: 34, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  h2: { color: INK, fontSize: 20, lineHeight: 26, fontWeight: '700', marginTop: 28, marginBottom: 8 },
  p: { color: INK, fontSize: 18, lineHeight: 28, marginBottom: 12 },
  small: { color: INK, opacity: 0.8, fontSize: 15, lineHeight: 22, marginTop: 12 },
  label: { color: INK, fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 2, borderColor: INK, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontSize: 18, color: INK, backgroundColor: '#fff' },
  btn: { backgroundColor: GOLD, borderRadius: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  btnText: { color: INK, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  btnPlain: { backgroundColor: PAPER, borderWidth: 2, borderColor: INK },
  err: { color: '#B00020', fontSize: 16, lineHeight: 24, marginTop: 12, fontWeight: '700' },
  card: { borderWidth: 2, borderColor: INK, borderRadius: 16, padding: 20, marginTop: 16 },
  linkRow: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: LINK, fontSize: 18, textDecorationLine: 'underline' },
  row: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(21,19,46,.1)' },
});
