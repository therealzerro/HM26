/**
 * The light shell of the two signed-OUT pages (sign-in, the link's return page). Web-only pages,
 * not app screens, so they keep the light look of the public site. Signed-in screens use
 * MemberPage.tsx, which carries the app's dark look.
 */
import React, { useEffect } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { Helmet } from '@/components/member/Brand';
import { WELCOME_BACK, WELCOME_URL } from '@/constants/searchSite';

/** LAUNCH-1 3d: the wordmark and one plain link go back to the site's welcome. */
const toWelcome = () => { void Linking.openURL(WELCOME_URL); };

/** P3 3.7 (Ledger 2026-12-15 4:26 PM): the signed-out pages are night pages. INK = text, PAPER = the page. */
export const INK = '#F4F2FF', PAPER = '#0A0A14', GOLD = '#FBBF24', NIGHT = '#141228', LINK = '#B9A6FF';
const DARK = '#15132E';

export function MemberPage({ title, children, bar, intro }: { title: string; children: React.ReactNode; /** optional link at the right of the top bar */ bar?: React.ReactNode; /** drawn above the page's own content */ intro?: React.ReactNode }) {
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
      <View style={[m.bar, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <TouchableOpacity accessibilityRole="link" accessibilityLabel={`HitMaster ZK6. ${WELCOME_BACK}`} onPress={toWelcome} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}><Helmet size={36} /><Text style={m.brand}>HitMaster ZK6</Text></TouchableOpacity>{bar}
      </View>
      <ScrollView contentContainerStyle={m.col}>{intro}{children}
        <TouchableOpacity accessibilityRole="link" onPress={toWelcome} style={[m.linkRow, { marginTop: 24 }]}><Text style={m.link}>{WELCOME_BACK}</Text></TouchableOpacity>
      </ScrollView>
    </View>
  );
}

export const m = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  bar: { backgroundColor: NIGHT, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  brand: { color: INK, fontSize: 18, fontWeight: '700' },
  col: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, paddingBottom: 48 },
  h1: { color: INK, fontSize: 28, lineHeight: 34, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  h2: { color: INK, fontSize: 20, lineHeight: 26, fontWeight: '700', marginTop: 28, marginBottom: 8 },
  p: { color: INK, fontSize: 18, lineHeight: 28, marginBottom: 12 },
  small: { color: '#C9C5E6', fontSize: 15, lineHeight: 22, marginTop: 12 },
  label: { color: INK, fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)', borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontSize: 18, color: DARK, backgroundColor: '#fff' },
  btn: { backgroundColor: GOLD, borderRadius: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 },
  btnText: { color: DARK, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  btnPlain: { backgroundColor: '#F4F2FF', borderWidth: 0 },
  err: { color: '#FF9A8F', fontSize: 16, lineHeight: 24, marginTop: 12, fontWeight: '700' },
  card: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: NIGHT, borderRadius: 16, padding: 20, marginTop: 16 },
  linkRow: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: LINK, fontSize: 18, textDecorationLine: 'underline' },
  row: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
});
