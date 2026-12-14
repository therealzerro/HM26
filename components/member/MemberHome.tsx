/**
 * MKT-108 M5 stage 3 — the member home (web app, signed in), at /home.
 * Layout and every word: Ledger's final copy of 2026-12-14 (constants/memberHomeCopy.ts).
 * "Nothing else on the member home": no streak, recap, trial offer, onboarding
 * pop-up, or tier name but Free and Pro.
 *
 * Reads ONLY through the server's member_* functions: the Free rule, the Pro
 * rule, the history window and the late-board rule are applied there, not here.
 */
import React, { useEffect, useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MEMBER_COPY } from '@/constants/memberCopy';
import { SEARCH_SITE_ORIGIN } from '@/constants/searchSite';
import { MemberPage, m, INK, GOLD, PAPER } from '@/components/member/MemberPage';
import { Cells, LoadFailed, Six, go, streamName, useMemberLoad } from '@/components/member/parts';
import { getHomeStream } from '@/lib/memberAuth';
import { addDays, boardState, easternClock, fmtDay, getBoards, getMatches, getResults, latestByPart, proofMatch, waitingLine, type BoardRow, type BoardToday, type Scope } from '@/lib/memberData';
import { STREAMS } from '@/site/streams';

/** Tools a member can open in this build. A tool appears on the home only once its member screen exists. */
const BUILT = { results: true, boards: true, record: true, numbers: true, check: true, learn: true, patterns: true, budget: true } as const;
const proPage = () => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/pro/`); };
const PRO_ROOM_MINUTES = 8 * 60 + 30;

function Tool({ label, tag, onPress }: { label: string; tag?: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 52, minWidth: '47%', flexGrow: 1, borderWidth: 2, borderColor: INK, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, flexDirection: 'row', gap: 8 }}>
      <Text style={{ color: INK, fontSize: 17, fontWeight: '700' }}>{label}</Text>
      {tag ? <Text style={{ color: INK, fontSize: 12, fontWeight: '800', borderWidth: 1.5, borderColor: INK, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: GOLD }}>{tag}</Text> : null}
    </TouchableOpacity>
  );
}

type TodayBoards = Partial<Record<Scope, BoardToday>> | undefined;
function ProBoards({ today, boards, now, told }: { today: string; boards: readonly BoardRow[]; now: number; told: TodayBoards }) {
  const order: Scope[] = ['midday', 'evening', 'allday'];
  const [tab, setTab] = useState<Scope>('midday');
  // No board at all yet: one line, no tabs. "Not posted yet" while any of the three can still be posted.
  if (boards.length === 0) {
    const open = told ? (['midday', 'evening', 'allday'] as const).some(sc => told[sc] === 'open') : easternClock(now).minutes < PRO_ROOM_MINUTES;
    return <Text style={[m.p, { marginBottom: 0 }]}>{open ? C.proNotYet : C.noBoard}</Text>;
  }
  const st = boardState(tab, today, boards, true, now);
  return (
    <View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderWidth: 2, borderColor: INK, borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
        {order.map(sc => (
          <TouchableOpacity key={sc} accessibilityRole="tab" accessibilityState={{ selected: tab === sc }} onPress={() => setTab(sc)} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === sc ? INK : PAPER }}>
            <Text style={{ color: tab === sc ? PAPER : INK, fontSize: 16, fontWeight: '700' }}>{C.tabs[sc]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {st.kind === 'open' ? <Six picks={st.picks} /> : <Text style={[m.p, { marginBottom: 0 }]}>{waitingLine(st, told?.[tab]) === 'notYet' ? C.proNotYet : C.noBoard}</Text>}
    </View>
  );
}

export default function MemberHome() {
  const { state, failed, reload } = useMemberLoad(async (s, a) => {
    const yesterday = addDays(a.today_et, -1);
    const [boards, matches, home] = await Promise.all([getBoards(s, a.today_et, a.today_et), getMatches(s, yesterday, yesterday), getHomeStream(s).catch(() => null)]);
    const stream = STREAMS.find(x => x.code === home) ?? null;
    const latest = stream ? latestByPart(await getResults(s, addDays(a.today_et, -10), a.today_et, stream.code)) : {};
    return { boards, proof: proofMatch(matches, yesterday), stream, latest };
  }, []);
  // A board opens on the clock: look again on each quarter hour (8:30, 8:45 and 4:30 all fall on one).
  useEffect(() => { const t = setInterval(() => { if (easternClock(Date.now()).minutes % 15 === 0) void reload(); }, 60_000); return () => clearInterval(t); }, [reload]);

  const account = <TouchableOpacity accessibilityRole="link" onPress={go('/my-account')} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: PAPER, fontSize: 16, textDecorationLine: 'underline' }}>{C.account}</Text></TouchableOpacity>;
  return (
    <MemberPage title={C.tab} bar={account}>
      {state ? (() => {
        const { access, data, at } = state;
        const allday = boardState('allday', access.today_et, data.boards, access.pro, at);
        return (
          <View>
            <Text accessibilityRole="header" style={m.h1}>{access.pro ? C.statusPro : C.statusFree}</Text>

            {data.stream ? (
              <View style={m.card}>
                <Text accessibilityRole="header" style={[m.h2, { marginTop: 0 }]}>{C.stateHeading.replace('{State}', data.stream.name).replace('{Game}', data.stream.game)}</Text>
                {(['midday', 'evening'] as const).map(part => {
                  const r = data.latest[part];
                  return r ? (
                    <View key={part} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                      <Text style={{ color: INK, fontSize: 17, flex: 1 }}>{C.partLabel[part]} · {fmtDay(r.date_et)}</Text>
                      <Cells digits={r.result_digits} />
                    </View>
                  ) : null;
                })}
                <TouchableOpacity accessibilityRole="link" onPress={() => { void Linking.openURL(`${SEARCH_SITE_ORIGIN}/${data.stream!.slug}/`); }} style={m.linkRow}>
                  <Text style={m.link}>{C.stateLink.replace('{State}', data.stream.name)}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity accessibilityRole="link" onPress={go('/my-account')} style={m.linkRow}><Text style={m.link}>{MEMBER_COPY.pickTitle}</Text></TouchableOpacity>
            )}

            <View style={m.card}>
              <Text accessibilityRole="header" style={[m.h2, { marginTop: 0 }]}>{access.pro ? C.proHeading : C.freeHeading}</Text>
              {access.pro ? <ProBoards today={access.today_et} boards={data.boards} now={at} told={access.boards_today} /> : (
                <View>
                  {allday.kind === 'open' ? <Six picks={allday.picks} /> : <Text style={m.p}>{{ before: C.freeBefore, notYet: C.freeNotYet, noBoard: C.noBoard }[waitingLine(allday, access.boards_today?.allday)]}</Text>}
                  <Text style={[m.p, { marginTop: 16, marginBottom: 0 }]}>{C.freeUnder}</Text>
                  <TouchableOpacity accessibilityRole="link" onPress={proPage} style={m.linkRow}><Text style={m.link}>{C.seePro}</Text></TouchableOpacity>
                </View>
              )}
            </View>

            <Text style={[m.p, { marginTop: 20, marginBottom: 0 }]}>
              {data.proof
                ? C.yesterday.replace('{number}', data.proof.posted_order).replace('{how}', C.how[data.proof.match_type]).replace('{State}', streamName(data.proof.jurisdiction)).replace('{Part}', C.partLabel[data.proof.session])
                : C.yesterdayNone}
            </Text>
            <TouchableOpacity accessibilityRole="link" onPress={go('/track-record')} style={m.linkRow}><Text style={m.link}>{C.recordLink}</Text></TouchableOpacity>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
              {BUILT.results && <Tool label={C.tools.results} onPress={go('/results')} />}
              {BUILT.boards && <Tool label={C.tools.boards} onPress={go('/replay')} />}
              {BUILT.numbers && <Tool label={C.tools.numbers} onPress={go('/numbers')} />}
              {BUILT.record && <Tool label={C.tools.record} onPress={go('/track-record')} />}
              {BUILT.check && <Tool label={C.tools.check} tag={access.pro ? undefined : C.checkTag} onPress={go('/check')} />}
              {BUILT.learn && <Tool label={C.tools.learn} onPress={go('/learn')} />}
              {BUILT.patterns && <Tool label={C.proTools.patterns} tag={access.pro ? undefined : C.proTag} onPress={access.pro ? go('/patterns') : proPage} />}
              {BUILT.budget && <Tool label={C.proTools.budget} tag={access.pro ? undefined : C.proTag} onPress={access.pro ? go('/budget') : proPage} />}
            </View>

            <Text style={m.small}>{C.foot}</Text>
          </View>
        );
      })() : failed ? <LoadFailed retry={() => { void reload(); }} /> : null}
    </MemberPage>
  );
}
