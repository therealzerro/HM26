/**
 * ORDER PRO-WEEK-1 (Ledger 2026-12-16 10:18 PM ET): what a member sees of the Pro week.
 *  - ProWeekLine   the small header line while it runs: "Pro week: ends {weekday}, {Mon d}." Never a countdown timer.
 *  - ProWeekLastDay  Home, the day before the end date: one card, the live price, the existing Facebook Pro link.
 *  - ProWeekEnded  the Pro sheet, after it ended: one line.
 * Each reads the last member_access answer (lib/proWeek.ts); none makes a call or runs a timer.
 */
import React, { useSyncExternalStore } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { annualLine, PRO_SITE_CHECKOUT_URL, SOCIAL_PRO_URL } from '@/constants/proOffer';
import { PAY_COPY, cryptoUrl } from '@/constants/payCopy';
import { PRO_WEEK_COPY as W } from '@/constants/proWeekCopy';
import { getProWeek, isProWeekFirstDay, isProWeekLastDay, proWeekEndedLine, proWeekHeader, subscribeProWeek } from '@/lib/proWeek';
import { PRO7_APP } from '@/constants/pro7Copy';
import { PRO_WEEK_TIMELINE } from '@/constants/plainLines';
import { countEvent } from '@/lib/memberCount';
import { PlainLines } from '@/components/member/PlainLines';

export const useProWeek = () => useSyncExternalStore(subscribeProWeek, getProWeek, getProWeek);

export function ProWeekLine({ inset = 16, onKeep }: { inset?: number; /** PRO7-1, Home only: the Pro sheet, with the Facebook subscribe button */ onKeep?: () => void }) {
  const { colors } = useTheme();
  const w = useProWeek(), line = proWeekHeader(w);
  if (!line) return null;
  if (w?.offer === 'pro7' && onKeep) return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: inset, backgroundColor: colors.surface2, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={{ color: colors.gold, fontSize: 15, lineHeight: 20, fontWeight: '700' }}>{line}{'  ·  '}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onKeep} style={{ minHeight: 44, justifyContent: 'center', paddingRight: 12 }}>
        <Text style={{ color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: '700', textDecorationLine: 'underline' }}>{PRO7_APP.keep}</Text>
      </TouchableOpacity>
    </View>
  );
  return (
    <View accessibilityRole="text" style={{ paddingHorizontal: inset, paddingVertical: 6, backgroundColor: colors.surface2, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={{ color: colors.gold, fontSize: 14, lineHeight: 20, fontWeight: '700' }}>{line}</Text>
    </View>
  );
}

export function ProWeekLastDay({ todayEt, inset = 16 }: { todayEt: string; inset?: number }) {
  const { colors, scheme } = useTheme();
  const w = useProWeek();
  if (!isProWeekLastDay(w, todayEt)) return null;
  const ink = scheme === 'light' ? '#FFFFFF' : colors.background;
  const crypto = cryptoUrl(PRO_SITE_CHECKOUT_URL);
  return (
    <View style={{ marginHorizontal: inset, marginTop: 12, padding: 16, borderRadius: 16, borderWidth: 1.5, borderColor: colors.gold, backgroundColor: colors.card }}>
      <Text style={{ color: colors.text, fontSize: 17, lineHeight: 25, fontWeight: '700' }}>{W.daySix}</Text>
      <TouchableOpacity accessibilityRole="link" onPress={() => { void countEvent('door_facebook.home'); void Linking.openURL(SOCIAL_PRO_URL); }}
        style={{ marginTop: 12, minHeight: 48, borderRadius: 12, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
        <Text style={{ color: ink, fontSize: 17, fontWeight: '700' }}>{W.daySixButton}</Text>
      </TouchableOpacity>
      {/* PAY-2: the line under the main button; the crypto text link only while payments are live. */}
      <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 8, textAlign: 'center' }}>{PAY_COPY.cardLine}</Text>
      {crypto ? (
        <TouchableOpacity accessibilityRole="link" onPress={() => { void countEvent('door_site.home'); void Linking.openURL(crypto); }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.gold, fontSize: 15, textDecorationLine: 'underline' }}>{PAY_COPY.crypto}</Text>
        </TouchableOpacity>
      ) : null}
      {crypto ? <Text style={{ color: colors.textSecondary, fontSize: 14, textAlign: 'center' }}>{annualLine(crypto)}</Text> : null}
      <PlainLines />
    </View>
  );
}

/**
 * Ledger 12/16 11:02 PM A5: the Pro week in the report's words. `todayEt` given (Home): only on the week's first day.
 * Without it (My account): every day the week runs. Plain text; no timer.
 */
export function ProWeekTimeline({ todayEt, inset = 16 }: { todayEt?: string; inset?: number }) {
  const { colors } = useTheme();
  const w = useProWeek();
  if (!w?.until || (todayEt !== undefined && !isProWeekFirstDay(w, todayEt))) return null;
  return (
    <View accessibilityLabel={PRO_WEEK_TIMELINE.join(' ')} style={{ marginHorizontal: inset, marginTop: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.card, gap: 4 }}>
      {PRO_WEEK_TIMELINE.map((l, i) => <Text key={l} style={{ color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: i === 0 ? '700' : '400' }}>{l}</Text>)}
    </View>
  );
}

export function ProWeekEnded() {
  const { colors } = useTheme();
  const line = proWeekEndedLine(useProWeek());
  return line ? <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23, marginBottom: 10 }}>{line}</Text> : null;
}
