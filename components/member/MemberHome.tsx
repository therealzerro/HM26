/**
 * MKT-108 M5 stage 3 — the member home (web app, signed in). Replaces the app's
 * Home in the member build only (app/(tabs)/home.tsx; the classic Home file is
 * not in that bundle).
 *
 * Reads ONLY through the server's member_* functions. What a Free or Pro member
 * sees here is whatever the server returned: the Free rule (All-Day at 8:45 AM
 * ET, Midday and Evening after public release), the Pro rule (all three when
 * written) and the late-board rule are applied there, not here.
 *
 * Left out on purpose (Ledger M5 ruling 5): onboarding, trial offer, streak,
 * recap, role switcher. Energy and signal readings are not shown here until
 * their wording is reviewed. Budget Planner is held for the same review.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { MemberPage, m, INK, GOLD, NIGHT, PAPER } from '@/components/member/MemberPage';
import { HeatCheckModal } from '@/components/HeatCheckModal';
import { getSession } from '@/lib/memberAuth';
import { boardState, easternClock, getAccess, getBoards, getMatches, sortMatches, MemberDataError, SCOPES, type BoardRow, type MatchRow, type MemberAccess, type Scope } from '@/lib/memberData';
import { STREAMS } from '@/site/streams';

const streamName = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
type Loaded = { access: MemberAccess; boards: BoardRow[]; matches: MatchRow[]; today: string };

function Cells({ digits }: { digits: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {digits.split('').map((d, i) => (
        <View key={i} style={{ width: 28, height: 40, borderRadius: 7, backgroundColor: NIGHT, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: PAPER, fontSize: 22, fontWeight: '800' }}>{d}</Text>
        </View>
      ))}
    </View>
  );
}

function Board({ scope, data, now }: { scope: Scope; data: Loaded; now: number }) {
  const st = boardState(scope, data.today, data.boards, data.access.pro, now);
  return (
    <View style={m.card} accessibilityLabel={C.board[scope]}>
      <Text accessibilityRole="header" style={[m.h2, { marginTop: 0 }]}>{C.board[scope]}</Text>
      {st.kind === 'open' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {st.picks.map(p => (
            <View key={p.rank} style={{ alignItems: 'center', width: '33%' }}>
              <Text style={{ color: INK, opacity: 0.7, fontSize: 14, fontWeight: '700', marginBottom: 4 }}>{p.rank}</Text>
              <Cells digits={p.posted_order} />
            </View>
          ))}
        </View>
      ) : st.kind === 'covered' ? (
        <View>
          <Text style={m.p}>{C.covered[scope]}</Text>
          <Text style={[m.p, { fontWeight: '700', marginBottom: 0 }]}>{C.coveredPro}</Text>
        </View>
      ) : (
        <Text style={[m.p, { marginBottom: 0 }]}>{C.none}</Text>
      )}
    </View>
  );
}

function Tool({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 52, minWidth: '47%', flexGrow: 1, borderWidth: 2, borderColor: INK, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
      <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function MemberHome() {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [check, setCheck] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const access = await getAccess(s);
      if (!access) throw new MemberDataError(401);
      const today = access.today_et;
      const [boards, matches] = await Promise.all([getBoards(s, today, today), getMatches(s, today, today)]);
      setNow(Date.now());
      setData({ access, boards, matches: sortMatches(matches), today });
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // A board opens for Free on the clock: look again when the Eastern minute changes past a release time.
  useEffect(() => { const t = setInterval(() => { if (easternClock(Date.now()).minutes % 15 === 0) void load(); }, 60_000); return () => clearInterval(t); }, [load]);

  const go = (path: string) => () => router.push(path as never);
  return (
    <MemberPage title={C.tab}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <Text accessibilityRole="header" style={[m.h1, { marginTop: 0, marginBottom: 0 }]}>{C.title}</Text>
        <TouchableOpacity accessibilityRole="link" onPress={go('/my-account')} style={m.linkRow}><Text style={m.link}>{C.account}</Text></TouchableOpacity>
      </View>
      {data ? (
        <View>
          <View style={{ alignSelf: 'flex-start', backgroundColor: data.access.pro ? GOLD : PAPER, borderWidth: 2, borderColor: INK, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 2, marginTop: 8 }}>
            <Text style={{ color: INK, fontSize: 15, fontWeight: '800' }}>{data.access.pro ? C.tierPro : C.tierFree}</Text>
          </View>
          {SCOPES.map(sc => <Board key={sc} scope={sc} data={data} now={now} />)}
          <Text accessibilityRole="header" style={m.h2}>{C.matchesTitle}</Text>
          {data.matches.length === 0 ? <Text style={m.p}>{C.matchesNone}</Text> : data.matches.map((x, i) => (
            <View key={i} style={[m.row, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }]}>
              <Cells digits={x.posted_order} />
              <Text style={{ color: INK, fontSize: 16, lineHeight: 22, flex: 1 }}>
                {C.board[x.scope]} · {streamName(x.jurisdiction)} {C.session[x.session]} · <Text style={{ fontWeight: '800' }}>{x.match_type === 'straight' ? C.straight : C.box}</Text>
              </Text>
            </View>
          ))}
          <Text accessibilityRole="header" style={m.h2}>{C.toolsTitle}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Tool label={C.tools.results} onPress={go('/results')} />
            <Tool label={C.tools.slates} onPress={go('/explore')} />
            <Tool label={C.tools.book} onPress={go('/book')} />
            <Tool label={C.tools.record} onPress={go('/track-record')} />
            <Tool label={C.tools.check} onPress={() => setCheck(true)} />
            <Tool label={C.tools.learn} onPress={go('/learn')} />
          </View>
          <Text accessibilityRole="header" style={m.h2}>{C.proToolsTitle}</Text>
          {data.access.pro ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Tool label={C.proTools.patterns} onPress={go('/pattern-explorer')} />
            </View>
          ) : (
            <View>
              <Text style={m.p}>{C.proToolsFree}</Text>
              <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); }} style={m.linkRow}><Text style={m.link}>{C.seePro}</Text></TouchableOpacity>
            </View>
          )}
          <Text style={m.small}>{C.equal}</Text>
          <HeatCheckModal visible={check} onClose={() => setCheck(false)} initialCombo="" scope="allday" />
        </View>
      ) : failed ? (
        <View>
          <Text accessibilityRole="alert" style={[m.p, { marginTop: 24 }]}>{C.loadFailed}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => { void load(); }} style={m.btn}><Text style={m.btnText}>{C.retry}</Text></TouchableOpacity>
        </View>
      ) : null}
    </MemberPage>
  );
}
