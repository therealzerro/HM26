/**
 * MKT-108 M5 — Budget Planner (Pro). Wording rule B5 (Ledger 2026-12-14):
 * equal split by default, every amount hand-editable, NO automatic weighting,
 * the two fixed lines always shown, and no payout, projection or return anywhere.
 * It reads only today's boards (the ones the server served this member).
 * Nothing typed here is sent anywhere or saved.
 */
import React, { useEffect, useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { BUDGET_COPY as B } from '@/constants/memberBudgetCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { MemberPage, m, INK, PAPER } from '@/components/member/MemberPage';
import { Cells, LoadFailed, MemberNav, useMemberLoad } from '@/components/member/parts';
import { boardState, getBoards, SCOPES, type Scope } from '@/lib/memberData';
import { equalSplit, fmtMoney, parseMoney, totals } from '@/lib/budgetPlan';

const toProPage = () => { if (typeof window !== 'undefined') window.location.replace(`${SEARCH_SITE_ORIGIN}/pro/`); else void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); };
const asText = (cents: number) => (cents / 100).toFixed(2);

export default function MemberBudget() {
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    if (!a.pro) { toProPage(); return null; }
    return { boards: await getBoards(s, a.today_et, a.today_et) };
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
    <MemberPage title={B.title}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{B.title}</Text>
      {state?.data ? (
        <View>
          <Text style={m.p}>{B.sub}</Text>
          <Text style={[m.p, { fontWeight: '700' }]}>{B.limitLine}</Text>
          {open.length === 0 ? <Text style={m.p}>{B.noBoards}</Text> : (
            <View>
              <Text style={m.label} nativeID="budget-limit">{B.limitLabel}</Text>
              <TextInput value={limit} onChangeText={x => setLimit(x.replace(/[^0-9.$,]/g, '').slice(0, 10))} accessibilityLabel={B.limitLabel} accessibilityLabelledBy="budget-limit" keyboardType="decimal-pad" inputMode="decimal" style={m.input} />
              {limit !== '' && limitCents === null ? <Text accessibilityRole="alert" style={m.err}>{B.limitBad}</Text> : null}
              {open.length > 1 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel={B.boardLabel} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                  {open.map(x => (
                    <TouchableOpacity key={x.sc} accessibilityRole="radio" accessibilityState={{ checked: current?.sc === x.sc }} onPress={() => setScope(x.sc)}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, borderWidth: 2, borderColor: INK, backgroundColor: current?.sc === x.sc ? INK : 'transparent' }}>
                      <Text style={{ color: current?.sc === x.sc ? PAPER : INK, fontSize: 16, fontWeight: '700' }}>{C.boardName[x.sc]}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
              <View style={m.card}>
                <Text accessibilityRole="header" style={[m.h2, { marginTop: 0 }]}>{C.board[current!.sc]}</Text>
                {picks.map((p, i) => (
                  <View key={p.posted_order + i} style={[m.row, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8 }]}>
                    <Cells digits={p.posted_order} />
                    <TextInput value={amounts[i] ?? ''} onChangeText={x => setAmounts(a => a.map((v, j) => (j === i ? x.replace(/[^0-9.]/g, '').slice(0, 9) : v)))}
                      accessibilityLabel={B.amountLabel.replace('{number}', p.posted_order)} keyboardType="decimal-pad" inputMode="decimal" style={[m.input, { width: 120, textAlign: 'right' }]} />
                  </View>
                ))}
                <Text style={[m.p, { marginTop: 14, marginBottom: 4, fontWeight: '700' }]}>{B.planned.replace('{planned}', fmtMoney(t.planned)).replace('{limit}', fmtMoney(limitCents ?? 0))}</Text>
                {t.over > 0 ? <Text accessibilityRole="alert" style={[m.err, { marginTop: 0 }]}>{B.over.replace('{over}', fmtMoney(t.over))}</Text>
                  : t.left > 0 ? <Text style={[m.p, { marginBottom: 0 }]}>{B.left.replace('{left}', fmtMoney(t.left))}</Text> : null}
                <TouchableOpacity accessibilityRole="button" onPress={() => setAmounts(equalSplit(limitCents ?? 0, n).map(asText))} style={[m.btn, m.btnPlain]}>
                  <Text style={m.btnText}>{B.splitButton}</Text>
                </TouchableOpacity>
                <Text style={m.small}>{B.equalNote}</Text>
              </View>
            </View>
          )}
          <Text style={[m.p, { marginTop: 16 }]}>{B.helpLine}</Text>
          <Text style={m.small}>{C.foot}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
