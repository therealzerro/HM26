/**
 * MKT-108 M5 — one board number's detail page (the member "number detail").
 * Opened from a number on a board. It shows ONLY a number on a board the server
 * served this member: its posted place, the ZK6 score and the four readings
 * stored with that board, that day's matches by the record's rule, and three
 * plain actions. Wording rules B1–B4: no score word, no verdict, no "best order",
 * no pay figure, no pair commentary. The classic INTEL / PAIRS / ACTION tabs are
 * not carried over.
 */
import React, { useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { MemberPage, m, INK } from '@/components/member/MemberPage';
import { Cells, LoadFailed, MemberNav, go, streamName, useMemberLoad } from '@/components/member/parts';
import { getSession } from '@/lib/memberAuth';
import { boardState, fmtDay, getBoards, getMatches, parseNumberAsk, readingPct, sortMatches, zk6Score } from '@/lib/memberData';
import { addNumbers, loadList, saveList } from '@/lib/myNumbers';

const READINGS = [['box', 'signal_box'], ['pburst', 'signal_pburst'], ['co', 'signal_co'], ['dgc', 'signal_burst']] as const;

export default function MemberNumber() {
  const q = useLocalSearchParams<{ date?: string; board?: string; n?: string }>();
  const ask = parseNumberAsk(q);
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    if (!ask || ask.date > a.today_et || ask.date < a.history_from) return { pick: null, matches: [], graded: false };
    const boards = await getBoards(s, ask.date, ask.date);
    const st = boardState(ask.scope, ask.date, boards, a.pro, Date.now());
    const pick = st.kind === 'open' ? st.picks.find(p => p.rank === ask.rank) ?? null : null;
    if (!pick) return { pick: null, matches: [], graded: false };
    const matches = sortMatches(await getMatches(s, ask.date, ask.date)).filter(x => x.scope === ask.scope && x.rank === ask.rank);
    return { pick, matches, graded: ask.date < a.today_et || matches.length > 0 };
  }, [q.date, q.board, q.n]);
  const [msg, setMsg] = useState<string | null>(null);

  const add = async (digits: string, today: string) => {
    const s = await getSession(); if (!s) return;
    const r = addNumbers(await loadList(s.user_id), [digits], today);
    try { if (r.added > 0) await saveList(s.user_id, r.list); setMsg(r.added > 0 ? C.detailAdded : C.detailHave); } catch { setMsg(C.saveFailed); }
  };

  const p = state?.data.pick;
  return (
    <MemberPage title={p ? p.posted_order : C.replayTitle}>
      <MemberNav />
      {state ? (p && ask ? (
        <View>
          <View accessibilityRole="header" accessibilityLabel={p.posted_order.split('').join(' ')} style={{ marginTop: 8 }}><Cells digits={p.posted_order} /></View>
          <Text style={[m.p, { marginTop: 12 }]}>{C.detailPlace.replace('{place}', C.posted[p.rank - 1] ?? String(p.rank)).replace('{board}', C.board[p.scope]).replace('{date}', fmtDay(p.slate_date))}</Text>

          {zk6Score(p) != null ? (
            <View style={m.card}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                <Text style={{ color: INK, fontSize: 18, fontWeight: '700' }}>{C.scoreLabel}</Text>
                <Text style={{ color: INK, fontSize: 34, fontWeight: '800' }}>{zk6Score(p)}</Text>
              </View>
              <Text style={m.small}>{C.scoreNote}</Text>
              {READINGS.some(([, f]) => p[f] != null) ? <Text accessibilityRole="header" style={m.h2}>{C.detailReadings}</Text> : null}
              {READINGS.map(([k, f]) => (p[f] == null ? null : (
                <View key={k} style={m.row}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: INK, fontSize: 17 }}>{C.readings[k]}</Text>
                    <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{readingPct(p[f]!)}</Text>
                  </View>
                  <Text style={[m.small, { marginTop: 2 }]}>{C.readingLines[k]}</Text>
                </View>
              )))}
            </View>
          ) : null}

          <Text accessibilityRole="header" style={m.h2}>{C.detailMatches}</Text>
          {state.data.matches.length > 0 ? state.data.matches.map((x, i) => (
            <Text key={i} style={[m.p, { marginBottom: 6 }]}>
              {C.detailMatchLine.replace('{State}', streamName(x.jurisdiction)).replace('{Part}', C.partLabel[x.session]).replace('{digits}', x.result_digits).replace('{how}', C.how[x.match_type])}
            </Text>
          )) : <Text style={m.p}>{state.data.graded ? C.detailNoMatch : C.detailNotGraded}</Text>}

          <TouchableOpacity accessibilityRole="button" onPress={() => { void add(p.posted_order, state.access.today_et); }} style={m.btn}><Text style={m.btnText}>{C.detailAdd}</Text></TouchableOpacity>
          {msg ? <Text accessibilityRole="alert" style={[m.p, { marginTop: 12, marginBottom: 0, fontWeight: '700' }]}>{msg}</Text> : null}
          <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/number/${p.posted_order}/`); }} style={m.linkRow}>
            <Text style={m.link}>{C.detailSite.replace('{number}', p.posted_order.split('').join('-'))}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="link" onPress={state.access.pro ? go('/patterns') : () => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); }} style={m.linkRow}>
            <Text style={m.link}>{C.detailPattern}{state.access.pro ? '' : ` (${C.proTag})`}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="link" onPress={go(`/replay?date=${ask.date}`)} style={m.linkRow}><Text style={m.link}>{C.detailBack}</Text></TouchableOpacity>
          <Text style={m.small}>{C.foot}</Text>
        </View>
      ) : (
        <View>
          <Text style={[m.p, { marginTop: 16 }]}>{C.detailMissing}</Text>
          <TouchableOpacity accessibilityRole="link" onPress={go('/replay')} style={m.linkRow}><Text style={m.link}>{C.replayTitle}</Text></TouchableOpacity>
        </View>
      )) : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
