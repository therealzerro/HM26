/** MKT-108 M5 — Results for a member, one day at a time, inside the member's window (Free 45 days, Pro the full record). */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m, INK, PAPER } from '@/components/member/MemberPage';
import { Cells, DayPager, LoadFailed, MemberNav, streamName, useMemberLoad } from '@/components/member/parts';
import { addDays, clampDate, fmtDay, getResults } from '@/lib/memberData';
import { ACCOUNT_EXTRA_COPY as A } from '@/constants/memberAccountCopy';
import { loadFollowed, onlyFollowed } from '@/lib/myStates';
import { STREAMS } from '@/site/streams';
import { TouchableOpacity } from 'react-native';

const shown = <T extends { jurisdiction: string }>(d: { rows: T[]; followed: string[] }, all: boolean): T[] => (all ? d.rows : onlyFollowed(d.rows, d.followed));

export default function MemberResults() {
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const [step, setStep] = useState(0);
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    // Results are open in full to every member (rulings item 19): the floor is the first result on record, not the member's window.
    const floor = a.results_from ?? a.history_from;
    const date = clampDate(addDays(clampDate(asked, floor, a.today_et), step), floor, a.today_et);
    const rows = await getResults(s, date, date);
    return { date, followed: await loadFollowed(s.user_id, STREAMS.map(x => x.code)), rows: [...rows].sort((x, y) => streamName(x.jurisdiction).localeCompare(streamName(y.jurisdiction))) };
  }, [asked, step]);
  const [all, setAll] = useState(false); // with states followed, Results opens on them; one tap shows every state
  return (
    <MemberPage title={C.resultsTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.resultsTitle}</Text>
      {state ? (
        <View>
          <Text style={[m.p, { fontWeight: '700' }]}>{fmtDay(state.data.date)}</Text>
          <DayPager date={state.data.date} from={state.access.results_from ?? state.access.history_from} today={state.access.today_et} onGo={d => setStep(x => x + d)} />
          {state.data.followed.length > 0 ? (
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              {([[false, A.resultsMine], [true, A.resultsAll]] as const).map(([v, label]) => (
                <TouchableOpacity key={label} accessibilityRole="radio" accessibilityState={{ checked: all === v }} onPress={() => setAll(v)}
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, borderWidth: 2, borderColor: INK, backgroundColor: all === v ? INK : 'transparent' }}>
                  <Text style={{ color: all === v ? PAPER : INK, fontSize: 16, fontWeight: '700' }}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          {shown(state.data, all).length === 0 ? <Text style={m.p}>{state.data.rows.length === 0 || all ? C.resultsNone : A.resultsMineNone}</Text> : (['midday', 'evening'] as const).map(part => {
            const rows = shown(state.data, all).filter(r => r.session === part);
            return rows.length === 0 ? null : (
              <View key={part}>
                <Text accessibilityRole="header" style={m.h2}>{C.part[part]}</Text>
                {rows.map((r, i) => (
                  <View key={i} style={[m.row, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }]}>
                    <Text style={{ color: INK, fontSize: 17, flex: 1 }}>{streamName(r.jurisdiction)}</Text>
                    <Cells digits={r.result_digits} />
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
