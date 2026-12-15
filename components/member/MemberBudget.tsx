/**
 * MKT-108 M5 restore step 9 — Budget Planner (Pro) in the look of the app's planner card
 * (the planner card on the app's Slates screen): the gold-edged card, its label row, the $ field, the pills,
 * one row per number, the total line under a rule.
 *
 * What it DOES is unchanged and is rule B5 (Ledger 2026-12-14), not the app's planner:
 * the same amount for each number to start, every amount hand-editable, the two fixed lines
 * always shown, and money amounts the member typed and nothing else. The app's planner is built
 * on typed-in entry and prize figures (held for a ruling), so the rows and figures that come
 * from them, and its draw and state multipliers, are not here.
 * It reads only today's boards (the ones the server served this member).
 * Nothing typed here is sent anywhere or saved.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left';
import { theme } from '@/constants/theme';
import { useTheme, type ColorTokens } from '@/lib/theme';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { BUDGET_COPY as B } from '@/constants/memberBudgetCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { LoadFailed, useMemberLoad } from '@/components/member/parts';
import { boardState, getBoards, SCOPES, type Scope } from '@/lib/memberData';
import { equalSplit, fmtMoney, parseMoney, totals } from '@/lib/budgetPlan';

const L = C.step9;
const toProPage = () => { if (typeof window !== 'undefined') window.location.replace(`${SEARCH_SITE_ORIGIN}/pro/`); else void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); };
const back = () => { if (router.canGoBack()) router.back(); else router.replace('/home' as never); };
const asText = (cents: number) => (cents / 100).toFixed(2);

export default function MemberBudget() {
  const { colors } = useTheme();
  const s = useMemo(() => makeS(colors), [colors]);
  const { state, failed, reload } = useMemberLoad(async (ses, a) => {
    if (!a.pro) { toProPage(); return null; }
    return { boards: await getBoards(ses, a.today_et, a.today_et) };
  }, []);
  const open = state?.data ? SCOPES.map(sc => ({ sc, st: boardState(sc, state.access.today_et, state.data!.boards, true, state.at) })).filter(x => x.st.kind === 'open') : [];
  const [scope, setScope] = useState<Scope | null>(null);
  const [limit, setLimit] = useState('');
  const [amounts, setAmounts] = useState<string[]>([]);
  const current = open.find(x => x.sc === scope) ?? open[0];
  const picks = current && current.st.kind === 'open' ? current.st.picks : [];
  const n = picks.length;
  const limitCents = parseMoney(limit);

  // Equal split whenever the limit or the board changes. Hand edits stay until then.
  useEffect(() => { setAmounts(equalSplit(limitCents ?? 0, n).map(asText)); }, [limitCents, n, current?.sc]);

  const lines = amounts.map(a => parseMoney(a) ?? 0);
  const t = totals(limitCents ?? 0, lines);
  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={back} style={s.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={s.title}>{B.title}</Text>
      </View>
      {state?.data ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={s.sub}>{B.sub}</Text>
          <View style={s.card}>
            <View style={s.headerRow}><Text style={s.label}>{L.budgetLabel}</Text></View>
            <Text style={s.fixed}>{B.limitLine}</Text>
            {open.length === 0 ? <Text style={s.emptyMsg}>{B.noBoards}</Text> : (
              <>
                <View style={s.budgetRow}>
                  <Text style={s.controlLabel} nativeID="budget-limit">{B.limitLabel.toUpperCase()}</Text>
                  <View style={s.inputWrap}>
                    <Text style={s.dollar}>$</Text>
                    <TextInput value={limit} onChangeText={x => setLimit(x.replace(/[^0-9.$,]/g, '').slice(0, 10))} accessibilityLabel={B.limitLabel} accessibilityLabelledBy="budget-limit"
                      keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" placeholderTextColor={colors.textTertiary} style={s.input} />
                  </View>
                </View>
                {limit !== '' && limitCents === null ? <Text accessibilityRole="alert" style={s.bad}>{B.limitBad}</Text> : null}
                {open.length > 1 ? (
                  <View accessibilityRole="radiogroup" accessibilityLabel={B.boardLabel} style={s.controlRow}>
                    <Text style={s.controlLabel}>{L.budgetBoard}</Text>
                    {open.map(x => {
                      const on = current?.sc === x.sc;
                      return (
                        <TouchableOpacity key={x.sc} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setScope(x.sc)}
                          style={[s.pill, on && { backgroundColor: colors.gold + '20', borderColor: colors.gold + '88' }]}>
                          <Text style={[s.pillText, on && { color: colors.gold, fontWeight: '900' }]}>{C.boardName[x.sc]}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}
                {picks.map((p, i) => (
                  <View key={p.posted_order + i} style={s.planRow}>
                    <Text style={s.place}>{C.posted[i] ?? ''}</Text>
                    <Text style={s.combo}>{p.posted_order}</Text>
                    <View style={{ flex: 1 }} />
                    <View style={[s.inputWrap, { minWidth: 96 }]}>
                      <Text style={s.dollar}>$</Text>
                      <TextInput value={amounts[i] ?? ''} onChangeText={x => setAmounts(a => a.map((v, j) => (j === i ? x.replace(/[^0-9.]/g, '').slice(0, 9) : v)))}
                        accessibilityLabel={B.amountLabel.replace('{number}', p.posted_order)} keyboardType="decimal-pad" inputMode="decimal" style={[s.input, { textAlign: 'right', flex: 1 }]} />
                    </View>
                  </View>
                ))}
                <View style={s.footer}>
                  <Text style={s.footerLabel}>{B.planned.replace('{planned}', fmtMoney(t.planned)).replace('{limit}', fmtMoney(limitCents ?? 0))}
                    {t.over === 0 && t.left > 0 ? <Text style={s.footerLeft}>{'  ·  '}{B.left.replace('{left}', fmtMoney(t.left))}</Text> : null}
                  </Text>
                  {t.over > 0 ? <Text accessibilityRole="alert" style={s.bad}>{B.over.replace('{over}', fmtMoney(t.over))}</Text> : null}
                  <TouchableOpacity accessibilityRole="button" onPress={() => setAmounts(equalSplit(limitCents ?? 0, n).map(asText))} style={s.splitBtn}>
                    <Text style={s.splitText}>{B.splitButton}</Text>
                  </TouchableOpacity>
                  <Text style={s.footerNote}>{B.equalNote}</Text>
                </View>
              </>
            )}
          </View>
          <Text style={s.help}>{B.helpLine}</Text>
          <Text style={s.foot}>{C.foot}</Text>
        </ScrollView>
      ) : failed ? <View style={{ padding: 20 }}><LoadFailed retry={() => { void reload(); }} /></View> : null}
    </SafeAreaView>
  );
}

const makeS = (colors: ColorTokens) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { padding: 4 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.bold },
  sub: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginHorizontal: 16, marginTop: 14 },
  card: { marginHorizontal: 16, marginTop: 12, marginBottom: 16, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.gold + '55', gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  label: { fontSize: 11, fontWeight: '900', color: colors.gold, letterSpacing: 1.5, fontFamily: theme.typography.fontFamily.monoBold },
  fixed: { fontSize: 12, color: colors.text, lineHeight: 18, fontWeight: '600' },
  budgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 2 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: 8, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, minHeight: 44, minWidth: 110 },
  dollar: { fontSize: 14, color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold },
  input: { fontSize: 16, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, padding: 0, marginLeft: 4, minWidth: 0, width: 80 },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  controlLabel: { fontSize: 9, fontWeight: '900', color: colors.textTertiary, letterSpacing: 1.4, fontFamily: theme.typography.fontFamily.monoBold, minWidth: 50, flex: 1 },
  pill: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 99, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border },
  pillText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 0.3 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border + '55' },
  place: { fontSize: 10, fontWeight: '900', color: colors.textTertiary, fontFamily: theme.typography.fontFamily.monoBold, minWidth: 26 },
  combo: { fontSize: 16, fontWeight: '900', color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, letterSpacing: 1.5, minWidth: 44 },
  footer: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border + '77', gap: 6 },
  footerLabel: { fontSize: 12, color: colors.text, fontFamily: theme.typography.fontFamily.monoBold, lineHeight: 17, fontWeight: '900' },
  footerLeft: { color: colors.textTertiary, fontWeight: '400' },
  footerNote: { fontSize: 10, color: colors.textTertiary, lineHeight: 14 },
  splitBtn: { alignSelf: 'flex-start', borderWidth: 1.5, borderColor: colors.gold, borderRadius: theme.borderRadius.chip, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  splitText: { fontSize: 12, color: colors.gold, fontWeight: '700' },
  bad: { fontSize: 12, color: colors.error, fontWeight: '700' },
  emptyMsg: { fontSize: 12, color: colors.textTertiary, paddingVertical: 4 },
  help: { fontSize: 12, color: colors.textSecondary, lineHeight: 18, marginHorizontal: 16 },
  foot: { fontSize: 10, color: colors.textTertiary, lineHeight: 15, marginHorizontal: 16, marginTop: 10 },
});
