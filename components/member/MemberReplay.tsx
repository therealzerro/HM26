/** MKT-108 M5 — Boards for a member (today, then earlier days), one day at a time, under the same Free and Pro rules as today's boards. */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m } from '@/components/member/MemberPage';
import { Board, DayPager, LoadFailed, MatchLine, MemberNav, useMemberLoad } from '@/components/member/parts';
import { addDays, clampDate, fmtDay, getBoards, getMatches, sortMatches, SCOPES } from '@/lib/memberData';

export default function MemberReplay() {
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const [step, setStep] = useState(0);
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    const start = clampDate(asked, a.history_from, a.today_et); // opens on today
    const date = clampDate(addDays(start, step), a.history_from, a.today_et);
    const [boards, matches] = await Promise.all([getBoards(s, date, date), getMatches(s, date, date)]);
    return { date, boards, matches: sortMatches(matches) };
  }, [asked, step]);
  return (
    <MemberPage title={C.replayTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.replayTitle}</Text>
      {state ? (
        <View>
          <Text style={[m.p, { fontWeight: '700' }]}>{fmtDay(state.data.date)}</Text>
          <DayPager date={state.data.date} from={state.access.history_from} today={state.access.today_et} onGo={d => setStep(x => x + d)} />
          {SCOPES.map(sc => <Board key={sc} scope={sc} date={state.data.date} boards={state.data.boards} pro={state.access.pro} now={state.at} />)}
          <Text accessibilityRole="header" style={m.h2}>{C.replayMatches}</Text>
          {state.data.matches.length === 0 ? <Text style={m.p}>{state.data.date >= state.access.today_et ? C.replayNotGraded : C.replayNoMatch}</Text> : state.data.matches.map((x, i) => <MatchLine key={i} x={x} />)}
          <Text style={m.small}>{state.access.pro ? C.windowPro : C.windowFree}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
