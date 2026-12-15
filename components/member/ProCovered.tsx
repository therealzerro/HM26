/**
 * M5-REVIEW (Ledger ruling 2026-12-15 3:59 PM): no screen sends a Free member out of the app.
 * A Pro-only screen shows its covered state INSIDE the app: the screen's real layout with blank blocks
 * in place of values (never a blurred or real value), one line on what the screen does, then the Pro block:
 * the price from the price file, "I subscribed on Facebook" (the claim), "Go Pro on Facebook", and
 * "Go Pro on the site" only when that door exists.
 * Nothing here unlocks anything: the server decides what each call returns.
 */
import React, { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { PRO_PRICE_DISPLAY, SOCIAL_PRO_URL } from '@/constants/proOffer';
import { MEMBER_COPY as M } from '@/constants/memberCopy';
import { claimFacebook, getSession } from '@/lib/memberAuth';

/** Empty = the door does not exist yet, and the button is not drawn. Set when site checkout opens (payments are off). */
export const PRO_SITE_CHECKOUT_URL: string = '';

export const COVER_COPY = {
  tag: 'Pro',
  patterns: 'Pattern Explorer shows how often any three digits were drawn, by state and by order.',
  budget: 'Budget Planner splits a limit you set across the numbers on a board.',
  price: `Pro is ${PRO_PRICE_DISPLAY}.`,
  facebook: 'Go Pro on Facebook',
  site: 'Go Pro on the site',
  covered: 'Covered. Pro opens this.',
} as const;

const open = (url: string) => () => { void Linking.openURL(url); };

/** The Pro block: used under a covered screen and beside any Pro-only control. */
export function ProBlock() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<'sent' | 'failed' | null>(null);
  const claim = async () => {
    if (busy) return;
    setBusy(true); setSaid(null);
    try { const ses = await getSession(); if (!ses) throw new Error('no session'); await claimFacebook(ses); setSaid('sent'); } catch { setSaid('failed'); } finally { setBusy(false); }
  };
  return (
    <View style={s.block}>
      <Text style={s.tag}>{COVER_COPY.tag}</Text>
      <Text style={s.price}>{COVER_COPY.price}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void claim(); }} style={[s.btn, s.btnMain, busy && { opacity: 0.5 }]}>
        <Text style={[s.btnText, { color: '#FFFFFF' }]}>{M.claimButton}</Text>
      </TouchableOpacity>
      {said === 'sent' ? <Text accessibilityRole="alert" style={s.note}>{M.claimAfter}</Text> : null}
      {said === 'failed' ? <Text accessibilityRole="alert" style={[s.note, { color: colors.error }]}>{M.unruled.claimFailed}</Text> : null}
      <TouchableOpacity accessibilityRole="link" onPress={open(SOCIAL_PRO_URL)} style={[s.btn, s.btnGhost]}>
        <Text style={[s.btnText, { color: colors.text }]}>{COVER_COPY.facebook}</Text>
      </TouchableOpacity>
      {PRO_SITE_CHECKOUT_URL ? (
        <TouchableOpacity accessibilityRole="link" onPress={open(PRO_SITE_CHECKOUT_URL)} style={[s.btn, s.btnGhost]}>
          <Text style={[s.btnText, { color: colors.text }]}>{COVER_COPY.site}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** A covered screen body: `rows` label + blank-block lines in the screen's own card, the one line, then the Pro block. */
export function ProCovered({ what, labels }: { what: string; labels: readonly string[] }) {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  return (
    <View style={{ padding: 16, gap: 14 }}>
      <Text style={s.what}>{what}</Text>
      <View style={s.card} accessibilityRole="image" accessibilityLabel={COVER_COPY.covered}>
        {labels.map((l, i) => (
          <View key={l} style={[s.row, i < labels.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <Text style={s.rowLabel}>{l}</Text>
            <View style={s.blanks}>{[0, 1, 2].map(k => <View key={k} style={s.blank} />)}</View>
          </View>
        ))}
      </View>
      <ProBlock />
    </View>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  what: { fontSize: 15, lineHeight: 22, color: colors.text },
  card: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
  blanks: { flexDirection: 'row', gap: 6 },
  blank: { width: 22, height: 26, borderRadius: 5, backgroundColor: colors.border },
  block: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.premium, backgroundColor: colors.surface, padding: 16, gap: 10 },
  tag: { fontSize: 12, fontWeight: '900', letterSpacing: 1.5, color: colors.premium, textTransform: 'uppercase' },
  price: { fontSize: 16, fontWeight: '800', color: colors.text },
  btn: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnMain: { backgroundColor: colors.primary },
  btnGhost: { borderWidth: 1.5, borderColor: colors.border },
  btnText: { fontSize: 15, fontWeight: '800' },
  note: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
