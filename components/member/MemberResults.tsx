/** MKT-108 M5 — Results for a member, one day at a time, inside the member's window (Free 45 days, Pro the full record). */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m, INK } from '@/components/member/MemberPage';
import { Cells, DayPager, LoadFailed, MemberNav, streamName, useMemberLoad } from '@/components/member/parts';
import { addDays, clampDate, fmtDay, getResults } from '@/lib/memberData';

export default function MemberResults() {
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const [step, setStep] = useState(0);
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    const date = clampDate(addDays(clampDate(asked, a.history_from, a.today_et), step), a.history_from, a.today_et);
    const rows = await getResults(s, date, date);
    return { date, rows: [...rows].sort((x, y) => streamName(x.jurisdiction).localeCompare(streamName(y.jurisdiction))) };
  }, [asked, step]);
  return (
    <MemberPage title={C.resultsTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.resultsTitle}</Text>
      {state ? (
        <View>
          <Text style={[m.p, { fontWeight: '700' }]}>{fmtDay(state.data.date)}</Text>
          <DayPager date={state.data.date} from={state.access.history_from} today={state.access.today_et} onGo={d => setStep(x => x + d)} />
          {state.data.rows.length === 0 ? <Text style={m.p}>{C.resultsNone}</Text> : (['midday', 'evening'] as const).map(part => {
            const rows = state.data.rows.filter(r => r.session === part);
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
          <Text style={m.small}>{state.access.pro ? C.windowPro : C.windowFree}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
