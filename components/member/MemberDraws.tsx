/**
 * "See every draw of N", inside the app (Ledger ruling 2026-12-15 5:48 PM, P2 flag 4): no member control opens the
 * site in a new tab. The list is the last 30 days of draws of this number, in any order, read through the member
 * results function the app already uses (a week at a time: one answer holds at most 1,000 rows). Under it, for Free,
 * one covered row: "Full history since April 9, 2026". Pro goes on to Pattern Explorer, which holds the full record.
 * Counts show what was drawn. They do not show what will be drawn (STAT-01).
 */
import { BoltLoader } from '@/components/member/Brand';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { appPath } from '@/lib/memberSource';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { LoadFailed, go, streamName, useMemberLoad } from '@/components/member/parts';
import { CoveredRow, PRO_COPY } from '@/components/member/ProCovered';
import { addDays, fmtShort, getResults, threeDigits, type ResultRow } from '@/lib/memberData';

const D = C.draws;
const setOf = (d: string) => d.split('').sort().join('');

export default function MemberDraws() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const { n } = useLocalSearchParams<{ n?: string }>();
  const digits = threeDigits(typeof n === 'string' ? n : '');

  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    if (!digits) return { rows: [] as ResultRow[] };
    const first = addDays(a.today_et, -29);
    const weeks: [string, string][] = [];
    for (let to = a.today_et; to >= first; to = addDays(to, -7)) weeks.push([addDays(to, -6) < first ? first : addDays(to, -6), to]);
    const all = (await Promise.all(weeks.map(([from, to]) => getResults(ses, from, to)))).flat();
    const key = setOf(digits);
    return { rows: all.filter(r => setOf(r.result_digits) === key).sort((x, y) => y.date_et.localeCompare(x.date_et) || x.jurisdiction.localeCompare(y.jurisdiction) || y.session.localeCompare(x.session)) };
  }, [digits]);

  const back = () => { if (router.canGoBack()) router.back(); else router.replace(appPath('/home') as never); };
  const rows = state?.data.rows ?? [];
  const shown = digits ? digits.split('').join('-') : '';

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={back} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.title}>{digits ? D.title.replace('{number}', shown) : D.noNumber}</Text>
          <Text style={s.subtitle}>{D.sub}</Text>
        </View>
      </View>
      {failed ? <LoadFailed retry={() => { void reload(); }} /> : !state ? (
        <View style={{ padding: 32, alignItems: 'center' }}><BoltLoader /></View>
      ) : (
        <ScrollView contentContainerStyle={s.scroll}>
          {digits ? <Text style={s.count}>{rows.length === 0 ? D.none : rows.length === 1 ? D.one : D.many.replace('{n}', String(rows.length))}</Text> : null}
          {rows.length > 0 ? (
            <View style={s.card}>
              {rows.map((r, i) => (
                <View key={`${r.date_et}-${r.jurisdiction}-${r.session}-${i}`} style={[s.row, i < rows.length - 1 && s.hair]}>
                  <Text style={s.date}>{fmtShort(r.date_et)}</Text>
                  <Text style={s.where}>{streamName(r.jurisdiction)} · {C.session[r.session]}</Text>
                  <Text style={s.digits}>{r.result_digits}</Text>
                  <Text style={[s.kind, r.result_digits === digits && { color: colors.gold }]}>{r.result_digits === digits ? C.straight : C.box}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {digits && state.access.pro
            ? <TouchableOpacity accessibilityRole="link" onPress={go(`/patterns?n=${digits}`)} style={s.link}><Text style={s.linkText}>{C.detailPattern}</Text></TouchableOpacity>
            : digits ? <CoveredRow origin="check" line={PRO_COPY.where.check} /> : null}
          <Text style={s.note}>{C.pastNote}</Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  subtitle: { fontSize: 11, color: colors.textTertiary, marginTop: 2, fontFamily: theme.typography.fontFamily.mono },
  scroll: { padding: 16, gap: 12, paddingBottom: 110, width: '100%', maxWidth: 720, alignSelf: 'center' },
  count: { fontSize: 15, fontWeight: '700', color: colors.text },
  card: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14 },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  hair: { borderBottomWidth: 1, borderBottomColor: colors.border },
  date: { width: 84, fontSize: 13, color: colors.textSecondary },
  where: { flex: 1, fontSize: 13, color: colors.text },
  digits: { fontSize: 16, fontWeight: '900', letterSpacing: 1, color: colors.text, fontFamily: theme.typography.fontFamily.monoBold },
  kind: { width: 72, textAlign: 'right', fontSize: 11, color: colors.textSecondary },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  note: { fontSize: 12, lineHeight: 18, color: colors.textTertiary },
});
