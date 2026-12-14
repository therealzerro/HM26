/** MKT-108 M5 — shared pieces of the member web screens. Draw only what the server returned. */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { m, INK, NIGHT, PAPER } from '@/components/member/MemberPage';
import { getSession, type MemberSession } from '@/lib/memberAuth';
import { boardState, getAccess, numberPath, MemberDataError, type BoardRow, type MatchRow, type MemberAccess, type Scope } from '@/lib/memberData';
import { STREAMS } from '@/site/streams';

export const streamName = (code: string) => STREAMS.find(s => s.code === code)?.name ?? code;
export const go = (path: string) => () => router.push(path as never);

export function Cells({ digits }: { digits: string }) {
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

/** One board number under its "1st … 6th" label; a link to that number's detail page. */
function Pick({ p }: { p: BoardRow }) {
  const place = C.posted[p.rank - 1] ?? String(p.rank);
  return (
    <TouchableOpacity accessibilityRole="link" accessibilityLabel={`${place}: ${p.posted_order.split('').join(' ')}`} onPress={go(numberPath(p))} style={{ alignItems: 'center', width: '33%', minHeight: 44 }}>
      <Text style={{ color: INK, opacity: 0.7, fontSize: 14, fontWeight: '700', marginBottom: 4 }}>{place}</Text>
      <Cells digits={p.posted_order} />
    </TouchableOpacity>
  );
}

/** Six signals in posted order, each under "1st … 6th". */
export function Six({ picks }: { picks: readonly BoardRow[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
      {picks.map(p => (
        <Pick key={p.rank} p={p} />
      ))}
    </View>
  );
}

export function Board({ scope, date, boards, pro, now }: { scope: Scope; date: string; boards: readonly BoardRow[]; pro: boolean; now: number }) {
  const st = boardState(scope, date, boards, pro, now);
  return (
    <View style={m.card} accessibilityLabel={C.board[scope]}>
      <Text accessibilityRole="header" style={[m.h2, { marginTop: 0 }]}>{C.board[scope]}</Text>
      {st.kind === 'open' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {st.picks.map(p => (
            <Pick key={p.rank} p={p} />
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

export function MatchLine({ x }: { x: MatchRow }) {
  return (
    <View style={[m.row, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }]}>
      <Cells digits={x.posted_order} />
      <Text style={{ color: INK, fontSize: 16, lineHeight: 22, flex: 1 }}>
        {C.board[x.scope]} · {streamName(x.jurisdiction)} {C.session[x.session]} · <Text style={{ fontWeight: '800' }}>{x.match_type === 'straight' ? C.straight : C.box}</Text>
      </Text>
    </View>
  );
}

/** One row of links at the top of every member screen. */
export function MemberNav() {
  const path = usePathname();
  const items: [string, string][] = [[C.nav.home, '/home'], [C.nav.results, '/results'], [C.nav.record, '/track-record'], [C.tools.check, '/check'], [C.tools.numbers, '/numbers'], [C.nav.replay, '/replay'], [C.nav.account, '/my-account']];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, marginTop: 4 }}>
      {items.map(([label, to]) => (
        <TouchableOpacity key={to} accessibilityRole="link" onPress={go(to)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={[m.link, { fontSize: 16 }, path === to && { fontWeight: '800', textDecorationLine: 'none', color: INK }]}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/**
 * Loads the member's access, then whatever `fetcher` asks the server for.
 * Signed out → the sign-in page. Any failure → `failed` (the screen shows one plain line).
 */
export function useMemberLoad<T>(fetcher: (s: MemberSession, access: MemberAccess) => Promise<T>, deps: readonly unknown[]) {
  const [state, setState] = useState<{ access: MemberAccess; data: T; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const s = await getSession();
      if (!s) { if (typeof window !== 'undefined') window.location.replace('/sign-in'); return; }
      const access = await getAccess(s);
      if (!access) throw new MemberDataError(401);
      setState({ access, data: await fetcher(s, access), at: Date.now() });
    } catch { setFailed(true); }
  }, deps);
  useEffect(() => { void load(); }, [load]);
  return { state, failed, reload: load };
}

export function LoadFailed({ retry }: { retry: () => void }) {
  return (
    <View>
      <Text accessibilityRole="alert" style={[m.p, { marginTop: 24 }]}>{C.loadFailed}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={retry} style={m.btn}><Text style={m.btnText}>{C.retry}</Text></TouchableOpacity>
    </View>
  );
}

export function DayPager({ date, from, today, onGo }: { date: string; from: string; today: string; onGo: (d: number) => void }) {
  const link = (label: string, on: boolean, d: number) => (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !on }} disabled={!on} onPress={() => onGo(d)} style={{ minHeight: 48, justifyContent: 'center', opacity: on ? 1 : 0.35 }}>
      <Text style={m.link}>{label}</Text>
    </TouchableOpacity>
  );
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{link(C.earlier, date > from, -1)}{link(C.later, date < today, 1)}</View>;
}
