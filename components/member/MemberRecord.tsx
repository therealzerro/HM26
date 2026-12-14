/** MKT-108 M5 — Track record for a member. Free: 45 days. Pro: the full record. The server applies the window and the late-board rule. */
import React from 'react';
import { Text, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m } from '@/components/member/MemberPage';
import { LoadFailed, MatchLine, MemberNav, useMemberLoad } from '@/components/member/parts';
import { addDays, byDateDesc, fmtDay, getMatches, sortMatches, type MatchRow } from '@/lib/memberData';

export default function MemberRecord() {
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    // A single answer is capped at 1,000 rows by the API, so ask a month at a time (about 130 matches a month today).
    const out: MatchRow[] = [];
    for (let to = a.today_et; to >= a.history_from; to = addDays(to, -31)) {
      const from = addDays(to, -30) < a.history_from ? a.history_from : addDays(to, -30);
      out.push(...await getMatches(s, from, to));
    }
    return byDateDesc(sortMatches(out), r => r.slate_date);
  }, []);
  return (
    <MemberPage title={C.recordTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.recordTitle}</Text>
      <Text style={m.p}>{C.recordSub}</Text>
      {state ? (
        <View>
          <Text style={[m.small, { marginTop: 0 }]}>{state.access.pro ? C.windowPro : C.windowFree}</Text>
          {state.data.length === 0 ? <Text style={[m.p, { marginTop: 16 }]}>{C.recordNone}</Text> : state.data.map(g => (
            <View key={g.date}>
              <Text accessibilityRole="header" style={m.h2}>{fmtDay(g.date)}</Text>
              {g.rows.map((x, i) => <MatchLine key={i} x={x} />)}
            </View>
          ))}
          <Text style={m.small}>{C.equal}</Text>
        </View>
      ) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
